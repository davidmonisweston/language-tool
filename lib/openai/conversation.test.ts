import { describe, it, expect } from "vitest";
import { parseTranscript, hitRequiredWords } from "@/lib/providers/adapters/openai";

// ---------------------------------------------------------------------------
// Phase 4.1 — parseTranscript
// ---------------------------------------------------------------------------

describe("parseTranscript — learner transcript extraction", () => {
  it("extracts learnerTranscript from [LEARNER: ...] block", () => {
    const input = "[LEARNER: ik ben blij]\n\nJa, dat is mooi!";
    const result = parseTranscript(input);
    expect(result.learnerTranscript).toBe("ik ben blij");
  });

  it("removes the [LEARNER: ...] block from tutorText", () => {
    const input = "[LEARNER: ik ben blij]\n\nJa, dat is mooi!";
    const result = parseTranscript(input);
    expect(result.tutorText).not.toContain("[LEARNER:");
    expect(result.tutorText).toBe("Ja, dat is mooi!");
  });

  it("returns null learnerTranscript when no [LEARNER:] marker is present", () => {
    const input = "Goedemorgen! Hoe gaat het met u?";
    const result = parseTranscript(input);
    expect(result.learnerTranscript).toBeNull();
    expect(result.tutorText).toBe("Goedemorgen! Hoe gaat het met u?");
  });

  it("handles (unclear) transcript gracefully", () => {
    const input = "[LEARNER: (unclear)]\n\nKunt u dat herhalen, alstublieft?";
    const result = parseTranscript(input);
    expect(result.learnerTranscript).toBe("(unclear)");
    expect(result.tutorText).toBe("Kunt u dat herhalen, alstublieft?");
  });

  it("returns full text as tutorText when input has no LEARNER block", () => {
    const input = "Wat doet u voor de kost?";
    const result = parseTranscript(input);
    expect(result.tutorText).toBe("Wat doet u voor de kost?");
    expect(result.learnerTranscript).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Phase 4.2 — hitRequiredWords
// ---------------------------------------------------------------------------

describe("hitRequiredWords — required-word coverage", () => {
  it("returns empty array when no required words given", () => {
    expect(hitRequiredWords("ik ben blij", [])).toEqual([]);
  });

  it("returns words NOT found in the turn text", () => {
    const missing = hitRequiredWords("ik woon in Amsterdam", ["woon", "fiets"]);
    expect(missing).toContain("fiets");
    expect(missing).not.toContain("woon");
  });

  it("returns empty array when all required words are present", () => {
    const missing = hitRequiredWords("ik heb een afspraak gemaakt", ["afspraak", "gemaakt"]);
    expect(missing).toHaveLength(0);
  });

  it("is case-insensitive", () => {
    const missing = hitRequiredWords("Ik Ben Blij", ["ik", "ben", "blij"]);
    expect(missing).toHaveLength(0);
  });

  it("ignores punctuation when matching", () => {
    const missing = hitRequiredWords("ik ben blij!", ["blij"]);
    expect(missing).toHaveLength(0);
  });

  it("returns all required words as missing when turn text is empty", () => {
    const missing = hitRequiredWords("", ["afspraak", "verzetten"]);
    expect(missing).toContain("afspraak");
    expect(missing).toContain("verzetten");
  });

  it("handles multi-word required phrases", () => {
    const missing = hitRequiredWords("ik moet mijn afspraak verzetten", ["mijn afspraak"]);
    expect(missing).toHaveLength(0);
  });
});
