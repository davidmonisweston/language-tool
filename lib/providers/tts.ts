// TTS capability — wraps the Azure Speech TTS adapter.
// All call sites must import from here, not from adapters directly.

import {
  synthesizeSpeech as synthesizeSpeechAzure,
  type TtsOutcome,
} from "@/lib/providers/adapters/azure-speech";
import { isMockEnabled, mockTts } from "@/lib/providers/adapters/mock";
import { computeAzureTtsCost } from "@/lib/providers/pricing";
import { writeBillableUsage } from "@/lib/store";
import { BILLABLE_OPERATIONS } from "@/lib/billable-operations";

export type { TtsOutcome };

type TtsOpts = { userId?: string; organisationId?: string | null; cohortId?: string | null };

export async function synthesizeSpeech(
  options: Parameters<typeof synthesizeSpeechAzure>[0],
  opts?: TtsOpts
): Promise<TtsOutcome> {
  if (isMockEnabled()) return mockTts();

  const result = await synthesizeSpeechAzure(options);

  if (opts?.userId && result.ok) {
    const charCount = options.text?.length ?? options.phonemeIpa?.length ?? 0;
    await writeBillableUsage({
      userId: opts.userId,
      organisationId: opts.organisationId,
      cohortId: opts.cohortId,
      service: "azure",
      operation: BILLABLE_OPERATIONS.TTS,
      inputUnits: charCount,
      costEstimateGbp: computeAzureTtsCost(charCount),
    });
  }

  return result;
}
