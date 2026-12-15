// Grading capability — wraps the Anthropic rubric + conversation grading adapters.
// All call sites in lib/ and app/ must import from here, not from adapters directly.

import type { Exercise, FeedbackEvent } from "@/lib/types";
import {
  evaluateRubricWithAnthropic,
  respondToReflectionWithAnthropic,
  REFLECTION_PROMPT_NAME,
  REFLECTION_PROMPT_VERSION,
  hasAnthropicRubricSupport,
  answerFeedbackQuestionWithAnthropic,
  parseRubricToolResponse,
  RUBRIC_PROMPT_NAME,
  RUBRIC_PROMPT_VERSION,
  FEEDBACK_EXPLAIN_PROMPT_NAME,
  FEEDBACK_EXPLAIN_PROMPT_VERSION,
} from "@/lib/providers/adapters/anthropic";
import { gradeConversation as gradeConversationOpenAI } from "@/lib/providers/adapters/openai";
import { isMockEnabled, mockRubricGrade, mockConversationGrade } from "@/lib/providers/adapters/mock";
import { getPrompt } from "@/prompts/index";
import { computeAnthropicCost, estimateTokens } from "@/lib/providers/pricing";
import { writeBillableUsage } from "@/lib/store";
import { enforceCaps } from "@/lib/caps";
import { BILLABLE_OPERATIONS } from "@/lib/billable-operations";
import { DEFAULT_LANGUAGE_ID } from "@/lib/languages";
import { MODELS } from "@/lib/providers/models";

export type { RubricEvaluation } from "@/lib/providers/adapters/anthropic";
export type { ConversationMessage } from "@/lib/providers/adapters/openai";

// Re-export pure helpers consumed by tests and routes.
export { hasAnthropicRubricSupport, parseRubricToolResponse };

type GradingOpts = { userId?: string; organisationId?: string | null; cohortId?: string | null };

export async function gradeWithRubric(
  exercise: Exercise,
  learnerInput: string,
  opts?: GradingOpts
): Promise<ReturnType<typeof evaluateRubricWithAnthropic>> {
  if (isMockEnabled()) return mockRubricGrade(exercise, learnerInput);

  if (opts?.userId) await enforceCaps(opts.userId, BILLABLE_OPERATIONS.RUBRIC_GRADING);

  const t0 = Date.now();
  const result = await evaluateRubricWithAnthropic(exercise, learnerInput);
  const latencyMs = Date.now() - t0;

  if (opts?.userId) {
    const language = exercise.languageId ?? DEFAULT_LANGUAGE_ID;
    const system = getPrompt(RUBRIC_PROMPT_NAME, language, RUBRIC_PROMPT_VERSION).template;
    const userPayload = JSON.stringify({
      prompt: exercise.prompt,
      expectedOutputs: exercise.expectedOutputs,
      learnerInput,
    });
    // Reading questions are graded by the feedback model: bill the model that
    // graded, with its reported token counts when the response carried them.
    const model = result?.model ?? MODELS.anthropicGrading;
    const inputTokens = result?.usage?.inputTokens ?? estimateTokens(system + userPayload);
    const outputTokens = result?.usage?.outputTokens ?? (model === MODELS.anthropicGrading ? 200 : 600);
    await writeBillableUsage({
      userId: opts.userId,
      organisationId: opts.organisationId,
      cohortId: opts.cohortId,
      service: "anthropic",
      model,
      operation: BILLABLE_OPERATIONS.RUBRIC_GRADING,
      inputUnits: inputTokens,
      outputUnits: outputTokens,
      costEstimateGbp: computeAnthropicCost(model, inputTokens, outputTokens),
      latencyMs,
    });
  }

  return result;
}

/**
 * Reply to an end-of-lesson reflection (acknowledged, never graded). Billed and
 * capped as rubric grading: same model, similar size.
 */
export async function respondToReflection(
  exercise: Exercise,
  learnerInput: string,
  opts?: GradingOpts
): Promise<ReturnType<typeof respondToReflectionWithAnthropic>> {
  if (isMockEnabled()) return mockRubricGrade(exercise, learnerInput);

  if (opts?.userId) await enforceCaps(opts.userId, BILLABLE_OPERATIONS.RUBRIC_GRADING);

  const t0 = Date.now();
  const result = await respondToReflectionWithAnthropic(exercise, learnerInput);
  const latencyMs = Date.now() - t0;

  if (opts?.userId) {
    const language = exercise.languageId ?? DEFAULT_LANGUAGE_ID;
    const system = getPrompt(REFLECTION_PROMPT_NAME, language, REFLECTION_PROMPT_VERSION).template;
    // Reported token counts when the response carried them; estimates otherwise.
    const inputTokens = result?.usage?.inputTokens ?? estimateTokens(system + JSON.stringify({ prompt: exercise.prompt, learnerInput }));
    const outputTokens = result?.usage?.outputTokens ?? 600; // estimate incl. thinking; max_tokens is 1536
    const model = result?.model ?? MODELS.anthropicFeedback;
    await writeBillableUsage({
      userId: opts.userId,
      organisationId: opts.organisationId,
      cohortId: opts.cohortId,
      service: "anthropic",
      model,
      operation: BILLABLE_OPERATIONS.RUBRIC_GRADING,
      inputUnits: inputTokens,
      outputUnits: outputTokens,
      costEstimateGbp: computeAnthropicCost(model, inputTokens, outputTokens),
      latencyMs,
    });
  }

  return result;
}

export async function explainFeedback(
  payload: {
    exercise: Exercise;
    learnerInput: string;
    feedback: FeedbackEvent;
    question: string;
  },
  opts?: GradingOpts
): Promise<string> {
  if (isMockEnabled()) return "[MOCK] Explanation not available in mock mode.";

  if (opts?.userId) await enforceCaps(opts.userId, BILLABLE_OPERATIONS.FEEDBACK_EXPLAIN);

  const t0 = Date.now();
  const result = await answerFeedbackQuestionWithAnthropic(payload);
  const latencyMs = Date.now() - t0;

  if (opts?.userId) {
    const language = payload.exercise.languageId ?? DEFAULT_LANGUAGE_ID;
    const system = getPrompt(FEEDBACK_EXPLAIN_PROMPT_NAME, language, FEEDBACK_EXPLAIN_PROMPT_VERSION).template;
    const inputTokens = result.usage?.input_tokens ?? estimateTokens(system + JSON.stringify(payload));
    const outputTokens = result.usage?.output_tokens ?? estimateTokens(result.answer);
    const model = MODELS.anthropicFeedback;
    await writeBillableUsage({
      userId: opts.userId,
      organisationId: opts.organisationId,
      cohortId: opts.cohortId,
      service: "anthropic",
      model,
      operation: BILLABLE_OPERATIONS.FEEDBACK_EXPLAIN,
      inputUnits: inputTokens,
      outputUnits: outputTokens,
      costEstimateGbp: computeAnthropicCost(model, inputTokens, outputTokens),
      latencyMs,
    });
  }

  return result.answer;
}

export async function gradeConversation(
  ...args: Parameters<typeof gradeConversationOpenAI>
): ReturnType<typeof gradeConversationOpenAI> {
  if (isMockEnabled()) return mockConversationGrade();
  return gradeConversationOpenAI(...args);
}
