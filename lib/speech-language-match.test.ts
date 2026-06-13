import { describe, it, expect } from "vitest";
import { DEFAULT_LANGUAGE_ID } from "@/lib/types";
import { VOICE_DEFAULTS } from "@/lib/voice-defaults";
import { resolveTranscriptionLanguage, transcriptionSteerPrompt } from "@/lib/providers/transcription";

// Every speech capability must resolve to the SAME language as the course it is
// teaching — never a different (often closely related) language. This pins the
// invariant at the config layer: the TTS voice/locale and the STT transcription
// language for each supported language are actually for that language. Adding a
// new language without consistent speech config (e.g. a Dutch voice or an
// Afrikaans-drifting transcription on a non-Dutch course) fails here.
//
// NOTE: this checks configuration consistency. End-to-end the client still
// resolves the active language from DEFAULT_LANGUAGE_ID rather than the loaded
// exercise's languageId (the lesson player is single-language by design today,
// with TODOs to thread the exercise language through when LanguageId widens).
const SUPPORTED_LANGUAGES = Object.keys(VOICE_DEFAULTS);

describe("speech language matches the course language", () => {
  it("configures the default course language", () => {
    expect(SUPPORTED_LANGUAGES).toContain(DEFAULT_LANGUAGE_ID);
  });

  describe.each(SUPPORTED_LANGUAGES)("language: %s", (lang) => {
    const profile = VOICE_DEFAULTS[lang as keyof typeof VOICE_DEFAULTS];

    it("TTS voices and utterance locale are for this language", () => {
      // Azure voice IDs and the utterance tag are BCP-47 (primary subtag,
      // then region). The primary subtag must equal the course language id.
      expect(profile.female.toLowerCase().startsWith(`${lang}-`)).toBe(true);
      expect(profile.male.toLowerCase().startsWith(`${lang}-`)).toBe(true);
      const utter = profile.utteranceLang.toLowerCase();
      expect(utter === lang || utter.startsWith(`${lang}-`)).toBe(true);
    });

    it("STT resolves to this language and has a steering prompt", () => {
      expect(resolveTranscriptionLanguage(lang)).toBe(lang);
      expect(transcriptionSteerPrompt(lang).length).toBeGreaterThan(0);
    });
  });
});
