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
