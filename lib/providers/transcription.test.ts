import { describe, it, expect } from "vitest";
import { resolveTranscriptionLanguage, transcriptionSteerPrompt } from "@/lib/providers/transcription";

describe("resolveTranscriptionLanguage", () => {
  it("accepts a valid two-letter code", () => {
    expect(resolveTranscriptionLanguage("en")).toBe("en");
  });

  it("falls back to the default (nl) for missing, malformed, or non-two-letter input", () => {
    expect(resolveTranscriptionLanguage(undefined)).toBe("nl");
    expect(resolveTranscriptionLanguage("")).toBe("nl");
    expect(resolveTranscriptionLanguage("NL")).toBe("nl"); // uppercase rejected
    expect(resolveTranscriptionLanguage("eng")).toBe("nl"); // not two letters
    expect(resolveTranscriptionLanguage(123)).toBe("nl");
  });
});

describe("transcriptionSteerPrompt", () => {
  // The live bug: the transcription model transcribed Dutch speech as Afrikaans
  // ("Ek wil 'n afspraak asseblief"). The steering prompt must seed Dutch
  // vocabulary/orthography so the model stays in Dutch.
  it("returns a non-empty Dutch steering prompt for nl", () => {
    const steer = transcriptionSteerPrompt("nl");
    expect(steer.length).toBeGreaterThan(0);
    expect(steer.toLowerCase()).toContain("alstublieft"); // Dutch, not Afrikaans "asseblief"
    expect(steer.toLowerCase()).toContain("afspraak");
  });

  it("does not seed Afrikaans spellings that the model was drifting to", () => {
    const steer = transcriptionSteerPrompt("nl").toLowerCase();
    expect(steer).not.toContain("asseblief");
    expect(steer).not.toContain("hoofpyn");
    expect(steer).not.toMatch(/\bek\b/); // Afrikaans "Ek" vs Dutch "Ik"
  });

  it("returns empty string for a language with no registered steer prompt", () => {
    expect(transcriptionSteerPrompt("xx")).toBe("");
  });
});
