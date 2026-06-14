// TTS capability — wraps the Azure Speech TTS adapter.
// All call sites must import from here, not from adapters directly.

import {
  synthesizeSpeech as synthesizeSpeechAzure,
  type TtsOutcome,
} from "@/lib/providers/adapters/azure-speech";
import { isMockEnabled, mockTts } from "@/lib/providers/adapters/mock";
import { computeAzureTtsCost } from "@/lib/providers/pricing";
import { writeBillableUsage } from "@/lib/store";
import { enforceCaps } from "@/lib/caps";
import { BILLABLE_OPERATIONS } from "@/lib/billable-operations";

export type { TtsOutcome };

type TtsOpts = { userId?: string; organisationId?: string | null; cohortId?: string | null };

export async function synthesizeSpeech(
  options: Parameters<typeof synthesizeSpeechAzure>[0],
  opts?: TtsOpts
): Promise<TtsOutcome> {
  if (isMockEnabled()) return mockTts();

  // TTS is exempt from the hard cap (see CAP_REGISTRY): routine playback hits
  // /api/tts constantly and per-call cost is negligible, so capping would 429
  // normal lesson audio. enforceCaps is a no-op for TTS but keeps the chokepoint
  // uniform (and would apply any future TTS cap automatically).
  if (opts?.userId) await enforceCaps(opts.userId, BILLABLE_OPERATIONS.TTS);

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
