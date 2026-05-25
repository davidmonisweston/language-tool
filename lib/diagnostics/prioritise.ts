import type { DetectedIssue, PrioritisationContext } from "./types";

const CEFR_ORDER = ["Intro", "A1 Review", "A2 Consolidation", "B1 Bridge"];

function cefrIndex(band: string): number {
  const i = CEFR_ORDER.indexOf(band);
  return i === -1 ? 0 : i;
}

function communicativeImpactWeight(issue: DetectedIssue): number {
  return issue.communicativeImpact === "high" ? 1.0
    : issue.communicativeImpact === "medium" ? 0.6
    : 0.3;
}

function scenarioRelevanceWeight(issue: DetectedIssue, ctx: PrioritisationContext): number {
  return ctx.scenarioRequiredSkills.includes(issue.skillId) ? 1.0 : 0.2;
}

function recurrenceWeight(issue: DetectedIssue, ctx: PrioritisationContext): number {
  const history = ctx.learnerHistory.find((h) => h.skillId === issue.skillId);
  if (!history) return 0.1;
  // More errors → higher recurrence weight, capped at 1.0
  return Math.min(history.errorCount / 5, 1.0);
}

function teachabilityWeight(issue: DetectedIssue, ctx: PrioritisationContext): number {
  // If the skill's error is above the learner's current band by more than one step, deprioritise
  // (We don't have per-skill cefrBand in DetectedIssue, so use confidence as a proxy)
  void cefrIndex(ctx.learnerCefrBand); // suppress unused warning
  return issue.confidence;
}

function priorityScore(issue: DetectedIssue, ctx: PrioritisationContext): number {
  return (
    0.30 * communicativeImpactWeight(issue) +
    0.25 * scenarioRelevanceWeight(issue, ctx) +
    0.15 * recurrenceWeight(issue, ctx) +
    0.10 * issue.confidence +   // prerequisiteWeight proxy
    0.10 * issue.confidence +   // srsDueWeight proxy (no SRS state in pure fn)
    0.10 * teachabilityWeight(issue, ctx)
  );
}

/**
 * Selects at most ctx.maxFocus issues from the detected list,
 * using the weighted priority formula from the build plan.
 * Pure function — no I/O.
 */
export function prioritiseIssues(
  issues: DetectedIssue[],
  ctx: PrioritisationContext
): DetectedIssue[] {
  // Score each
  const scored = issues.map((issue) => ({ issue, score: priorityScore(issue, ctx) }));
  // Sort descending
  scored.sort((a, b) => b.score - a.score);
  // Deduplicate by skillId — keep highest score per skill
  const seen = new Set<string>();
  const deduped = scored.filter(({ issue }) => {
    if (seen.has(issue.skillId)) return false;
    seen.add(issue.skillId);
    return true;
  });
  return deduped.slice(0, ctx.maxFocus).map((s) => s.issue);
}
