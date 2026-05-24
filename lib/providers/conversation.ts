// Conversation capability — wraps the OpenAI conversation adapter.
// All call sites must import from here, not from adapters directly.

import {
  getOpeningLine,
  submitLearnerTurn,
  gradeConversation as gradeConversationOpenAI,
  parseTranscript,
  hitRequiredWords,
  type ConversationMessage,
  type TurnResult,
} from "@/lib/providers/adapters/openai";
import { isMockEnabled } from "@/lib/providers/adapters/mock";

export type { ConversationMessage, TurnResult };
export { parseTranscript, hitRequiredWords };

export async function getConversationOpening(
  ...args: Parameters<typeof getOpeningLine>
): ReturnType<typeof getOpeningLine> {
  // TODO A10: write billable_usage row here before returning
  return getOpeningLine(...args);
}

export async function submitConversationTurn(
  ...args: Parameters<typeof submitLearnerTurn>
): ReturnType<typeof submitLearnerTurn> {
  // TODO A10: write billable_usage row here before returning
  return submitLearnerTurn(...args);
}

export async function gradeConversation(
  ...args: Parameters<typeof gradeConversationOpenAI>
): ReturnType<typeof gradeConversationOpenAI> {
  // Grading via grading.ts for mock support; delegated here for conversation-specific routing
  if (isMockEnabled()) {
    return { score: 0.7, communicativeSuccess: true, hint: "[MOCK] Good work.", explanation: "[MOCK] Mock mode." };
  }
  // TODO A10: write billable_usage row here before returning
  return gradeConversationOpenAI(...args);
}
