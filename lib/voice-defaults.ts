// Client-safe TTS voice defaults, keyed by LanguageId.
//
// Server code should prefer `getTtsVoice(languageId, gender)` from
// lib/languages.ts which reads the canonical DB row. This file exists
// because client components cannot import server-only helpers, so we
// duplicate the defaults here. The arch-check allowList for the
// `no_hardcoded_nl_nl_locale` rule treats this file as canonical.
//
// To add a new language: add a row to `language_locales` in the DB, then
// add an entry here matching the row.

import type { LanguageId } from "@/lib/types";

export type VoiceProfile = {
  female: string;
  male: string;
  /** Generic locale tag for SpeechSynthesisUtterance.lang. */
  utteranceLang: string;
};

export const VOICE_DEFAULTS: Record<LanguageId, VoiceProfile> = {
  nl: {
    female: "nl-NL-FennaNeural",
    male: "nl-NL-MaartenNeural",
    utteranceLang: "nl-NL",
  },
};
