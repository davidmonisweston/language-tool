import { ErrorType, Exercise, FeedbackEvent } from "@/lib/types";
import { getPrompt } from "@/prompts/index";
import { fetchWithTimeout } from "@/lib/providers/http";
import { DEFAULT_LANGUAGE_ID } from "@/lib/languages";
import { MODELS } from "@/lib/providers/models";

// Prompt names are language-neutral; the registry routes by (name, language, version).
export const RUBRIC_PROMPT_NAME = "rubric-grading";
export const RUBRIC_PROMPT_VERSION = 2;
export const FEEDBACK_EXPLAIN_PROMPT_NAME = "feedback-explain";
export const FEEDBACK_EXPLAIN_PROMPT_VERSION = 1;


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
};

type AnthropicResponse = {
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
      explanation: { type: "string", maxLength: 600 },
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
    required: ["correctnessScore", "communicativeSuccess", "targetError", "hint", "explanation"]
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

export async function evaluateRubricWithAnthropic(exercise: Exercise, learnerInput: string): Promise<RubricEvaluation | null> {
  const config = getAnthropicConfig();
  if (!config) {
    return null;
  }

  const language = exercise.languageId ?? DEFAULT_LANGUAGE_ID;
  const system = getPrompt(RUBRIC_PROMPT_NAME, language, RUBRIC_PROMPT_VERSION).template;

  const user = JSON.stringify({
    prompt: exercise.prompt,
    interactionMode: exercise.interactionMode ?? "read_write",
    expectedOutputs: exercise.expectedOutputs,
    allowedVariants: exercise.allowedVariants,
    hint: exercise.hint ?? null,
    requiredTerms: exercise.requiredTerms?.length ? exercise.requiredTerms : undefined,
    learnerInput
  });

  const response = await fetchWithTimeout("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": config.apiKey,
      "anthropic-version": "2023-06-01"
    },
    body: JSON.stringify({
      model: config.model,
      max_tokens: 400,
      temperature: 0,
      system,
      tools: [RUBRIC_TOOL],
      tool_choice: { type: "tool", name: RUBRIC_TOOL.name },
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
    throw new Error("Anthropic rubric response did not include a tool_use block.");
  }
  return parseRubricToolResponse(toolUse.input);
}

/**
 * Parse the raw tool-use input block from the Anthropic API into a typed
 * RubricEvaluation. Exported for unit testing without needing to mock fetch.
 */
export function parseRubricToolResponse(input: Record<string, unknown>): RubricEvaluation {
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
    .filter((e) => e.error.length > 0 && e.correction.length > 0 && e.error !== e.correction);

  const confirmedTerms = Array.isArray(input.confirmedTerms)
    ? (input.confirmedTerms as unknown[]).filter((t): t is string => typeof t === "string")
    : undefined;

  const communicativeSuccess = Boolean(input.communicativeSuccess);
  const rawHint = typeof input.hint === "string" ? input.hint.trim() : "";
  // Guard against the model writing a positive hint while setting communicativeSuccess=false
  const POSITIVE_HINT = /^(correct|good|well done|perfect|great|nice|excellent)/i;
  const hint = rawHint && !(communicativeSuccess === false && POSITIVE_HINT.test(rawHint))
    ? rawHint
    : undefined;
  return {
    correctnessScore: clampScore(typeof input.correctnessScore === "number" ? input.correctnessScore : 0.2),
    communicativeSuccess,
    targetError,
    gradingSource: "anthropic",
    hint,
    explanation: typeof input.explanation === "string" ? input.explanation.trim().replace(/["'>]+$/, "").trimEnd() || undefined : undefined,
    errors: errors.length > 0 ? errors : undefined,
    confirmedTerms: confirmedTerms?.length ? confirmedTerms : undefined,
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
    return fallback;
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
      model: config.model,
      max_tokens: 300,
      temperature: 0,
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
              modelAnswer: payload.feedback.modelAnswer,
              nextAction: payload.feedback.nextAction
            },
            learnerQuestion: payload.question
          })
        }
      ]
    })
  });

  if (!response.ok) {
    return fallback;
  }

  const result = (await response.json()) as AnthropicResponse;
  return result.content?.find((entry) => entry.type === "text")?.text?.trim() || fallback;
}

export type { RubricEvaluation };
