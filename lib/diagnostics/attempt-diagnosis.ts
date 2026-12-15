import type { GrammarPattern, Lesson, Misconception } from "@/lib/types";
import type { DetectedIssue, SkillHistory } from "./types";
import { runDeterministicChecks } from "./deterministic";
import { prioritiseIssues } from "./prioritise";

/** Free-writing steps, where the learner chooses their own words. */
export const DIAGNOSED_STEP_TYPES: readonly string[] = ["production", "transfer"];

export interface PriorAttempt {
  userId: string;
  errorTags?: string[];
  sessionId?: string;
  exerciseId?: string;
}

export interface AttemptDiagnosis {
  /** Misconception ids detected in this answer, stored on the attempt. */
  errorTags: string[];
  /** The mistakes to show the learner, highest priority first. */
  focus: DetectedIssue[];
}

/**
 * Checks a free-writing answer against the mistake library and ranks what
 * it finds, giving weight to mistakes this learner has made before.
 */
export function diagnoseAttempt(input: {
  text: string;
  stepType: string;
  userId: string;
  cefrBand: string;
  misconceptions: Misconception[];
  priorAttempts: PriorAttempt[];
  scenarioRequiredSkills: string[];
  /** The current step, so its retries aren't counted as repeats. */
  sessionId?: string;
  exerciseId?: string;
  /** The step asks for formal register (u), so je/jij counts as a mistake. */
  formal?: boolean;
  /** Skill id → learner-facing name, shown as the mistake's title. */
  skillLabels?: Record<string, string>;
  maxFocus?: number;
}): AttemptDiagnosis {
  if (!DIAGNOSED_STEP_TYPES.includes(input.stepType) || !input.text.trim()) {
    return { errorTags: [], focus: [] };
  }
  const library = input.misconceptions.filter((m) => !m.context || (m.context === "formal" && input.formal));
  const issues = runDeterministicChecks(input.text, library);
  if (issues.length === 0) return { errorTags: [], focus: [] };

  // One count per step attempted (retries of a step count once), and none for
  // earlier tries at the step being answered now.
  const stepKey = (a: { sessionId?: string; exerciseId?: string }) => `${a.sessionId ?? ""}|${a.exerciseId ?? ""}`;
  const current = input.sessionId && input.exerciseId ? stepKey(input) : null;
  const stepsWith = new Map<string, Set<string>>();
  input.priorAttempts.forEach((a, i) => {
    if (a.userId !== input.userId) return;
    const key = a.sessionId && a.exerciseId ? stepKey(a) : `#${i}`;
    if (key === current) return;
    for (const tag of a.errorTags ?? []) stepsWith.set(tag, (stepsWith.get(tag) ?? new Set()).add(key));
  });
  const seen = new Map([...stepsWith].map(([tag, steps]) => [tag, steps.size]));
  const bySkill = new Map<string, number>();
  for (const m of input.misconceptions) {
    const n = seen.get(m.id);
    if (n) bySkill.set(m.targetSkillId, (bySkill.get(m.targetSkillId) ?? 0) + n);
  }
  const learnerHistory: SkillHistory[] = [...bySkill].map(([skillId, errorCount]) => ({ skillId, errorCount }));

  const withHistory = issues.map((i) => ({
    ...i,
    timesSeenBefore: seen.get(i.misconceptionId ?? "") ?? 0,
    // The entry's own rule name is written for learners; the skill name is the fallback.
    ...(!i.label && input.skillLabels?.[i.skillId] ? { label: input.skillLabels[i.skillId] } : {}),
  }));
  const focus = prioritiseIssues(withHistory, {
    scenarioRequiredSkills: input.scenarioRequiredSkills,
    learnerHistory,
    learnerCefrBand: input.cefrBand,
    maxFocus: input.maxFocus ?? 2,
  });
  return { errorTags: issues.map((i) => i.misconceptionId!).filter(Boolean), focus };
}

/** The library skills a lesson targets, through its grammar patterns. */
export function lessonSkillIds(lesson: Pick<Lesson, "grammarPatternIds">, patterns: GrammarPattern[]): string[] {
  return [...new Set(lesson.grammarPatternIds.flatMap((id) => patterns.find((p) => p.id === id)?.skillIds ?? []))];
}
