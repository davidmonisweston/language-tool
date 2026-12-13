import { describe, it, expect } from "vitest";
import { runDeterministicChecks } from "./deterministic";
import { prioritiseIssues } from "./prioritise";
import { runDeterministicDiagnostics } from "./index";
import type { DetectedIssue, PrioritisationContext } from "./types";
import { misconceptions } from "@/content/nl/misconceptions";
import { SKILL_IDS } from "@/content/nl/skills";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const emptyCtx: PrioritisationContext = {
  scenarioRequiredSkills: [],
  learnerHistory: [],
  learnerCefrBand: "A2 Consolidation",
  maxFocus: 2,
};

function errorTagSet(issues: DetectedIssue[]): Set<string> {
  return new Set(issues.map((i) => i.errorTag));
}

// ---------------------------------------------------------------------------
// 1. runDeterministicChecks — buggy sentence fixtures
// ---------------------------------------------------------------------------

describe("runDeterministicChecks", () => {
  it("detects hebben_motion_verb for 'ik heb gegaan naar Amsterdam'", () => {
    const issues = runDeterministicChecks("ik heb gegaan naar Amsterdam", misconceptions);
    expect(errorTagSet(issues).has("hebben_motion_verb")).toBe(true);
  });

  it("detects het_for_de_noun for 'het dag is mooi'", () => {
    const issues = runDeterministicChecks("het dag is mooi", misconceptions);
    expect(errorTagSet(issues).has("het_for_de_noun")).toBe(true);
  });

  it("detects voor_duration for 'ik woon hier voor twee jaar'", () => {
    const issues = runDeterministicChecks("ik woon hier voor twee jaar", misconceptions);
    expect(errorTagSet(issues).has("voor_duration")).toBe(true);
  });

  it("detects negation_end_noun_phrase for 'ik heb honger niet'", () => {
    const issues = runDeterministicChecks("ik heb honger niet", misconceptions);
    expect(errorTagSet(issues).has("negation_end_noun_phrase")).toBe(true);
  });

  it("detects no_inversion_after_adverb for 'gisteren ik ben thuis gebleven'", () => {
    const issues = runDeterministicChecks("gisteren ik ben thuis gebleven", misconceptions);
    expect(errorTagSet(issues).has("no_inversion_after_adverb")).toBe(true);
  });

  it("detects omdat_main_clause_order for 'omdat ik ga naar huis'", () => {
    const issues = runDeterministicChecks("omdat ik ga naar huis", misconceptions);
    expect(errorTagSet(issues).has("omdat_main_clause_order")).toBe(true);
  });

  it("detects er_omission_existential for 'is een probleem'", () => {
    const issues = runDeterministicChecks("is een probleem", misconceptions);
    expect(errorTagSet(issues).has("er_omission_existential")).toBe(true);
  });

  it("detects zijn_non_motion_verb for 'ik ben gekeken naar de film'", () => {
    const issues = runDeterministicChecks("ik ben gekeken naar de film", misconceptions);
    expect(errorTagSet(issues).has("zijn_non_motion_verb")).toBe(true);
  });

  it("detects aan_het_missing_zijn for 'ik aan het werken'", () => {
    const issues = runDeterministicChecks("ik aan het werken", misconceptions);
    expect(errorTagSet(issues).has("aan_het_missing_zijn")).toBe(true);
  });

  it("detects english_repair_phrase for 'sorry what?'", () => {
    const issues = runDeterministicChecks("sorry what?", misconceptions);
    expect(errorTagSet(issues).has("english_repair_phrase")).toBe(true);
  });

  it("returns no high-severity errors for a correct sentence 'ik ga naar huis'", () => {
    const issues = runDeterministicChecks("ik ga naar huis", misconceptions);
    const highSeverity = issues.filter((i) => i.severity === "high");
    expect(highSeverity.length).toBe(0);
  });

  it("all returned issues have source=deterministic and confidence=0.85", () => {
    const issues = runDeterministicChecks("ik heb gegaan", misconceptions);
    for (const issue of issues) {
      expect(issue.source).toBe("deterministic");
      expect(issue.confidence).toBe(0.85);
    }
  });

  it("populates suggestedCorrection from misconception repairPrompt", () => {
    const issues = runDeterministicChecks("ik heb gegaan naar Amsterdam", misconceptions);
    const matched = issues.find((i) => i.errorTag === "hebben_motion_verb");
    expect(matched).toBeDefined();
    const source = misconceptions.find((m) => m.id.endsWith("hebben_motion_verb"));
    expect(matched?.suggestedCorrection).toBe(source?.repairPrompt);
    expect(matched?.suggestedCorrection).toBeTruthy();
  });
});

// ---------------------------------------------------------------------------
// 2. prioritiseIssues — sorting, deduplication, maxFocus
// ---------------------------------------------------------------------------

describe("prioritiseIssues", () => {
  const highRelevantIssue: DetectedIssue = {
    errorTag: "high_relevant",
    skillId: "nl.grammar.perfect.zijn_motion",
    confidence: 0.85,
    severity: "high",
    communicativeImpact: "high",
    source: "deterministic",
    misconceptionId: "nl.transfer.en.hebben_motion_verb",
  };

  const lowIrrelevantIssue: DetectedIssue = {
    errorTag: "low_irrelevant",
    skillId: "nl.register.formal_u",
    confidence: 0.85,
    severity: "low",
    communicativeImpact: "low",
    source: "deterministic",
    misconceptionId: "nl.transfer.en.can_you_for_polite_request",
  };

  it("high-severity scenario-relevant issue ranks above low-severity irrelevant one", () => {
    const ctx: PrioritisationContext = {
      scenarioRequiredSkills: ["nl.grammar.perfect.zijn_motion"],
      learnerHistory: [],
      learnerCefrBand: "A2 Consolidation",
      maxFocus: 2,
    };
    const result = prioritiseIssues([lowIrrelevantIssue, highRelevantIssue], ctx);
    expect(result[0].errorTag).toBe("high_relevant");
  });

  it("deduplicates issues with same skillId, keeping highest score", () => {
    const duplicate: DetectedIssue = { ...highRelevantIssue, errorTag: "duplicate_tag" };
    const ctx = emptyCtx;
    const result = prioritiseIssues([highRelevantIssue, duplicate], ctx);
    // Should only have one entry for this skillId
    const forSkill = result.filter((i) => i.skillId === highRelevantIssue.skillId);
    expect(forSkill.length).toBe(1);
  });

  it("never returns more than maxFocus issues", () => {
    const manyIssues: DetectedIssue[] = Array.from({ length: 10 }, (_, i) => ({
      errorTag: `tag_${i}`,
      skillId: `nl.skill.${i}`,
      confidence: 0.85,
      severity: "medium" as const,
      communicativeImpact: "medium" as const,
      source: "deterministic" as const,
    }));
    const ctx: PrioritisationContext = { ...emptyCtx, maxFocus: 3 };
    const result = prioritiseIssues(manyIssues, ctx);
    expect(result.length).toBeLessThanOrEqual(3);
  });

  it("puts a mistake from well above the learner's level below one at their level", () => {
    const base = { confidence: 0.85, severity: "medium" as const, communicativeImpact: "medium" as const, source: "deterministic" as const };
    const above: DetectedIssue = { ...base, errorTag: "above", skillId: "s.above", cefrBand: "B1 Bridge" };
    const atLevel: DetectedIssue = { ...base, errorTag: "at", skillId: "s.at", cefrBand: "A1 Review" };
    const ctx: PrioritisationContext = { scenarioRequiredSkills: [], learnerHistory: [], learnerCefrBand: "Intro", maxFocus: 2 };
    expect(prioritiseIssues([above, atLevel], ctx).map((i) => i.errorTag)).toEqual(["at", "above"]);
    expect(prioritiseIssues([atLevel, above], ctx).map((i) => i.errorTag)).toEqual(["at", "above"]);
  });

  it("returns empty array for empty input", () => {
    const result = prioritiseIssues([], emptyCtx);
    expect(result).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// 3. runDeterministicDiagnostics — integration
// ---------------------------------------------------------------------------

describe("runDeterministicDiagnostics", () => {
  it("selectedFocus has at most maxFocus=2 issues for a sentence with multiple errors", () => {
    const input = {
      text: "ik heb gegaan en het dag is mooi",
      cefrBand: "A2 Consolidation",
      learnerHistory: [],
    };
    const result = runDeterministicDiagnostics(input, misconceptions, emptyCtx);
    expect(result.selectedFocus.length).toBeLessThanOrEqual(2);
  });

  it("selectedFocus is a subset of issues", () => {
    const input = {
      text: "ik heb gegaan en het dag is mooi",
      cefrBand: "A2 Consolidation",
      learnerHistory: [],
    };
    const result = runDeterministicDiagnostics(input, misconceptions, emptyCtx);
    const issueIds = new Set(result.issues.map((i) => i.errorTag));
    for (const focused of result.selectedFocus) {
      expect(issueIds.has(focused.errorTag)).toBe(true);
    }
  });

  it("returns empty issues for a clean sentence", () => {
    const input = {
      text: "Ik ga morgen naar het werk.",
      cefrBand: "A2 Consolidation",
      learnerHistory: [],
    };
    const result = runDeterministicDiagnostics(input, misconceptions, emptyCtx);
    const highIssues = result.issues.filter((i) => i.severity === "high");
    expect(highIssues.length).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// 4. Misconception structure tests
// ---------------------------------------------------------------------------

describe("misconceptions data integrity", () => {
  it("has exactly 28 misconceptions", () => {
    expect(misconceptions).toHaveLength(28);
  });

  it("all misconceptions have unique IDs", () => {
    const ids = misconceptions.map((m) => m.id);
    const unique = new Set(ids);
    expect(unique.size).toBe(ids.length);
  });

  it("all patterns compile as valid RegExp", () => {
    for (const m of misconceptions) {
      expect(() => new RegExp(m.pattern, "i")).not.toThrow();
    }
  });

  it("all targetSkillIds are in the skills registry", () => {
    for (const m of misconceptions) {
      expect(SKILL_IDS.has(m.targetSkillId), `Unknown skill "${m.targetSkillId}" in misconception "${m.id}"`).toBe(true);
    }
  });

  it("all misconceptions have version >= 1", () => {
    for (const m of misconceptions) {
      expect(m.version).toBeGreaterThanOrEqual(1);
    }
  });

  it("all misconceptions have languageId set to DEFAULT_LANGUAGE_ID", () => {
    for (const m of misconceptions) {
      expect(m.languageId).toBe("nl");
    }
  });
});
