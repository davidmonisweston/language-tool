import { ErrorType, Exercise, FeedbackEvent } from "@/lib/types";
import { getPrompt } from "@/prompts/index";
import { fetchWithTimeout } from "@/lib/providers/http";
import { DEFAULT_LANGUAGE_ID } from "@/lib/languages";
import { MODELS } from "@/lib/providers/models";

// Prompt names are language-neutral; the registry routes by (name, language, version).
export const RUBRIC_PROMPT_NAME = "rubric-grading";
export const RUBRIC_PROMPT_VERSION = 6;
export const FEEDBACK_EXPLAIN_PROMPT_NAME = "feedback-explain";
export const FEEDBACK_EXPLAIN_PROMPT_VERSION = 2;


type RubricEvaluation = {
  correctnessScore: number;
  communicativeSuccess: boolean;
  targetError: ErrorType;
  gradingSource: "anthropic" | "deterministic";
  hint?: string;
  explanation?: string;
  correctionNote?: string;
  errors?: Array<{ error: string; correction: string }>;
  confirmedTerms?: string[];
  /** True when the grade was raised because the model failed the form but named no mistake. */
  unnamedErrorPassed?: boolean;
  /** The model that graded and its reported token usage, for billing. */
  model?: string;
  usage?: { inputTokens: number; outputTokens: number };
};

type AnthropicResponse = {
  usage?: { input_tokens: number; output_tokens: number };
  content?: Array<{
    type: string;
    text?: string;
    name?: string;
    input?: Record<string, unknown>;
  }>;
};

const RUBRIC_TOOL = {
  name: "submit_rubric_grade",
  description: "Return a rubric grade for a language learner answer. The target language is set by the system prompt.",
  input_schema: {
    type: "object" as const,
    properties: {
      correctnessScore: { type: "number", minimum: 0, maximum: 1 },
      communicativeSuccess: { type: "boolean" },
      targetError: {
        type: "string",
        enum: ["verb_form", "word_order", "article", "spelling", "register", "vocabulary", "meaning", "none"]
      },
      hint: { type: "string", maxLength: 200 },
      explanation: { type: "string", maxLength: 160, description: "One short sentence addressed to you." },
      errors: {
        type: "array",
        description: "Specific errors in the learner's answer. Each entry must quote the exact wrong word or phrase as it appears in their answer — do not paraphrase or normalise.",
        items: {
          type: "object",
          properties: {
            error: { type: "string", description: "Exact wrong text copied from the learner's answer" },
            correction: { type: "string", description: "The correct form" }
          },
          required: ["error", "correction"]
        }
      },
      confirmedTerms: {
        type: "array",
        description: "Subset of the requiredTerms that the learner used correctly in their answer. Copy each confirmed term exactly as given.",
        items: { type: "string" }
      }
    },
    required: ["correctnessScore", "communicativeSuccess", "targetError", "hint", "explanation", "errors"]
  }
};

function getAnthropicConfig() {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return null;
  }
  return { apiKey, model: MODELS.anthropicGrading };
}

function clampScore(value: number) {
  if (Number.isNaN(value)) return 0.2;
  return Math.min(1, Math.max(0, value));
}

function isErrorType(value: string): value is ErrorType {
  return ["verb_form", "word_order", "article", "spelling", "register", "vocabulary", "meaning", "none"].includes(value);
}

export function hasAnthropicRubricSupport() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

export async function evaluateRubricWithAnthropic(
  exercise: Exercise,
  learnerInput: string,
  /** Grade with another model (evaluation scripts). */
  opts?: { model?: string },
): Promise<RubricEvaluation | null> {
  const config = getAnthropicConfig();
  if (!config) {
    return null;
  }

  const language = exercise.languageId ?? DEFAULT_LANGUAGE_ID;
  const system = getPrompt(RUBRIC_PROMPT_NAME, language, RUBRIC_PROMPT_VERSION).template;

  const passage = (exercise.stepType === "input" || exercise.stepType === "comprehension_task") && exercise.passageText
    ? exercise.passageText
    : undefined;
  const user = JSON.stringify({
    prompt: exercise.prompt,
    interactionMode: exercise.interactionMode ?? "read_write",
    expectedOutputs: exercise.expectedOutputs,
    allowedVariants: exercise.allowedVariants,
    hint: exercise.hint ?? null,
    tutorNote: exercise.tutorNote,
    requiredTerms: exercise.requiredTerms?.length ? exercise.requiredTerms : undefined,
    passage,
    learnerInput
  });

  // Reading questions need inference ("naar de tandarts" answers "waarom thuis?"
  // when the passage says "een afspraak bij de tandarts"); the grading model read
  // them too literally. Two per lesson, so the feedback model is affordable.
  if (passage) {
    const result = await requestRubric(config.apiKey, MODELS.anthropicFeedback, system, user, true, learnerInput).catch(() => null);
    if (result) return result;
  }
  const model = opts?.model ?? config.model;
  // A deployment can grade everything with the feedback model (ANTHROPIC_MODEL).
  return (await requestRubric(config.apiKey, model, system, user, model === MODELS.anthropicFeedback, learnerInput))!;
}

async function requestRubric(apiKey: string, model: string, system: string, user: string, feedbackModel: boolean, learnerInput: string): Promise<RubricEvaluation | null> {
  const response = await fetchWithTimeout("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01"
    },
    body: JSON.stringify({
      model,
      // The feedback model thinks before the tool call and rejects a forced tool_choice.
      max_tokens: feedbackModel ? 1536 : 400,
      system,
      tools: [RUBRIC_TOOL],
      tool_choice: feedbackModel ? { type: "auto" } : { type: "tool", name: RUBRIC_TOOL.name },
      messages: [
        {
          role: "user",
          content: user
        }
      ]
    })
  });

  if (!response.ok) {
    throw new Error(`Anthropic rubric request failed with ${response.status}.`);
  }

  const payload = (await response.json()) as AnthropicResponse;
  const toolUse = payload.content?.find((entry) => entry.type === "tool_use" && entry.name === RUBRIC_TOOL.name);
  if (!toolUse?.input) {
    if (feedbackModel) return null;
    throw new Error("Anthropic rubric response did not include a tool_use block.");
  }
  const usage = payload.usage ? { inputTokens: payload.usage.input_tokens, outputTokens: payload.usage.output_tokens } : undefined;
  return { ...parseRubricToolResponse(toolUse.input, learnerInput), model, usage };
}

/**
 * Parse the raw tool-use input block from the Anthropic API into a typed
 * RubricEvaluation. Exported for unit testing without needing to mock fetch.
 */
function normaliseForCompare(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
}

// The model sometimes opens with a remark about how answers are graded
// ("Short answers are fine here; …"). It means nothing to the learner.
function stripGradingMetaCommentary(text: string): string {
  const rest = text.replace(/^(?:a )?(?:short|brief|fragment)(?: or fragment)? answers? (?:are|is) (?:fine|ok(?:ay)?|acceptable)(?: here)?\s*[;:,.—–-]\s*/i, "");
  const opened = rest === text ? text : rest.charAt(0).toUpperCase() + rest.slice(1);
  // A trailing clause that only approves the length says nothing: drop it.
  const capitalised = opened.replace(/[,;]?\s*(?:and|so)?\s*(?:a|your|this|the) (?:short|brief) answer (?:works|is) (?:well|fine|enough|ok(?:ay)?)(?: here)?(?=[.!]?$)/i, "");
  // Length is never the point: "Your short answer 'Te voet'…" → "Your answer 'Te voet'…".
  return capitalised.replace(/\b(a|your|this|the)\s+(?:short|brief)\s+answer/gi, (_m, det: string) =>
    /^a$/i.test(det) ? `${det === "A" ? "An" : "an"} answer` : `${det} answer`);
}

const FORM_ERRORS: ReadonlySet<ErrorType> = new Set<ErrorType>(["verb_form", "word_order", "article", "spelling"]);

/** Whole-word phrase match on normalised text ("de" is not in "goede"). */
function containsWords(text: string, phrase: string): boolean {
  const t = ` ${normaliseForCompare(text)} `;
  const p = normaliseForCompare(phrase);
  return p.length > 0 && t.includes(` ${p} `);
}

/**
 * True when the "correction" only restates text the learner already wrote
 * around the error, e.g. "heb 18 jaar …" → "Ik heb 18 jaar …".
 */
function alreadyInAnswer(learnerInput: string, e: { error: string; correction: string }): boolean {
  return containsWords(e.correction, e.error) && containsWords(learnerInput, e.correction);
}

/** Removes "check / fix / look again …" sentences that point at no named mistake. */
function dropUnnamedAdvice(hint: string): string {
  return hint
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => !/^(check|look (again|at)|fix|watch|try|make sure|remember|mind|pay attention)\b/i.test(sentence.trim()))
    .join(" ")
    .trim();
}

export function parseRubricToolResponse(input: Record<string, unknown>, learnerInput?: string): RubricEvaluation {
  const parsedTargetError = typeof input.targetError === "string" ? input.targetError : "";
  const targetError: ErrorType = isErrorType(parsedTargetError) ? parsedTargetError : "meaning";

  const rawErrors = Array.isArray(input.errors) ? input.errors : [];
  const errors = (rawErrors as unknown[])
    .filter((e): e is { error: string; correction: string } =>
      typeof e === "object" && e !== null &&
      typeof (e as Record<string, unknown>).error === "string" &&
      typeof (e as Record<string, unknown>).correction === "string"
    )
    .map((e) => ({ error: e.error.trim(), correction: e.correction.trim() }))
    .filter((e) => e.error.length > 0 && e.correction.length > 0)
    // Not a correction: identical apart from case or punctuation.
    .filter((e) => normaliseForCompare(e.error) !== normaliseForCompare(e.correction))
    // A correction must be plain Dutch, not commentary or a list of alternatives.
    .filter((e) => !/[()]|\s\/\s|\bor:|no change|is correct|already correct|;/i.test(e.correction))
    // A replacement does not quote other Dutch inside it: that is commentary.
    .filter((e) => !/(?:^|\s)['"‘“][^'"’”]+['"’”](?=[\s,.;:!?]|$)/.test(e.correction))
    // The "correction" is already in the answer around the error: nothing to change.
    .filter((e) => !learnerInput || !alreadyInAnswer(learnerInput, e));

  const confirmedTerms = Array.isArray(input.confirmedTerms)
    ? (input.confirmedTerms as unknown[]).filter((t): t is string => typeof t === "string")
    : undefined;

  const score = clampScore(typeof input.correctnessScore === "number" ? input.correctnessScore : 0.2);
  const explanation = typeof input.explanation === "string" ? stripGradingMetaCommentary(input.explanation.trim().replace(/["'>]+$/, "").trimEnd()) || undefined : undefined;

  // A fail with a high score, no error type and no correction contradicts the
  // model's own grading (seen live: "fully correct … Well done" marked as a fail).
  const nothingWrong = score >= 0.9 && targetError === "none" && errors.length === 0;
  // A form "mistake" the grader cannot point to is not one (seen live: correct
  // "In 2019 ben ik naar Utrecht verhuisd" failed with "check the auxiliary").
  // Only when the model itself named nothing: corrections dropped by the filters
  // above are still evidence that something was wrong.
  const unnamedFormError = score >= 0.7 && rawErrors.length === 0 && FORM_ERRORS.has(targetError);
  const communicativeSuccess = Boolean(input.communicativeSuccess) || nothingWrong || unnamedFormError;
  const hintText = typeof input.hint === "string" ? stripGradingMetaCommentary(input.hint.trim()) : "";
  const rawHint = unnamedFormError ? dropUnnamedAdvice(hintText) : hintText;
  // Guard against the model writing a positive hint while setting communicativeSuccess=false
  const POSITIVE_HINT = /^(correct|good|well done|perfect|great|nice|excellent)/i;
  const hint = rawHint && !(communicativeSuccess === false && POSITIVE_HINT.test(rawHint))
    ? rawHint
    : undefined;
  return {
    // Lets the learner continue (pass mark 0.8) without counting as a strong result.
    correctnessScore: unnamedFormError ? Math.max(score, 0.8) : score,
    communicativeSuccess,
    targetError: unnamedFormError ? "none" : targetError,
    gradingSource: "anthropic",
    hint,
    explanation,
    errors: errors.length > 0 ? errors : undefined,
    confirmedTerms,
    ...(unnamedFormError ? { unnamedErrorPassed: true } : {}),
  };
}

export const REFLECTION_PROMPT_NAME = "reflection-response";
export const REFLECTION_PROMPT_VERSION = 1;

const REFLECTION_TOOL = {
  name: "submit_reflection_response",
  description: "Acknowledge a learner's end-of-lesson reflection, with at most one correction of Dutch they wrote.",
  input_schema: {
    type: "object" as const,
    properties: {
      acknowledgement: { type: "string", maxLength: 400 },
      correction: {
        type: "object",
        properties: {
          said: { type: "string", description: "Dutch words quoted exactly from the learner's reflection." },
          better: { type: "string" },
          rule: { type: "string", maxLength: 100 },
        },
        required: ["said", "better", "rule"],
      },
    },
    required: ["acknowledgement"],
  },
};

/** Reply to a reflection step: acknowledged, never graded. Null when no API key. */
export async function respondToReflectionWithAnthropic(exercise: Exercise, learnerInput: string): Promise<RubricEvaluation | null> {
  const config = getAnthropicConfig();
  if (!config) return null;

  const language = exercise.languageId ?? DEFAULT_LANGUAGE_ID;
  const system = getPrompt(REFLECTION_PROMPT_NAME, language, REFLECTION_PROMPT_VERSION).template;
  const user = JSON.stringify({ prompt: exercise.prompt, tutorNote: exercise.tutorNote, learnerInput });

  const response = await fetchWithTimeout("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": config.apiKey, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({
      // One reflection per lesson: worth the stronger feedback model for accuracy.
      model: MODELS.anthropicFeedback,
      max_tokens: 1536, // room for the feedback model's thinking before the tool call
      system,
      tools: [REFLECTION_TOOL],
      // The feedback model rejects a forced tool_choice; the prompt asks for the tool.
      tool_choice: { type: "auto" },
      messages: [{ role: "user", content: user }],
    }),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Anthropic reflection request failed with ${response.status}: ${detail.slice(0, 300)}`);
  }
  const payload = (await response.json()) as AnthropicResponse;
  const toolUse = payload.content?.find((entry) => entry.type === "tool_use" && entry.name === REFLECTION_TOOL.name);
  // The model and its reported tokens, for billing (the thinking makes estimates unreliable).
  const usage = payload.usage ? { inputTokens: payload.usage.input_tokens, outputTokens: payload.usage.output_tokens } : undefined;
  const meta = { model: MODELS.anthropicFeedback, usage };
  if (toolUse?.input) return { ...parseReflectionToolResponse(toolUse.input, learnerInput), ...meta };
  // Plain-text answer instead of the tool: use it as the acknowledgement.
  const text = payload.content?.filter((e) => e.type === "text").map((e) => e.text ?? "").join(" ").trim() ?? "";
  return { ...parseReflectionToolResponse({ acknowledgement: text }, learnerInput), ...meta };
}

/**
 * Turn the reflection tool reply into an evaluation that always passes. Keeps a
 * correction only when it quotes the learner's own words, and drops any question
 * back to the learner (there is nowhere to answer it).
 */
function dropUnmatchedTrailingQuote(text: string): string {
  const last = text.at(-1);
  if (last !== '"' && last !== "'") return text;
  return text.split(last).length % 2 === 0 ? text.slice(0, -1).trimEnd() : text;
}

export function parseReflectionToolResponse(input: Record<string, unknown>, learnerInput: string): RubricEvaluation {
  const raw = typeof input.acknowledgement === "string" ? dropUnmatchedTrailingQuote(input.acknowledgement.trim()) : "";
  // Split into sentences outside quotation marks: a quoted Dutch question
  // ("Neemt u uw paspoort mee?") is an example, not a question to the learner.
  const quoted: string[] = [];
  const masked = raw.replace(/["“][^"”]*["”]/g, (q) => `\u0000${quoted.push(q) - 1}\u0000`);
  const sentences = masked.match(/[^.!?]+[.!?]*/g) ?? [];
  const acknowledgement = sentences
    .filter((s) => !s.trim().endsWith("?"))
    .join("")
    .replace(/\u0000(\d+)\u0000/g, (_m, i: string) => quoted[Number(i)])
    .trim();

  let correction: { said: string; better: string; rule: string } | undefined;
  if (input.correction && typeof input.correction === "object") {
    const c = input.correction as Record<string, unknown>;
    const said = typeof c.said === "string" ? c.said.trim() : "";
    const better = typeof c.better === "string" ? c.better.trim() : "";
    const rule = typeof c.rule === "string" ? c.rule.trim() : "";
    const inText = said.length > 0 && learnerInput.toLowerCase().includes(said.toLowerCase());
    if (inText && better && better.toLowerCase() !== said.toLowerCase()) correction = { said, better, rule };
  }

  return {
    correctnessScore: 1,
    communicativeSuccess: true,
    targetError: "none",
    gradingSource: "anthropic",
    explanation: acknowledgement || "Thanks for reflecting on the lesson.",
    errors: correction ? [{ error: correction.said, correction: correction.better }] : undefined,
    correctionNote: correction
      ? `“${correction.said}” → “${correction.better}”${correction.rule ? ` (${correction.rule})` : ""}`
      : undefined,
  };
}

export async function answerFeedbackQuestionWithAnthropic(payload: {
  exercise: Exercise;
  learnerInput: string;
  feedback: FeedbackEvent;
  question: string;
}) {
  const config = getAnthropicConfig();
  const fallback = [
    payload.feedback.explanation,
    payload.feedback.correctionNote ? `Correction: ${payload.feedback.correctionNote}` : "",
    payload.feedback.hint ? `Next step: ${payload.feedback.hint}` : ""
  ].filter(Boolean).join(" ");

  if (!config) {
    return { answer: fallback, usage: undefined };
  }

  const language = payload.exercise.languageId ?? DEFAULT_LANGUAGE_ID;
  const system = getPrompt(FEEDBACK_EXPLAIN_PROMPT_NAME, language, FEEDBACK_EXPLAIN_PROMPT_VERSION).template;

  const response = await fetchWithTimeout("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": config.apiKey,
      "anthropic-version": "2023-06-01"
    },
    body: JSON.stringify({
      model: MODELS.anthropicFeedback,
      max_tokens: 1536,
      output_config: { effort: "medium" },
      system,
      messages: [
        {
          role: "user",
          content: JSON.stringify({
            prompt: payload.exercise.prompt,
            expectedOutputs: payload.exercise.expectedOutputs,
            learnerInput: payload.learnerInput,
            feedback: {
              hint: payload.feedback.hint,
              explanation: payload.feedback.explanation,
              correctionNote: payload.feedback.correctionNote,
              modelAnswer: payload.exercise.exampleAnswer ? undefined : payload.feedback.modelAnswer,
              nextAction: payload.feedback.nextAction
            },
            grammarNote: payload.exercise.tutorNote,
            learnerQuestion: payload.question
          })
        }
      ]
    })
  });

  if (!response.ok) {
    return { answer: fallback, usage: undefined };
  }

  const result = (await response.json()) as AnthropicResponse;
  return {
    answer: result.content?.find((entry) => entry.type === "text")?.text?.trim() || fallback,
    usage: result.usage,
  };
}

export type { RubricEvaluation };
