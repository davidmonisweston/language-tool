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
import {
  computeAnthropicCost,
  computeOpenAiAudioCost,
  estimateTokens,
  estimateAudioTokensFromBase64,
  estimateAudioSeconds,
} from "@/lib/providers/pricing";
import { writeBillableUsage, getUserDailyUsage } from "@/lib/store";
import { checkUserCap, CapExceededError } from "@/lib/limits";
import { BILLABLE_OPERATIONS } from "@/lib/billable-operations";
import { MODELS } from "@/lib/providers/models";

export type { ConversationMessage, TurnResult };
export { parseTranscript, hitRequiredWords };

type ConvOpts = { userId?: string; organisationId?: string | null; cohortId?: string | null };

export async function getConversationOpening(
  scenario: string,
  openingInstruction: string,
  targetGrammarNote?: string,
  opts?: ConvOpts,
): ReturnType<typeof getOpeningLine> {
  const start = Date.now();
  const result = await getOpeningLine(scenario, openingInstruction, targetGrammarNote);

  if (opts?.userId) {
    const usage = result.audioUsage;
    const textIn  = usage?.textInputTokens  ?? estimateTokens(scenario + openingInstruction);
    const audioIn = usage?.audioInputTokens  ?? 0;
    const textOut = usage?.textOutputTokens  ?? estimateTokens(result.tutorText);
    const audioOut = usage?.audioOutputTokens ?? Math.ceil(estimateAudioSeconds(result.tutorText) * 25);
    await writeBillableUsage({
      userId: opts.userId,
      organisationId: opts.organisationId,
      cohortId: opts.cohortId,
      service: "openai",
      model: MODELS.openaiAudio,
      operation: BILLABLE_OPERATIONS.CONVERSATION_TURN,
      inputUnits: textIn + audioIn,
      outputUnits: textOut + audioOut,
      costEstimateGbp: computeOpenAiAudioCost(textIn, audioIn, textOut, audioOut),
      latencyMs: Date.now() - start,
    });
  }

  return result;
}

export async function submitConversationTurn(
  history: Parameters<typeof submitLearnerTurn>[0],
  learnerAudioBase64: Parameters<typeof submitLearnerTurn>[1],
  scenario: Parameters<typeof submitLearnerTurn>[2],
  targetGrammarNote?: Parameters<typeof submitLearnerTurn>[3],
  opts?: ConvOpts,
): ReturnType<typeof submitLearnerTurn> {
  const start = Date.now();
  const result = await submitLearnerTurn(history, learnerAudioBase64, scenario, targetGrammarNote);

  if (opts?.userId) {
    const usage = result.audioUsage;
    const historyText = history.map(m => m.text).join(" ");
    const textIn  = usage?.textInputTokens  ?? estimateTokens(scenario + historyText);
    const audioIn = usage?.audioInputTokens  ?? estimateAudioTokensFromBase64(learnerAudioBase64);
    const textOut = usage?.textOutputTokens  ?? estimateTokens(result.tutorText);
    const audioOut = usage?.audioOutputTokens ?? Math.ceil(estimateAudioSeconds(result.tutorText) * 25);
    await writeBillableUsage({
      userId: opts.userId,
      organisationId: opts.organisationId,
      cohortId: opts.cohortId,
      service: "openai",
      model: MODELS.openaiAudio,
      operation: BILLABLE_OPERATIONS.CONVERSATION_TURN,
      inputUnits: textIn + audioIn,
      outputUnits: textOut + audioOut,
      costEstimateGbp: computeOpenAiAudioCost(textIn, audioIn, textOut, audioOut),
      latencyMs: Date.now() - start,
    });
  }

  return result;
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
      service: "anthropic",
      model: MODELS.anthropicGrading,
      operation: BILLABLE_OPERATIONS.CONVERSATION_GRADING,
      inputUnits: inputTokens,
      outputUnits: outputTokens,
      costEstimateGbp: computeAnthropicCost(MODELS.anthropicGrading, inputTokens, outputTokens),
    });
  }

  return result;
}
