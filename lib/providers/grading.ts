// Grading capability — wraps the Anthropic rubric + conversation grading adapters.
// All call sites in lib/ and app/ must import from here, not from adapters directly.

import type { Exercise, FeedbackEvent } from "@/lib/types";
import {
  evaluateRubricWithAnthropic,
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
import { writeBillableUsage, getUserDailyUsage } from "@/lib/store";
import { checkUserCap, CapExceededError } from "@/lib/limits";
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

  if (opts?.userId) {
    const usage = await getUserDailyUsage(opts.userId);
    const cap = checkUserCap(usage, "grading_daily");
    if (!cap.allowed) {
      throw new CapExceededError(
        "cap_grading_daily",
        "You have reached your daily limit for writing feedback. Your limit resets tomorrow.",
        cap.resetsAt
      );
    }
    const costCap = checkUserCap(usage, "cost_monthly");
    if (!costCap.allowed) {
      throw new CapExceededError(
        "cap_cost_monthly",
        "You have reached your monthly usage limit. Please contact support."
      );
    }
  }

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
    const inputTokens = estimateTokens(system + userPayload);
    const outputTokens = 200; // conservative estimate; max_tokens is 400
    const model = MODELS.anthropicGrading;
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

  const t0 = Date.now();
  const result = await answerFeedbackQuestionWithAnthropic(payload);
  const latencyMs = Date.now() - t0;

  if (opts?.userId) {
    const language = payload.exercise.languageId ?? DEFAULT_LANGUAGE_ID;
    const system = getPrompt(FEEDBACK_EXPLAIN_PROMPT_NAME, language, FEEDBACK_EXPLAIN_PROMPT_VERSION).template;
    const inputTokens = estimateTokens(system + payload.question + payload.learnerInput);
    const outputTokens = 150;
    const model = MODELS.anthropicGrading;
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

  return result;
}

export async function gradeConversation(
  ...args: Parameters<typeof gradeConversationOpenAI>
): ReturnType<typeof gradeConversationOpenAI> {
  if (isMockEnabled()) return mockConversationGrade();
  return gradeConversationOpenAI(...args);
}
