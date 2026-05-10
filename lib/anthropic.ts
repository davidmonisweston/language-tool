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
  }>;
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
    "Return JSON only.",
    "expectedOutputs shows the target form for this exercise — if the task prompt explicitly names a word or form, the learner must use it; if the prompt is open-ended, accept any correct Dutch that achieves the communicative goal.",
    "Do not penalise minor spelling errors if the communicative goal is met.",
    "Write an explanation that references the learner's actual Dutch words — e.g. 'Correct — you used wonen in both required forms: Ik woon and mijn zus woont.' or 'Goedemorgen is right but the follow-up question is missing.'",
    "Fields: correctnessScore (0 to 1), communicativeSuccess (boolean), targetError (one of verb_form, word_order, article, spelling, register, vocabulary, meaning, none), hint (max 10 words, actionable), explanation (1-2 sentences referencing the learner's actual Dutch words and the target grammar point)."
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
      max_tokens: 220,
      temperature: 0,
      system,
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
  const text = payload.content?.find((entry) => entry.type === "text")?.text;
  if (!text) {
    throw new Error("Anthropic rubric response did not include text content.");
  }

  const cleanText = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  const parsed = JSON.parse(cleanText) as {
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
