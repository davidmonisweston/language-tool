import { describe, it, expect } from "vitest";
import { runDeterministicChecks } from "@/lib/diagnostics/deterministic";
import { DEFAULT_LANGUAGE_ID } from "@/lib/languages";
import type { Misconception } from "@/lib/types";

const MOCK_MISCONCEPTIONS: Misconception[] = [
  {
    id: "nl.transfer.en.hebben_motion_verb",
    languageId: DEFAULT_LANGUAGE_ID,
    pattern: "\\b(heb|hebt|heeft|hebben|had|hadden)\\b.{0,40}\\b(gegaan|gekomen|gevallen|gereden|gevlogen|gelopen)\\b",
    targetSkillId: "nl.grammar.perfect.auxiliary_zijn",
    likelyCause: "English transfer: uses 'have' for all perfect tenses",
    repairPrompt: "Motion verbs take 'zijn' in the perfect tense, not 'hebben'.",
    examples: ["ik heb gegaan", "hij heeft gefietst"],
    severity: "high",
    cefrBand: "A2 Consolidation",
    version: 1,
  },
  {
    id: "nl.transfer.en.voor_duration",
    languageId: DEFAULT_LANGUAGE_ID,
    pattern: "\\bvoor\\s+(\\w+\\s+)?(jaar|maanden|weken|dagen|uur|minuten)\\b",
    targetSkillId: "nl.lexis.prepositions.time",
    likelyCause: "English 'for' used for time duration",
    repairPrompt: "Use 'al ... lang' or just a time expression without a preposition for duration.",
    examples: ["ik woon hier voor twee jaar"],
    severity: "medium",
    cefrBand: "A1 Review",
    version: 1,
  },
];

describe("runDeterministicChecks", () => {
  it("returns empty array for clean text", () => {
    const result = runDeterministicChecks("Ik ben naar de winkel gegaan.", MOCK_MISCONCEPTIONS);
    expect(result).toHaveLength(0);
  });

  it("detects hebben_motion_verb misconception", () => {
    const result = runDeterministicChecks("Ik heb naar huis gegaan.", MOCK_MISCONCEPTIONS);
    expect(result).toHaveLength(1);
    expect(result[0].misconceptionId).toBe("nl.transfer.en.hebben_motion_verb");
    expect(result[0].errorTag).toBe("hebben_motion_verb");
    expect(result[0].severity).toBe("high");
    expect(result[0].source).toBe("deterministic");
    expect(result[0].confidence).toBe(0.85);
  });

  it("populates suggestedCorrection from repairPrompt", () => {
    const result = runDeterministicChecks("Ik heb naar huis gegaan.", MOCK_MISCONCEPTIONS);
    expect(result[0].suggestedCorrection).toBe(
      "Motion verbs take 'zijn' in the perfect tense, not 'hebben'."
    );
  });

  it("detects voor_duration misconception", () => {
    const result = runDeterministicChecks(
      "Ik woon hier voor twee jaar.",
      MOCK_MISCONCEPTIONS
    );
    expect(result.some((i) => i.misconceptionId === "nl.transfer.en.voor_duration")).toBe(true);
    expect(result.find((i) => i.misconceptionId === "nl.transfer.en.voor_duration")?.suggestedCorrection)
      .toBe("Use 'al ... lang' or just a time expression without a preposition for duration.");
  });

  it("sets communicativeImpact from severity", () => {
    const result = runDeterministicChecks("Ik heb naar huis gegaan.", MOCK_MISCONCEPTIONS);
    expect(result[0].communicativeImpact).toBe("high");
  });

  it("detects multiple issues in one sentence", () => {
    const text = "Ik heb gegaan en woon hier voor twee jaar.";
    const result = runDeterministicChecks(text, MOCK_MISCONCEPTIONS);
    expect(result.length).toBeGreaterThanOrEqual(2);
  });

  it("is case-insensitive", () => {
    const result = runDeterministicChecks("IK HEB GEGAAN.", MOCK_MISCONCEPTIONS);
    expect(result.length).toBeGreaterThan(0);
  });

  it("skips malformed patterns without throwing", () => {
    const broken: Misconception[] = [{
      id: "nl.test.broken",
      languageId: DEFAULT_LANGUAGE_ID,
      pattern: "[invalid",
      targetSkillId: "nl.grammar.test",
      likelyCause: "test",
      repairPrompt: "test",
      examples: [],
      severity: "low",
      cefrBand: "A1 Review",
      version: 1,
    }];
    expect(() => runDeterministicChecks("test", broken)).not.toThrow();
    expect(runDeterministicChecks("test", broken)).toHaveLength(0);
  });
});
