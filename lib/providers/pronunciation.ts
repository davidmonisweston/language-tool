// Pronunciation capability — wraps the Azure Speech pronunciation adapter.
// All call sites must import from here, not from adapters directly.

import {
  assessPronunciationAzure,
  type PronunciationOutcome,
} from "@/lib/providers/adapters/azure-speech";
import { isMockEnabled, mockPronunciationResult } from "@/lib/providers/adapters/mock";

export type { PronunciationOutcome };

export async function assessPronunciation(
  audioBase64: string,
  referenceText: string,
  languageId = "nl"
): Promise<PronunciationOutcome> {
  if (isMockEnabled()) return mockPronunciationResult(referenceText);
  // TODO A10: write billable_usage row here before returning
  return assessPronunciationAzure(audioBase64, referenceText, languageId);
}
