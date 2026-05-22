import { ErrorType, Exercise, FeedbackEvent } from "@/lib/types";

type RubricEvaluation = {
  correctnessScore: number;
  communicativeSuccess: boolean;
  targetError: ErrorType;
  gradingSource: "anthropic" | "deterministic";
  hint?: string;
  explanation?: string;
  correctionNote?: string;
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
      explanation: { type: "string", maxLength: 600 }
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
    "Call the submit_rubric_grade tool with your grade — never reply with text.",
    "expectedOutputs shows the target form for this exercise — if the task prompt explicitly names a word or form, the learner must use it; if the prompt is open-ended, accept any correct Dutch that achieves the communicative goal.",
    "Do not penalise minor spelling errors if the communicative goal is met.",
    "IMPORTANT: flag any English words used in place of Dutch ones (e.g. 'friend' instead of 'vriend', 'house' instead of 'huis'). These count as vocabulary errors even if the sentence is otherwise correct. Name the English word and give the Dutch equivalent in the explanation.",
    "Always write an explanation even when the answer is correct — confirm what the learner did well, naming their actual Dutch words. E.g. 'Goed — je gebruikte zou graag correct in beide zinnen.'",
    "hint must be at most 10 words and actionable. explanation must be 1–2 sentences in English referencing the learner's actual Dutch words and the target grammar point."
  ].join(" ");

  const user = JSON.stringify({
    prompt: exercise.prompt,
    interactionMode: exercise.interactionMode ?? "read_write",
    expectedOutputs: exercise.expectedOutputs,
    allowedVariants: exercise.allowedVariants,
    hint: exercise.hint ?? null,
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
  const parsed = toolUse.input as {
    correctnessScore?: number;
    communicativeSuccess?: boolean;
    targetError?: string;
    hint?: string;
    explanation?: string;
  };

  const parsedTargetError = parsed.targetError ?? "";
  const targetError: ErrorType = isErrorType(parsedTargetError) ? parsedTargetError : "meaning";

  return {
    correctnessScore: clampScore(parsed.correctnessScore ?? 0.2),
    communicativeSuccess: Boolean(parsed.communicativeSuccess),
    targetError,
    gradingSource: "anthropic",
    hint: parsed.hint?.trim() || undefined,
    explanation: parsed.explanation?.trim() || undefined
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
    "You are a concise Dutch tutor.",
    "Answer one learner question about feedback on their Dutch answer.",
    "Be specific, reference their actual words, and give one corrected model if useful.",
    "Do not introduce unrelated grammar."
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
      max_tokens: 220,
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
