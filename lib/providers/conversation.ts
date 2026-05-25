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
import { computeOpenAiCost, estimateTokens } from "@/lib/providers/pricing";
import { writeBillableUsage, getUserDailyUsage } from "@/lib/store";
import { checkUserCap, CapExceededError } from "@/lib/limits";
import { BILLABLE_OPERATIONS } from "@/lib/billable-operations";
import { MODELS } from "@/lib/providers/models";

export type { ConversationMessage, TurnResult };
export { parseTranscript, hitRequiredWords };

const AUDIO_MODEL = MODELS.openaiAudio;

type ConvOpts = { userId?: string; organisationId?: string | null; cohortId?: string | null };

export async function getConversationOpening(
  ...args: Parameters<typeof getOpeningLine>
): ReturnType<typeof getOpeningLine> {
  return getOpeningLine(...args);
}

export async function submitConversationTurn(
  ...args: Parameters<typeof submitLearnerTurn>
): ReturnType<typeof submitLearnerTurn> {
  return submitLearnerTurn(...args);
}

export async function gradeConversation(
  transcript: Parameters<typeof gradeConversationOpenAI>[0],
  scenario: Parameters<typeof gradeConversationOpenAI>[1],
  targetGrammarNote?: Parameters<typeof gradeConversationOpenAI>[2],
  requiredWords?: Parameters<typeof gradeConversationOpenAI>[3],
  opts?: ConvOpts & { languageId?: string }
): ReturnType<typeof gradeConversationOpenAI> {
  if (isMockEnabled()) {
    return { score: 0.7, communicativeSuccess: true, hint: "[MOCK] Good work.", explanation: "[MOCK] Mock mode." };
  }

  if (opts?.userId) {
    const usage = await getUserDailyUsage(opts.userId);
    const cap = checkUserCap(usage, "conversation_daily");
    if (!cap.allowed) {
      throw new CapExceededError(
        "cap_conversation_daily",
        "You have reached your daily limit for conversation grading. Your limit resets tomorrow.",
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

  const result = await gradeConversationOpenAI(transcript, scenario, targetGrammarNote, requiredWords, opts?.languageId);

  if (opts?.userId) {
    const fullText = transcript.map(m => m.text).join(" ");
    const inputTokens = estimateTokens(fullText + scenario);
    const outputTokens = 150;
    await writeBillableUsage({
      userId: opts.userId,
      organisationId: opts.organisationId,
      cohortId: opts.cohortId,
      service: "anthropic", // gradeConversation falls back to Anthropic by default
      model: MODELS.anthropicGrading,
      operation: BILLABLE_OPERATIONS.CONVERSATION_GRADING,
      inputUnits: inputTokens,
      outputUnits: outputTokens,
      costEstimateGbp: computeOpenAiCost(AUDIO_MODEL, inputTokens, outputTokens),
    });
  }

  return result;
}
