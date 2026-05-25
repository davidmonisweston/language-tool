export type { DetectedIssue, DiagnosticInput, DiagnosticOutput, LLMDiagnosticOutput, PrioritisationContext, SkillHistory } from "./types";
export { runDeterministicChecks } from "./deterministic";
export { prioritiseIssues } from "./prioritise";

import type { Misconception } from "@/lib/types";
import type { DiagnosticInput, DiagnosticOutput, PrioritisationContext } from "./types";
import { runDeterministicChecks } from "./deterministic";
import { prioritiseIssues } from "./prioritise";

/**
 * Deterministic-only diagnostic pipeline. Pure function, no LLM call.
 * Use this for unit tests and offline checking.
 */
export function runDeterministicDiagnostics(
  input: DiagnosticInput,
  misconceptions: Misconception[],
  ctx: PrioritisationContext
): DiagnosticOutput {
  const issues = runDeterministicChecks(input.text, misconceptions);
  const selectedFocus = prioritiseIssues(issues, ctx);
  return { issues, selectedFocus };
}
