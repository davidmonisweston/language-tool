import { DEFAULT_LANGUAGE_ID } from "@/lib/types";
import { getPromptIfExists } from "@/prompts/index";

/**
 * Resolve the transcription language from a client-supplied value. Accepts only
 * BCP-47-style two-letter codes; otherwise falls back to the product default.
 */
export function resolveTranscriptionLanguage(requested: unknown): string {
  return typeof requested === "string" && /^[a-z]{2}$/.test(requested)
    ? requested
    : DEFAULT_LANGUAGE_ID;
}

/**
 * Steering text for OpenAI's transcription `prompt` field, biasing the model
 * toward the target language's vocabulary and spelling. The transcription model
 * underweights the `language` parameter for short clips and drifts to a close
 * language (Dutch → Afrikaans), so this disambiguates. Empty string when the
 * language has no registered steer prompt (caller should then omit the field).
 */
export function transcriptionSteerPrompt(language: string): string {
  return getPromptIfExists("transcription-steer", language, 1)?.template ?? "";
}

/**
 * Build the OpenAI Realtime API `audio.input.transcription` config for a target
 * language. Mirrors the standalone /api/transcribe path: it sets `language` AND a
 * steering `prompt` (when one is registered), because the transcription model
 * underweights `language` on the short clips a live conversation produces and
 * drifts to a close language — Dutch speech came back as Afrikaans ("Ek sou ...").
 * The `prompt` field is omitted when no steer prompt exists for the language.
 */
export function realtimeTranscriptionConfig(
  language: string,
  model: string,
): { model: string; language: string; prompt?: string } {
  const steer = transcriptionSteerPrompt(language);
  return steer ? { model, language, prompt: steer } : { model, language };
}
