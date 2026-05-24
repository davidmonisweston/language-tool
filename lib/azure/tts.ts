import { getTtsVoice, getDefaultLocale } from "@/lib/languages";

const AZURE_SPEECH_KEY = process.env.AZURE_SPEECH_KEY;
const AZURE_SPEECH_REGION = process.env.AZURE_SPEECH_REGION ?? "westeurope";

export type TtsOutcome =
  | { ok: true; audio: Buffer; contentType: string }
  | { ok: false; error: string };

export async function synthesizeDutch(
  options: { text?: string; phonemeIpa?: string; voice?: string; languageId?: string }
): Promise<TtsOutcome> {
  if (!AZURE_SPEECH_KEY) {
    return { ok: false, error: "AZURE_SPEECH_KEY not configured" };
  }
  const langId = options.languageId ?? "nl";
  const voice = options.voice ?? (await getTtsVoice(langId, "female"));
  const locale = await getDefaultLocale(langId);
  const inner = options.phonemeIpa
    ? `<phoneme alphabet="ipa" ph="${escapeXml(options.phonemeIpa)}"></phoneme>`
    : options.text
    ? escapeXml(options.text)
    : null;
  if (!inner) {
    return { ok: false, error: "Provide text or phonemeIpa" };
  }
  const ssml = `<speak version="1.0" xml:lang="${locale}"><voice name="${voice}">${inner}</voice></speak>`;
  const url = `https://${AZURE_SPEECH_REGION}.tts.speech.microsoft.com/cognitiveservices/v1`;
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": AZURE_SPEECH_KEY,
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
        "User-Agent": "language-tool",
      },
      body: ssml,
    });
    if (!response.ok) {
      const text = await response.text().catch(() => "");
      return { ok: false, error: `HTTP ${response.status}${text ? `: ${text.slice(0, 120)}` : ""}` };
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    return { ok: true, audio: buffer, contentType: "audio/mpeg" };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "TTS request failed" };
  }
}

function escapeXml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}
