// Grading capability — wraps the Anthropic rubric + conversation grading adapters.
// All call sites in lib/ and app/ must import from here, not from adapters directly.

import type { Exercise, FeedbackEvent } from "@/lib/types";
import {
  evaluateRubricWithAnthropic,
  hasAnthropicRubricSupport,
  answerFeedbackQuestionWithAnthropic,
  parseRubricToolResponse,
} from "@/lib/providers/adapters/anthropic";
import { gradeConversation as gradeConversationOpenAI } from "@/lib/providers/adapters/openai";
import { isMockEnabled, mockRubricGrade, mockConversationGrade } from "@/lib/providers/adapters/mock";

export type { RubricEvaluation } from "@/lib/providers/adapters/anthropic";
export type { ConversationMessage } from "@/lib/providers/adapters/openai";

// Re-export pure helpers consumed by tests and routes.
export { hasAnthropicRubricSupport, parseRubricToolResponse };

export async function gradeWithRubric(
  exercise: Exercise,
  learnerInput: string
): Promise<ReturnType<typeof evaluateRubricWithAnthropic>> {
  if (isMockEnabled()) return mockRubricGrade(exercise, learnerInput);
  // TODO A10: write billable_usage row here before returning
  return evaluateRubricWithAnthropic(exercise, learnerInput);
}

export async function explainFeedback(payload: {
  exercise: Exercise;
  learnerInput: string;
  feedback: FeedbackEvent;
  question: string;
}): Promise<string> {
  if (isMockEnabled()) return "[MOCK] Explanation not available in mock mode.";
  // TODO A10: write billable_usage row here before returning
  return answerFeedbackQuestionWithAnthropic(payload);
}

export async function gradeConversation(
  ...args: Parameters<typeof gradeConversationOpenAI>
): ReturnType<typeof gradeConversationOpenAI> {
  if (isMockEnabled()) return mockConversationGrade();
  // TODO A10: write billable_usage row here before returning
  return gradeConversationOpenAI(...args);
}
