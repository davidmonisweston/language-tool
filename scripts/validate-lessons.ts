/**
 * Lesson content validator.
 * Run with: npm run validate
 * Exits 1 if any violations found; exits 0 if all lessons pass.
 */

import { initialState } from "@/lib/data";
import { LESSONS_WITH_CONVERSATION, lessonConvId } from "@/lib/data";
import { REQUIRED_TERM_GROUPS } from "@/lib/logic";
import type { Lesson, Exercise } from "@/lib/types";

export type Violation = {
  rule: string;
  lessonId: string;
  exerciseId: string;
  detail: string;
};

function normalizeText(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Pure function: checks a set of lessons and exercises against the content
 * quality rules and returns any violations found.
 *
 * No side effects — no process.exit, no console output, no I/O.
 */
export function checkViolations(
  lessons: Lesson[],
  exercises: Exercise[],
  requiredTermGroups: typeof REQUIRED_TERM_GROUPS,
  lessonsWithConversation: string[],
  convIdFn: (id: string) => string,
): Violation[] {
  const violations: Violation[] = [];

  // Build exercise map for fast lookup
  const exerciseMap = new Map(exercises.map((e) => [e.id, e]));

  // Build per-lesson exercise lists
  const lessonExercises = new Map<string, Exercise[]>();
  for (const lesson of lessons) {
    const exs = lesson.exerciseIds
      .map((id) => exerciseMap.get(id))
      .filter((e): e is Exercise => e !== undefined);
    lessonExercises.set(lesson.id, exs);
  }

  for (const lesson of lessons) {
    const exs = lessonExercises.get(lesson.id) ?? [];

    // Rule 1: comprehension_task prompt != input prompt
    const inputEx = exs.find((e) => e.stepType === "input");
    const compEx = exs.find((e) => e.stepType === "comprehension_task");
    if (inputEx && compEx) {
      if (normalizeText(inputEx.prompt) === normalizeText(compEx.prompt)) {
        violations.push({
          rule: "comprehension_task_prompt_equals_input_prompt",
          lessonId: lesson.id,
          exerciseId: compEx.id,
          detail: `comprehension_task prompt matches input prompt: "${compEx.prompt}"`,
        });
      }
    }

    // Rule 2: transfer prompt != production prompt
    const prodEx = exs.find((e) => e.stepType === "production");
    const transferEx = exs.find((e) => e.stepType === "transfer");
    if (prodEx && transferEx) {
      if (normalizeText(prodEx.prompt) === normalizeText(transferEx.prompt)) {
        violations.push({
          rule: "transfer_prompt_equals_production_prompt",
          lessonId: lesson.id,
          exerciseId: transferEx.id,
          detail: `transfer prompt matches production prompt: "${transferEx.prompt}"`,
        });
      }
    }

    // Rule 3 & 4: comprehension_task exercises — no sentence-number references, no "Kijk naar"
    for (const ex of exs.filter((e) => e.stepType === "comprehension_task")) {
      const sentenceRef = /in de (eerste|tweede|derde|vierde|vijfde|laatste) zin/i;
      if (sentenceRef.test(ex.prompt) || sentenceRef.test(ex.hint ?? "")) {
        violations.push({
          rule: "comprehension_task_sentence_number_reference",
          lessonId: lesson.id,
          exerciseId: ex.id,
          detail: `Contains forbidden sentence-number reference. Prompt: "${ex.prompt}" Hint: "${ex.hint ?? ""}"`,
        });
      }

      // Rule 4: No "Kijk naar" in comprehension_task hint
      if ((ex.hint ?? "").toLowerCase().includes("kijk naar")) {
        violations.push({
          rule: "comprehension_task_kijk_naar_in_hint",
          lessonId: lesson.id,
          exerciseId: ex.id,
          detail: `comprehension_task hint contains "Kijk naar": "${ex.hint}"`,
        });
      }
    }
  }

  // Rule 5: Every lessonsWithConversation entry resolves to a real conversation exercise
  const exerciseIds = new Set(exercises.map((e) => e.id));
  for (const lessonId of lessonsWithConversation) {
    const convId = convIdFn(lessonId);
    if (!exerciseIds.has(convId)) {
      violations.push({
        rule: "missing_conversation_exercise",
        lessonId,
        exerciseId: convId,
        detail: `Lesson is in LESSONS_WITH_CONVERSATION but conversation exercise "${convId}" does not exist in initialState.exercises`,
      });
    }
  }

  // Rule 6: Multi-word retrieval variant exercises must be in REQUIRED_TERM_GROUPS
  for (const exercise of exercises) {
    if (exercise.stepType !== "retrieval" || exercise.scoringMode !== "variant") continue;
    const hasMultiWordExpected = exercise.expectedOutputs.some((output) => {
      const tokens = output.split(/\s+/).filter((t) => t.length >= 3);
      return tokens.length >= 2;
    });
    if (!hasMultiWordExpected) continue;
    if (!requiredTermGroups[exercise.id]) {
      violations.push({
        rule: "multi_word_retrieval_not_in_REQUIRED_TERM_GROUPS",
        lessonId: exercise.lessonId,
        exerciseId: exercise.id,
        detail: `Retrieval exercise with scoringMode "variant" has multi-word expectedOutput but no REQUIRED_TERM_GROUPS entry. Expected outputs: ${JSON.stringify(exercise.expectedOutputs)}`,
      });
    }
  }

  return violations;
}

// ---------------------------------------------------------------------------
// main — script entry point (only runs when executed directly, not on import)
// ---------------------------------------------------------------------------

function main() {
  const { exercises, lessons } = initialState;
  const violations = checkViolations(
    lessons,
    exercises,
    REQUIRED_TERM_GROUPS,
    LESSONS_WITH_CONVERSATION,
    lessonConvId,
  );

  if (violations.length === 0) {
    console.log(`✓ All ${lessons.length} lessons valid`);
    process.exit(0);
  } else {
    console.error(`\n${violations.length} lesson content violation(s) found:\n`);
    // Print as table
    const colWidths = {
      rule: Math.max(4, ...violations.map((v) => v.rule.length)),
      lessonId: Math.max(8, ...violations.map((v) => v.lessonId.length)),
      exerciseId: Math.max(10, ...violations.map((v) => v.exerciseId.length)),
      detail: 60,
    };
    const pad = (s: string, n: number) => s.slice(0, n).padEnd(n);
    const header = `${pad("rule", colWidths.rule)} | ${pad("lessonId", colWidths.lessonId)} | ${pad("exerciseId", colWidths.exerciseId)} | detail`;
    const separator = "-".repeat(header.length);
    console.error(header);
    console.error(separator);
    for (const v of violations) {
      console.error(
        `${pad(v.rule, colWidths.rule)} | ${pad(v.lessonId, colWidths.lessonId)} | ${pad(v.exerciseId, colWidths.exerciseId)} | ${v.detail.slice(0, colWidths.detail)}`
      );
    }
    console.error(separator);
    process.exit(1);
  }
}

// Guard: only run as a script, not when imported by tests
// tsx sets import.meta.url matching process.argv[1] when run directly
import { fileURLToPath } from "url";
const __filename = fileURLToPath(import.meta.url);
const isMain = process.argv[1] === __filename || process.argv[1]?.endsWith("validate-lessons.ts");
if (isMain) {
  main();
}
