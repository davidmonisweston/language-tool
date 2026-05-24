// Pronunciation capability — wraps the Azure Speech pronunciation adapter.
// All call sites must import from here, not from adapters directly.

import {
  assessPronunciationAzure,
  type PronunciationOutcome,
} from "@/lib/providers/adapters/azure-speech";
import { isMockEnabled, mockPronunciationResult } from "@/lib/providers/adapters/mock";
import { computeAzurePronunciationCost, estimateAudioSeconds } from "@/lib/providers/pricing";
import { writeBillableUsage, getUserDailyUsage } from "@/lib/store";
import { checkUserCap, CapExceededError } from "@/lib/limits";

export type { PronunciationOutcome };

type PronunciationOpts = { userId?: string; organisationId?: string | null; cohortId?: string | null };

export async function assessPronunciation(
  audioBase64: string,
  referenceText: string,
  languageId = "nl",
  opts?: PronunciationOpts
): Promise<PronunciationOutcome> {
  if (isMockEnabled()) return mockPronunciationResult(referenceText);

  if (opts?.userId) {
    const usage = await getUserDailyUsage(opts.userId);
    const cap = checkUserCap(usage, "pronunciation_daily");
    if (!cap.allowed) {
      throw new CapExceededError(
        "cap_pronunciation_daily",
        "You have reached your daily limit for pronunciation assessments. Your limit resets tomorrow.",
        cap.resetsAt
      );
    }
  }

  const t0 = Date.now();
  const result = await assessPronunciationAzure(audioBase64, referenceText, languageId);
  const latencyMs = Date.now() - t0;

  if (opts?.userId) {
    const estimatedSeconds = estimateAudioSeconds(referenceText);
    await writeBillableUsage({
      userId: opts.userId,
      organisationId: opts.organisationId,
      cohortId: opts.cohortId,
      service: "azure",
      operation: "pronunciation",
      inputUnits: estimatedSeconds,
      costEstimateGbp: computeAzurePronunciationCost(estimatedSeconds),
      latencyMs,
    });
  }

  return result;
}
