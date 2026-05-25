// Azure Speech adapter — TTS and pronunciation assessment.
// Imported only from lib/providers/tts.ts and lib/providers/pronunciation.ts.

import type { PronunciationErrorType, PronunciationResult, PronunciationWord } from "@/lib/types";
import { getAzurePronunciationLocale, getTtsVoice, getDefaultLocale, DEFAULT_LANGUAGE_ID } from "@/lib/languages";
import { fetchWithTimeout } from "@/lib/providers/http";

// Azure Speech responses are typically <5s for short utterances. 15s is a
// safe ceiling that catches stuck connections without false positives.
const AZURE_TIMEOUT_MS = 15_000;

const AZURE_SPEECH_KEY = process.env.AZURE_SPEECH_KEY;
const AZURE_SPEECH_REGION = process.env.AZURE_SPEECH_REGION ?? "westeurope";

// ── TTS ───────────────────────────────────────────────────────────────────────

export type TtsOutcome =
  | { ok: true; audio: Buffer; contentType: string }
  | { ok: false; error: string };

export async function synthesizeSpeech(
  options: { text?: string; phonemeIpa?: string; voice?: string; languageId?: string }
): Promise<TtsOutcome> {
  if (!AZURE_SPEECH_KEY) {
    return { ok: false, error: "AZURE_SPEECH_KEY not configured" };
  }
  const langId = options.languageId ?? DEFAULT_LANGUAGE_ID;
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
    const response = await fetchWithTimeout(url, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": AZURE_SPEECH_KEY,
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
        "User-Agent": "language-tool",
      },
      body: ssml,
      timeoutMs: AZURE_TIMEOUT_MS,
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

// ── Pronunciation Assessment ──────────────────────────────────────────────────

function mockPronunciationResult(referenceText: string): PronunciationResult {
  const words: PronunciationWord[] = referenceText
    .replace(/[!?.,;:'"]/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => ({
      word: word.toLowerCase(),
      accuracy: 60 + Math.floor(Math.random() * 40),
      errorType: "None" as PronunciationErrorType,
    }));
  const avg = words.length
    ? Math.round(words.reduce((sum, w) => sum + w.accuracy, 0) / words.length)
    : 75;
  return {
    transcript: referenceText,
    scores: {
      accuracy: avg,
      fluency: Math.max(0, Math.min(100, avg - 4 + Math.floor(Math.random() * 8))),
      completeness: 97,
      pronunciation: Math.max(0, avg - 2),
    },
    words,
  };
}

export type PronunciationOutcome =
  | { ok: true; result: PronunciationResult }
  | { ok: false; error: string };

export async function assessPronunciationAzure(
  audioBase64: string,
  referenceText: string,
  languageId: string = DEFAULT_LANGUAGE_ID
): Promise<PronunciationOutcome> {
  if (!AZURE_SPEECH_KEY) {
    return { ok: true, result: mockPronunciationResult(referenceText) };
  }

  const locale = await getAzurePronunciationLocale(languageId);

  try {
    const base64Data = audioBase64.includes(",") ? audioBase64.split(",")[1] : audioBase64;
    const mimeType = audioBase64.startsWith("data:")
      ? audioBase64.split(";base64,")[0].slice(5)
      : "audio/wav";
    const audioBuffer = Buffer.from(base64Data, "base64");

    const config = {
      ReferenceText: referenceText,
      GradingSystem: "HundredMark",
      Granularity: "Phoneme",
      EnableMiscue: true,
    };
    const configBase64 = Buffer.from(JSON.stringify(config)).toString("base64");

    const url = new URL(
      `https://${AZURE_SPEECH_REGION}.stt.speech.microsoft.com/speech/recognition/interactive/cognitiveservices/v1`
    );
    url.searchParams.set("language", locale);
    url.searchParams.set("format", "detailed");

    const response = await fetchWithTimeout(url.toString(), {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": AZURE_SPEECH_KEY,
        "Content-Type": mimeType,
        "Pronunciation-Assessment": configBase64,
      },
      body: audioBuffer,
      timeoutMs: AZURE_TIMEOUT_MS,
    });

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      const msg = `HTTP ${response.status}${text ? `: ${text.slice(0, 120)}` : ""}`;
      console.error(`[Azure] Pronunciation Assessment ${msg}`);
      return { ok: false, error: msg };
    }

    const data = await response.json() as Record<string, unknown>;
    const nBest = data?.NBest as Array<Record<string, unknown>> | undefined;
    const best = nBest?.[0];
    if (!best) return { ok: false, error: "No result returned from Azure" };

    function score(obj: Record<string, unknown>, key: string): number {
      const top = obj[key];
      if (top != null) return Number(top);
      const nested = (obj.PronunciationAssessment as Record<string, unknown> | undefined)?.[key];
      if (nested != null) return Number(nested);
      return 0;
    }
    function maybeScore(obj: Record<string, unknown>, key: string): number | undefined {
      const top = obj[key];
      if (top != null) return Number(top);
      const nested = (obj.PronunciationAssessment as Record<string, unknown> | undefined)?.[key];
      if (nested != null) return Number(nested);
      return undefined;
    }
    function errorType(obj: Record<string, unknown>): PronunciationErrorType {
      const top = obj.ErrorType;
      if (top != null) return top as PronunciationErrorType;
      const nested = (obj.PronunciationAssessment as Record<string, unknown> | undefined)?.ErrorType;
      return (nested ?? "None") as PronunciationErrorType;
    }

    const rawWords = (best.Words as Array<Record<string, unknown>> | undefined) ?? [];
    const TICKS_TO_S = 1e-7;
    const words: PronunciationWord[] = rawWords.map((w) => {
      const rawSyllables = w.Syllables as Array<Record<string, unknown>> | undefined;
      const rawPhonemes = w.Phonemes as Array<Record<string, unknown>> | undefined;
      return {
        word: String(w.Word ?? ""),
        accuracy: score(w, "AccuracyScore"),
        errorType: errorType(w),
        offset: w.Offset != null ? Number(w.Offset) * TICKS_TO_S : undefined,
        duration: w.Duration != null ? Number(w.Duration) * TICKS_TO_S : undefined,
        syllables: rawSyllables?.map((s) => ({
          text: String(s.Grapheme ?? s.Syllable ?? ""),
          accuracy: score(s, "AccuracyScore"),
        })),
        phonemes: rawPhonemes
          ?.map((p) => ({
            phoneme: String(p.Phoneme ?? ""),
            accuracy: score(p, "AccuracyScore"),
          }))
          .filter((p) => p.phoneme !== ""),
      };
    });

    return {
      ok: true,
      result: {
        transcript: String(best.Lexical ?? best.Display ?? ""),
        scores: {
          accuracy: score(best, "AccuracyScore"),
          fluency: maybeScore(best, "FluencyScore"),
          completeness: maybeScore(best, "CompletenessScore"),
          pronunciation: maybeScore(best, "PronScore") ?? maybeScore(best, "PronunciationScore"),
        },
        words,
      },
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Unknown error";
    console.error("[Azure] Pronunciation Assessment error:", error);
    return { ok: false, error: msg };
  }
}
