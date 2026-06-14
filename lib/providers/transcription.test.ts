import { describe, it, expect } from "vitest";
import { DEFAULT_LANGUAGE_ID } from "@/lib/types";
import { resolveTranscriptionLanguage, transcriptionSteerPrompt, realtimeTranscriptionConfig } from "@/lib/providers/transcription";

describe("resolveTranscriptionLanguage", () => {
  it("accepts a valid two-letter code", () => {
    expect(resolveTranscriptionLanguage("en")).toBe("en");
  });

  it("falls back to the default for missing, malformed, or non-two-letter input", () => {
    expect(resolveTranscriptionLanguage(undefined)).toBe(DEFAULT_LANGUAGE_ID);
    expect(resolveTranscriptionLanguage("")).toBe(DEFAULT_LANGUAGE_ID);
    expect(resolveTranscriptionLanguage("EN")).toBe(DEFAULT_LANGUAGE_ID); // uppercase rejected
    expect(resolveTranscriptionLanguage("eng")).toBe(DEFAULT_LANGUAGE_ID); // not two letters
    expect(resolveTranscriptionLanguage(123)).toBe(DEFAULT_LANGUAGE_ID);
  });
});

describe("transcriptionSteerPrompt", () => {
  // The live bug: the transcription model transcribed Dutch speech as Afrikaans
  // ("Ek wil 'n afspraak asseblief"). The steering prompt must seed the course
  // language's vocabulary/orthography so the model stays in that language.
  it("returns a non-empty steering prompt for the course (default) language", () => {
    const steer = transcriptionSteerPrompt(DEFAULT_LANGUAGE_ID);
    expect(steer.length).toBeGreaterThan(0);
    // nl-specific: must seed Dutch forms, not the Afrikaans ones it drifted to.
    expect(steer.toLowerCase()).toContain("alstublieft"); // not Afrikaans "asseblief"
    expect(steer.toLowerCase()).toContain("afspraak");
  });

  it("does not seed Afrikaans spellings that the model was drifting to", () => {
    const steer = transcriptionSteerPrompt(DEFAULT_LANGUAGE_ID).toLowerCase();
    expect(steer).not.toContain("asseblief");
    expect(steer).not.toContain("hoofpyn");
    expect(steer).not.toMatch(/\bek\b/); // Afrikaans "Ek" vs Dutch "Ik"
  });

  it("returns empty string for a language with no registered steer prompt", () => {
    expect(transcriptionSteerPrompt("xx")).toBe("");
  });
});

describe("realtimeTranscriptionConfig", () => {
  // Regression: the live realtime conversation transcribed Dutch speech as
  // Afrikaans ("Ek sou op 'n cruise wil gaan") because the session config set
  // `language` but not the steering `prompt` — the model underweights `language`
  // on short clips. The realtime config MUST carry the steer prompt, like the
  // standalone /api/transcribe path does.
  it("includes the steer prompt for the course language (Dutch→Afrikaans fix)", () => {
    const cfg = realtimeTranscriptionConfig(DEFAULT_LANGUAGE_ID, "stt-test-model");
    expect(cfg.language).toBe(DEFAULT_LANGUAGE_ID);
    expect(cfg.model).toBe("stt-test-model");
    expect((cfg.prompt ?? "").toLowerCase()).toContain("alstublieft"); // Dutch steer, not Afrikaans
  });

  it("omits the prompt field when the language has no registered steer prompt", () => {
    const cfg = realtimeTranscriptionConfig("xx", "stt-test-model");
    expect(cfg.prompt).toBeUndefined();
    expect(cfg.language).toBe("xx");
  });
});
