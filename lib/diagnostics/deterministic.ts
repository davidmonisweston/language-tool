import type { Misconception } from "@/lib/types";
import type { CommunicativeImpact, DetectedIssue, IssueSeverity } from "./types";

function severityToImpact(severity: IssueSeverity): CommunicativeImpact {
  if (severity === "high") return "high";
  if (severity === "medium") return "medium";
  return "low";
}

function errorTagFromId(id: string): string {
  // "nl.transfer.en.hebben_motion_verb" → "hebben_motion_verb"
  const parts = id.split(".");
  return parts[parts.length - 1] ?? id;
}

/**
 * Runs regex-based misconception checks against the learner's text.
 * Pure function — no I/O, suitable for unit testing.
 */
export function runDeterministicChecks(
  text: string,
  misconceptions: Misconception[]
): DetectedIssue[] {
  const results: DetectedIssue[] = [];
  for (const m of misconceptions) {
    try {
      const match = new RegExp(m.pattern, "i").exec(text);
      if (match) {
        results.push({
          errorTag: errorTagFromId(m.id),
          skillId: m.targetSkillId,
          confidence: 0.85,
          severity: m.severity,
          communicativeImpact: severityToImpact(m.severity),
          source: "deterministic",
          misconceptionId: m.id,
          cefrBand: m.cefrBand,
          suggestedCorrection: m.repairPrompt,
          ...(m.rule ? { label: m.rule } : {}),
          matchedText: match[0].replace(/^[.!?\s]+/, ""),
        });
      }
    } catch {
      // Malformed regex — skip silently in production
    }
  }
  return results;
}
