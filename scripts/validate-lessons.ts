/**
 * Lesson content validator.
 * Run with: npm run validate
 * Exits 1 if any violations found; exits 0 if all lessons pass.
 */

import { initialState } from "@/lib/data";
import { LESSONS_WITH_CONVERSATION, lessonConvId } from "@/lib/data";
import { REQUIRED_TERM_GROUPS, exerciseStrands } from "@/lib/logic";
import type { Strand } from "@/lib/logic";
import type { Lesson, Exercise, LanguageItem, LessonStepType } from "@/lib/types";

export type Violation = {
  rule: string;
  lessonId: string;
  exerciseId: string;
  detail: string;
};

function normalizeText(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, " ");
}

const CONTENT_OPENERS = new Set(["schrijf", "beschrijf", "vertel", "maak", "gebruik"]);

function firstContentWords(text: string, n: number): string[] {
  return normalizeText(text)
    .split(/\s+/)
    .filter((w) => w.length > 0 && !CONTENT_OPENERS.has(w))
    .slice(0, n);
}

const PRODUCTIVE_STEP_TYPES = new Set<LessonStepType>([
  "retrieval", "controlled_practice", "production", "transfer", "conversation",
]);

const CANONICAL_STEP_ORDER: LessonStepType[] = [
  "retrieval", "input", "comprehension_task", "noticing",
  "focus_on_form", "controlled_practice", "production",
  "feedback", "transfer", "reflection",
];
const CANONICAL_STEP_SET = new Set<string>(CANONICAL_STEP_ORDER);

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
  languageItems: LanguageItem[] = [],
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

  const itemMap = new Map(languageItems.map((item) => [item.id, item]));

  for (const lesson of lessons) {
    const exs = lessonExercises.get(lesson.id) ?? [];

    // -----------------------------------------------------------------
    // v1 rules (original)
    // -----------------------------------------------------------------

    // Rule v1-1: comprehension_task prompt != input prompt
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

    // Rule v1-2: transfer prompt != production prompt (exact equality)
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

    // Rule v1-3 & v1-4: comprehension_task exercises — no sentence-number refs, no "Kijk naar"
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

      if ((ex.hint ?? "").toLowerCase().includes("kijk naar")) {
        violations.push({
          rule: "comprehension_task_kijk_naar_in_hint",
          lessonId: lesson.id,
          exerciseId: ex.id,
          detail: `comprehension_task hint contains "Kijk naar": "${ex.hint}"`,
        });
      }
    }

    // -----------------------------------------------------------------
    // v2 rules — Phase 1: pedagogical structure
    // -----------------------------------------------------------------

    // Rule 1.1: Every lesson must have at least one productive step
    if (exs.length > 0 && !exs.some((ex) => PRODUCTIVE_STEP_TYPES.has(ex.stepType) || Boolean(ex.pronunciationRef))) {
      violations.push({
        rule: "missing_productive_step",
        lessonId: lesson.id,
        exerciseId: "",
        detail: "Lesson has no production/transfer/conversation/pronunciation exercise",
      });
    }

    // Rule 1.2: Canonical step ordering
    const canonicalExercises = exs.filter((ex) => CANONICAL_STEP_SET.has(ex.stepType));
    for (let i = 1; i < canonicalExercises.length; i++) {
      const prevIdx = CANONICAL_STEP_ORDER.indexOf(canonicalExercises[i - 1].stepType as LessonStepType);
      const currIdx = CANONICAL_STEP_ORDER.indexOf(canonicalExercises[i].stepType as LessonStepType);
      if (currIdx < prevIdx) {
        violations.push({
          rule: "step_order_violation",
          lessonId: lesson.id,
          exerciseId: canonicalExercises[i].id,
          detail: `"${canonicalExercises[i].stepType}" appears after "${canonicalExercises[i - 1].stepType}" — violates canonical step order`,
        });
        break; // report first violation only to avoid cascades
      }
    }

    // Rule 1.3: Productive ratio >= 60%
    const productiveCount = exs.filter(
      (ex) => PRODUCTIVE_STEP_TYPES.has(ex.stepType) || Boolean(ex.pronunciationRef)
    ).length;
    if (exs.length > 0 && productiveCount / exs.length < 0.6) {
      violations.push({
        rule: "productive_ratio_below_60pct",
        lessonId: lesson.id,
        exerciseId: "",
        detail: `Only ${productiveCount}/${exs.length} exercises are productive (${Math.round((productiveCount / exs.length) * 100)}% < 60%)`,
      });
    }

    // Rule 1.4: Input exercises must have passage/audio/dialogue content
    // NOTE: Expected to fire on ~34 lessons immediately — these need user triage.
    for (const ex of exs.filter((e) => e.stepType === "input")) {
      const hasContent =
        Boolean(ex.passageText?.trim()) ||
        Boolean(ex.audioUrl?.trim()) ||
        Boolean(ex.dialogueLines?.length);
      if (!hasContent) {
        violations.push({
          rule: "input_without_passage_content",
          lessonId: lesson.id,
          exerciseId: ex.id,
          detail: "input exercise has no passageText, audioUrl, or dialogueLines",
        });
      }
    }

    // Rule 1.5: Production/transfer steps require a feedback step
    // Exception: lessons where the only productive step is conversation (has built-in per-turn grader)
    const hasProductionOrTransfer = exs.some((ex) => ex.stepType === "production" || ex.stepType === "transfer");
    const hasFeedbackStep = exs.some((ex) => ex.stepType === "feedback");
    if (hasProductionOrTransfer && !hasFeedbackStep) {
      violations.push({
        rule: "production_without_feedback_step",
        lessonId: lesson.id,
        exerciseId: "",
        detail: "Lesson has production/transfer step(s) but no feedback step",
      });
    }

    // Rule 1.6: Unresolved prerequisite tags
    // TODO: prerequisiteTags in lib/data.ts are free-text strings (e.g. "identity",
    // "present-tense"), not resolvable IDs. There is no tag registry in the current
    // data model to validate against. Add a tag registry to lib/data.ts if this
    // check is needed in the future.

    // -----------------------------------------------------------------
    // v2 rules — Phase 2.4: stricter transfer ≠ production check
    // -----------------------------------------------------------------

    // Rule 2.4: Transfer and production must not share first 5 content words
    if (prodEx && transferEx && normalizeText(prodEx.prompt) !== normalizeText(transferEx.prompt)) {
      const prodWords = firstContentWords(prodEx.prompt, 5);
      const transferWords = firstContentWords(transferEx.prompt, 5);
      if (prodWords.length > 0 && prodWords.join(" ") === transferWords.join(" ")) {
        violations.push({
          rule: "transfer_near_duplicate_of_production",
          lessonId: lesson.id,
          exerciseId: transferEx.id,
          detail: `transfer and production prompts share same first 5 content words: "${prodWords.join(" ")}"`,
        });
      }
    }

    // -----------------------------------------------------------------
    // v2 rules — Phase 3.2: four-strands balance
    // -----------------------------------------------------------------

    const strandCounts: Record<Strand, number> = {
      meaning_input: 0, meaning_output: 0, language_focused: 0, fluency: 0,
    };
    let totalStrandUnits = 0;
    for (const ex of exs) {
      for (const strand of exerciseStrands(ex)) {
        strandCounts[strand] += 1;
        totalStrandUnits += 1;
      }
    }
    // Only check balance when there are enough exercises to realistically span multiple strands
    if (exs.length >= 4 && totalStrandUnits > 0) {
      for (const strand of Object.keys(strandCounts) as Strand[]) {
        const share = strandCounts[strand] / totalStrandUnits;
        if (share > 0 && share < 0.1) {
          violations.push({
            rule: "four_strands_imbalance",
            lessonId: lesson.id,
            exerciseId: "",
            detail: `Strand "${strand}" is ${Math.round(share * 100)}% of strand units (minimum 10%)`,
          });
        } else if (share > 0.5) {
          violations.push({
            rule: "four_strands_imbalance",
            lessonId: lesson.id,
            exerciseId: "",
            detail: `Strand "${strand}" is ${Math.round(share * 100)}% of strand units (maximum 50%)`,
          });
        }
      }
    }

    // -----------------------------------------------------------------
    // v2 rules — Phase 3.3 & 3.4: B1 vocabulary checks
    // -----------------------------------------------------------------

    if (lesson.cefrBand === "B1 Bridge" && languageItems.length > 0) {
      // Rule 3.3: B1 vocabulary must be paired with A1/A2 anchor in the same exercise
      for (const ex of exs) {
        const b1ItemIds = ex.targetItemIds.filter((id) => itemMap.get(id)?.cefr === "B1");
        if (b1ItemIds.length > 0) {
          const anchorIds = ex.targetItemIds.filter((id) => {
            const cefr = itemMap.get(id)?.cefr;
            return cefr === "A1" || cefr === "A2";
          });
          if (anchorIds.length === 0) {
            violations.push({
              rule: "b1_isolated_vocabulary",
              lessonId: lesson.id,
              exerciseId: ex.id,
              detail: `B1 vocabulary introduced without A1/A2 anchor. B1 items: ${b1ItemIds.join(", ")}`,
            });
          }
        }
      }

      // Rule 3.4: B1 lessons must not introduce more than 5 new B1 items
      const allTargetItemIds = new Set(exs.flatMap((ex) => ex.targetItemIds));
      const b1NewItems = [...allTargetItemIds].filter((id) => {
        const item = itemMap.get(id);
        return item?.cefr === "B1" && item?.introducedAt === lesson.id;
      });
      if (b1NewItems.length > 5) {
        violations.push({
          rule: "b1_too_many_new_items",
          lessonId: lesson.id,
          exerciseId: "",
          detail: `Lesson introduces ${b1NewItems.length} new B1 items (max 5): ${b1NewItems.slice(0, 5).join(", ")}…`,
        });
      }
    }
  }

  // -----------------------------------------------------------------
  // v1 rule 5: Every lessonsWithConversation entry resolves to a real exercise
  // -----------------------------------------------------------------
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

  // -----------------------------------------------------------------
  // v1 rule 6: Multi-word retrieval variant exercises must be in REQUIRED_TERM_GROUPS
  // -----------------------------------------------------------------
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
  const { exercises, lessons, languageItems } = initialState;
  const violations = checkViolations(
    lessons,
    exercises,
    REQUIRED_TERM_GROUPS,
    LESSONS_WITH_CONVERSATION,
    lessonConvId,
    languageItems,
  );

  if (violations.length === 0) {
    console.log(`✓ All ${lessons.length} lessons valid`);
    process.exit(0);
  } else {
    console.error(`\n${violations.length} lesson content violation(s) found:\n`);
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

    // Group violations by rule for summary
    const byRule = new Map<string, number>();
    for (const v of violations) {
      byRule.set(v.rule, (byRule.get(v.rule) ?? 0) + 1);
    }
    console.error("\nViolations by rule:");
    for (const [rule, count] of [...byRule.entries()].sort((a, b) => b[1] - a[1])) {
      console.error(`  ${count.toString().padStart(3)}  ${rule}`);
    }
    process.exit(1);
  }
}

// Guard: only run as a script, not when imported by tests
import { fileURLToPath } from "url";
const __filename = fileURLToPath(import.meta.url);
const isMain = process.argv[1] === __filename || process.argv[1]?.endsWith("validate-lessons.ts");
if (isMain) {
  main();
}
