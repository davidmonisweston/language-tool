export type IssueSeverity = "high" | "medium" | "low";
export type CommunicativeImpact = "high" | "medium" | "low";
export type IssueSource = "deterministic" | "llm";

export interface DetectedIssue {
  /** Short camelCase tag identifying the error class. */
  errorTag: string;
  /** The skill this error relates to. */
  skillId: string;
  /** 0–1 confidence. Deterministic matches use 0.85; LLM may vary. */
  confidence: number;
  severity: IssueSeverity;
  communicativeImpact: CommunicativeImpact;
  /** A one-sentence correction hint (optional). */
  suggestedCorrection?: string;
  source: IssueSource;
  /** ID of the matched Misconception (deterministic only). */
  misconceptionId?: string;
  /** CEFR band at which the misconception is taught (deterministic only). */
  cefrBand?: string;
  /** Learner-facing name of the skill the mistake belongs to. */
  label?: string;
  /** How many earlier attempts by this learner showed the same mistake. */
  timesSeenBefore?: number;
  /** The learner's words that matched (deterministic only). */
  matchedText?: string;
}

export interface LLMDiagnosticOutput {
  issues: Array<Omit<DetectedIssue, "source" | "misconceptionId">>;
  naturalModel: string;
}

export interface SkillHistory {
  skillId: string;
  errorCount: number;
  lastSeenAt?: string; // ISO date string
}

export interface PrioritisationContext {
  /** Skill IDs required by the active scenario (for relevance weighting). */
  scenarioRequiredSkills: string[];
  learnerHistory: SkillHistory[];
  /** Current CEFR band of the learner, e.g. "A2 Consolidation". */
  learnerCefrBand: string;
  /** Max issues to surface to the learner (default 2). */
  maxFocus: number;
}

export interface DiagnosticInput {
  /** The learner's raw Dutch text. */
  text: string;
  /** Expected text (if from a controlled exercise). */
  expectedText?: string;
  scenarioId?: string;
  cefrBand: string;
  learnerHistory: SkillHistory[];
}

export interface DiagnosticOutput {
  /** All detected issues, sorted by priority score descending. */
  issues: DetectedIssue[];
  /** At most maxFocus issues, selected for the learner. */
  selectedFocus: DetectedIssue[];
  /** The LLM's natural model answer (if LLM was called). */
  naturalModel?: string;
}
