// TTS capability — wraps the Azure Speech TTS adapter.
// All call sites must import from here, not from adapters directly.

import {
  synthesizeSpeech as synthesizeSpeechAzure,
  type TtsOutcome,
} from "@/lib/providers/adapters/azure-speech";
import { isMockEnabled, mockTts } from "@/lib/providers/adapters/mock";

export type { TtsOutcome };

export async function synthesizeSpeech(
  options: Parameters<typeof synthesizeSpeechAzure>[0]
): Promise<TtsOutcome> {
  if (isMockEnabled()) return mockTts();
  // TODO A10: write billable_usage row here before returning
  return synthesizeSpeechAzure(options);
}
