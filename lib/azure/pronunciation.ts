import type { PronunciationErrorType, PronunciationResult, PronunciationWord } from "@/lib/types";
import { getAzurePronunciationLocale } from "@/lib/languages";

const AZURE_SPEECH_KEY = process.env.AZURE_SPEECH_KEY;
const AZURE_SPEECH_REGION = process.env.AZURE_SPEECH_REGION ?? "westeurope";

function mockResult(referenceText: string): PronunciationResult {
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

export async function assessPronunciation(
  audioBase64: string,
  referenceText: string,
  languageId = "nl"
): Promise<PronunciationOutcome> {
  if (!AZURE_SPEECH_KEY) {
    return { ok: true, result: mockResult(referenceText) };
  }

  const locale = await getAzurePronunciationLocale(languageId);
  console.log(`[Azure] region=${AZURE_SPEECH_REGION} key=${AZURE_SPEECH_KEY.slice(0, 4)}… locale=${locale}`);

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

    const response = await fetch(url.toString(), {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": AZURE_SPEECH_KEY,
        "Content-Type": mimeType,
        "Pronunciation-Assessment": configBase64,
      },
      body: audioBuffer,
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

    // Azure returns scores either top-level on the object (REST short-audio format)
    // or nested under PronunciationAssessment (SDK format). Support both.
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

    const TICKS_TO_S = 1e-7; // Azure uses 100-nanosecond ticks
    const words: PronunciationWord[] = rawWords.map((w) => {
      const rawSyllables = w.Syllables as Array<Record<string, unknown>> | undefined;
      const rawPhonemes = w.Phonemes as Array<Record<string, unknown>> | undefined;
      return {
        word: String(w.Word ?? ""),
        accuracy: score(w, "AccuracyScore"),
        errorType: errorType(w),
        offset: w.Offset != null ? Number(w.Offset) * TICKS_TO_S : undefined,
        duration: w.Duration != null ? Number(w.Duration) * TICKS_TO_S : undefined,
        // Use Grapheme as syllable text (Syllable field is often empty in REST short-audio format)
        syllables: rawSyllables?.map((s) => ({
          text: String(s.Grapheme ?? s.Syllable ?? ""),
          accuracy: score(s, "AccuracyScore"),
        })),
        // Phoneme names can be empty strings in the REST format — keep the accuracy, omit empty names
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
