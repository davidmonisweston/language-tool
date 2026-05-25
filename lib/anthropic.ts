import { ErrorType, Exercise, FeedbackEvent } from "@/lib/types";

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
  description: "Return a rubric grade for a Dutch language learner answer.",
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
  const model = process.env.ANTHROPIC_MODEL || "claude-haiku-4-5-20251001";
  if (!apiKey) {
    return null;
  }
  return { apiKey, model };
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

  const system = [
    "You grade short Dutch learner answers for a language-tutoring app.",
    "Call the submit_rubric_grade tool — never reply with plain text.",
    "",
    "Follow these steps in order:",
    "",
    "STEP 1 — SPELL-CHECK every content word against standard Dutch orthography.",
    "A word is a spelling error if it is not a correctly spelled Dutch word, even if it resembles a word in German or another language (e.g. 'vorzichtig' is wrong — the Dutch word is 'voorzichtig'; 'freund' is German — the Dutch word is 'vriend').",
    "Also flag English words used in place of Dutch (e.g. 'friend' instead of 'vriend').",
    "Add EVERY spelling error to the errors array. Copy the exact wrong text from the learner's answer. This step is required even when the overall answer is communicatively successful.",
    "",
    "STEP 2 — GRAMMAR-CHECK: verb conjugation (e.g. 'ik vindt' → 'ik vind'), word order, articles, tense.",
    "Add every grammar error to the errors array in the same way.",
    "",
    "STEP 3 — SCORE: set communicativeSuccess=true if the message is understandable and achieves the communicative goal despite any errors found above.",
    "EXCEPTION: if expectedOutputs is provided and the learner's answer contains a grammatical error that directly contradicts the target form shown (e.g. wrong auxiliary verb, wrong tense, wrong word order when the correct form is explicit in expectedOutputs), set communicativeSuccess=false — the exercise is testing that specific form and using the wrong form is a failure regardless of intelligibility.",
    "Do not penalise minor spelling errors in the score — but they must still be in errors from Step 1.",
    "expectedOutputs shows the target form; if the prompt is open-ended, accept any correct Dutch that achieves the goal.",
    "",
    "STEP 4 — REQUIRED TERMS: if requiredTerms is provided, check whether the learner used each term (or a close morphological variant, e.g. 'inchecken'/'incheckt') correctly in context.",
    "Set confirmedTerms to the subset of requiredTerms the learner used. Use the exact string from requiredTerms for each confirmed entry.",
    "",
    "errors must list every issue found in Steps 1 and 2. Leave it empty only if every word is correctly spelled Dutch and all grammar is perfect.",
    "hint: ≤10 words, actionable. explanation: 1–2 sentences in English naming the learner's actual Dutch words and the specific error or what they did well."
  ].join(" ");

  const user = JSON.stringify({
    prompt: exercise.prompt,
    interactionMode: exercise.interactionMode ?? "read_write",
    expectedOutputs: exercise.expectedOutputs,
    allowedVariants: exercise.allowedVariants,
    hint: exercise.hint ?? null,
    requiredTerms: exercise.requiredTerms?.length ? exercise.requiredTerms : undefined,
    learnerInput
  });

  const response = await fetch("https://api.anthropic.com/v1/messages", {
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
    .filter((e) => e.error.length > 0 && e.correction.length > 0);

  const confirmedTerms = Array.isArray(input.confirmedTerms)
    ? (input.confirmedTerms as unknown[]).filter((t): t is string => typeof t === "string")
    : undefined;

  return {
    correctnessScore: clampScore(typeof input.correctnessScore === "number" ? input.correctnessScore : 0.2),
    communicativeSuccess: Boolean(input.communicativeSuccess),
    targetError,
    gradingSource: "anthropic",
    hint: typeof input.hint === "string" ? input.hint.trim() || undefined : undefined,
    explanation: typeof input.explanation === "string" ? input.explanation.trim() || undefined : undefined,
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

  const system = [
    "You are a concise Dutch tutor answering one learner question about feedback on their Dutch answer.",
    "Be specific, reference their actual words, and give one corrected model if useful.",
    "Do not introduce unrelated grammar.",
    "Format rules — follow exactly:",
    "• Write in plain paragraphs separated by a blank line.",
    "• No bullet lists, no headers, no markdown except the four markers below.",
    "• **word** = bold (for key grammatical terms or concepts).",
    "• *word* = italic (for emphasis or Dutch words in isolation).",
    "• ~~faulty Dutch~~ = marks a faulty word or phrase from the learner's answer (shown with red underline).",
    "• ++corrected Dutch++ = marks the correct replacement (shown with green underline).",
    "Use ~~...~~ and ++...++ only around Dutch text, not around English explanations.",
  ].join(" ");

  const response = await fetch("https://api.anthropic.com/v1/messages", {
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
