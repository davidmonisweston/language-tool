/**
 * Lesson content validator.
 * Run with: npm run validate
 * Exits 1 if any violations found; exits 0 if all lessons pass.
 */

import { initialState } from "@/lib/data";
import { LESSONS_WITH_CONVERSATION, lessonConvId } from "@/lib/data";
import { REQUIRED_TERM_GROUPS, exerciseStrands } from "@/lib/logic";
import { extractClozeTemplate } from "@/lib/markdown";
import type { Strand } from "@/lib/logic";
import { CANONICAL_LESSON_STEP_ORDER, SCENARIO_ATTEMPT_STEP_ORDER, matchesTerm } from "@/lib/types";
import type { Lesson, Exercise, LanguageItem, LessonStepType, LessonGenre, GrammarPattern, Misconception, Skill, ScenarioChunk, Scenario } from "@/lib/types";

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

/** Lowercased word tokens with punctuation and authoring markup stripped. */
function answerTokens(text: string): string[] {
  return normalizeText(text)
    .replace(/[.,!?;:'"()→*_]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * If `longer` is `shorter` with exactly one extra token inserted, return that
 * token and its index in `longer`; otherwise null. Callers pass arrays whose
 * lengths differ by exactly one. ["a","c"] vs ["a","b","c"] → {word:"b",index:1}.
 */
function singleInsertion(shorter: string[], longer: string[]): { word: string; index: number } | null {
  let i = 0;
  let found: { word: string; index: number } | null = null;
  for (let j = 0; j < longer.length; j++) {
    if (i < shorter.length && longer[j] === shorter[i]) {
      i++;
    } else if (found) {
      return null; // more than one mismatch → not a single insertion
    } else {
      found = { word: longer[j], index: j };
    }
  }
  return found;
}

// Deterministic form-practice steps: the learner reproduces one targeted form,
// so the answer is fixed (modulo spelling). Open comprehension/production steps
// legitimately accept many answers and are out of scope for the transform rule.
const TRANSFORM_STEP_TYPES = new Set<LessonStepType>(["focus_on_form", "controlled_practice"]);


// Step types that require the learner to produce Dutch (write/speak L2 output).
// comprehension_task: learner writes Dutch answers to comprehension questions.
// focus_on_form: learner writes the targeted form / a sentence using it.
// Both are output-producing in this codebase even though the broader SLA literature
// sometimes treats them as awareness/receptive. See exerciseStrands() for the
// orthogonal strand classification.
const PRODUCTIVE_STEP_TYPES = new Set<LessonStepType>([
  "retrieval", "comprehension_task", "focus_on_form",
  "controlled_practice", "production", "transfer", "conversation",
]);

const CANONICAL_STEP_ORDER = CANONICAL_LESSON_STEP_ORDER;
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
  grammarPatterns: GrammarPattern[] = [],
  skills: Skill[] = [],
  misconceptions: Misconception[] = [],
  scenarioChunks: ScenarioChunk[] = [],
): Violation[] {
  const violations: Violation[] = [];

  // -----------------------------------------------------------------
  // A5.3 rules — content identity and versioning
  // -----------------------------------------------------------------

  // Rule a5-1: every lesson must have contentVersion ≥ 1
  for (const lesson of lessons) {
    if (!lesson.contentVersion || lesson.contentVersion < 1) {
      violations.push({
        rule: "lesson_missing_content_version",
        lessonId: lesson.id,
        exerciseId: "",
        detail: `Lesson is missing contentVersion (must be ≥ 1)`,
      });
    }
    if (!lesson.languageId) {
      violations.push({
        rule: "lesson_missing_language_id",
        lessonId: lesson.id,
        exerciseId: "",
        detail: `Lesson is missing languageId`,
      });
    }
  }

  // Rule a5-2: every exercise must have contentVersion ≥ 1 and languageId
  for (const ex of exercises) {
    if (!ex.contentVersion || ex.contentVersion < 1) {
      violations.push({
        rule: "exercise_missing_content_version",
        lessonId: ex.lessonId,
        exerciseId: ex.id,
        detail: `Exercise is missing contentVersion (must be ≥ 1)`,
      });
    }
    if (!ex.languageId) {
      violations.push({
        rule: "exercise_missing_language_id",
        lessonId: ex.lessonId,
        exerciseId: ex.id,
        detail: `Exercise is missing languageId`,
      });
    }
  }

  // Rule v1-6: a form-practice transform must not offer an OPTIONAL slot filled
  // by MORE THAN ONE arbitrary, uncued content word. This is the signature of the
  // "wennen aan" bug: expectedOutputs were {"Ik wen er aan", "Ik wen er langzaam
  // aan", "Ik wen er snel aan"} — the slot between "er" and "aan" is optional
  // (one form omits it) and filled by two different adverbs (langzaam/snel) that
  // the prompt never asks for. So the model answer shown to the learner demands a
  // word they can't infer, and the faithful rewrite ("Ik wen eraan") is graded
  // wrong. A transform has one answer.
  //
  // Genre-agnostic on purpose: scenario_attempt lessons (where this bug lived)
  // skip the per-lesson standard rules, so this runs over every exercise. It is
  // zero-false-positive by construction — it fires only when BOTH (a) a shorter
  // accepted form omits the word and (b) ≥2 distinct uncued content-word fillers
  // share the same neighbouring slot. Legitimate multiple-answer exercises (e.g.
  // a cloze accepting "thuis"/"kantoor") have neither, so are never flagged.
  // Limit: it cannot catch a lone optional word with no sibling to compare to —
  // that semantic "is this cued by the prompt?" check is the LLM sense-check's job.
  for (const ex of exercises) {
    if (!TRANSFORM_STEP_TYPES.has(ex.stepType)) continue;
    const promptCues = new Set(answerTokens(ex.prompt));
    const outs = ex.expectedOutputs.map(answerTokens);
    const fillersByContext = new Map<string, Set<string>>();
    for (const shorter of outs) {
      for (const longer of outs) {
        if (shorter.length + 1 !== longer.length) continue;
        const ins = singleInsertion(shorter, longer);
        if (!ins || ins.word.length < 4 || promptCues.has(ins.word)) continue;
        const ctx = `${longer[ins.index - 1] ?? "^"}|${longer[ins.index + 1] ?? "$"}`;
        const fillers = fillersByContext.get(ctx) ?? new Set<string>();
        fillers.add(ins.word);
        fillersByContext.set(ctx, fillers);
      }
    }
    const ambiguous = [...fillersByContext.values()].find((words) => words.size >= 2);
    if (ambiguous) {
      violations.push({
        rule: "transform_optional_slot_variable_filler",
        lessonId: ex.lessonId,
        exerciseId: ex.id,
        detail: `expectedOutputs offer an optional slot filled by multiple uncued words [${[...ambiguous].join(", ")}] — one accepted form omits it and the prompt asks for none of them. A transform has one answer: pick the faithful rewrite and drop the arbitrary lexical choices. Prompt: "${ex.prompt}"`,
      });
    }
  }

  // Rule v1-7: an exact-scored fill-the-blank ("cloze") must be PASSABLE. The
  // player reconstructs the learner's answer as the whole sentence (the fixed
  // template parts + what they typed in the blanks) and exact-mode grading
  // compares that full string to expectedOutputs (variant/allowedVariants are
  // ignored in exact mode — see evaluateExerciseDeterministically). So if the
  // author wrote expectedOutputs as just the blank-fill word, the reconstructed
  // sentence can NEVER equal it and the exercise is unpassable. Real case:
  // "Complete the sentence: Het _____ me heel goed hier." with
  // expectedOutputs ["bevalt"] — the graded input is "Het bevalt me heel goed
  // hier.", which never equals "bevalt".
  //
  // We mirror the player's own cloze detection (extractClozeTemplate +
  // read_write interaction) and require the model answer to contain the fixed
  // template parts in order — i.e. be the full sentence. Fix: write the full
  // sentence in expectedOutputs, or use scoringMode "variant".
  const clozeNorm = (text: string) => answerTokens(text).join(" ");
  for (const ex of exercises) {
    if (ex.scoringMode !== "exact") continue;
    if ((ex.interactionMode ?? "read_write") !== "read_write") continue;
    const template = extractClozeTemplate(ex.prompt);
    if (template.length < 2) continue; // not a cloze
    const fixedParts = template.map(clozeNorm).filter((p) => p.length > 0);
    if (fixedParts.length === 0) continue; // bare blank, nothing fixed to match
    const model = clozeNorm(ex.expectedOutputs[0] ?? "");
    let cursor = 0;
    let reachable = true;
    for (const part of fixedParts) {
      const idx = model.indexOf(part, cursor);
      if (idx === -1) { reachable = false; break; }
      cursor = idx + part.length;
    }
    if (!reachable) {
      violations.push({
        rule: "exact_cloze_answer_unreachable",
        lessonId: ex.lessonId,
        exerciseId: ex.id,
        detail: `Exact-scored cloze: expectedOutputs[0] "${ex.expectedOutputs[0] ?? ""}" is the blank-fill, not the full sentence. The player grades the reconstructed sentence "${template.join("___")}" against it, so exact match is impossible and the exercise cannot be passed. Write the full sentence in expectedOutputs (e.g. "${template.join(ex.expectedOutputs[0] ?? "___").trim()}") or use scoringMode "variant". Prompt: "${ex.prompt}"`,
      });
    }
  }

  // Rule a5-3: duplicate lesson IDs
  const seenLessonIds = new Map<string, number>();
  for (const lesson of lessons) {
    seenLessonIds.set(lesson.id, (seenLessonIds.get(lesson.id) ?? 0) + 1);
  }
  for (const [id, count] of seenLessonIds) {
    if (count > 1) {
      violations.push({
        rule: "duplicate_lesson_id",
        lessonId: id,
        exerciseId: "",
        detail: `Lesson ID "${id}" appears ${count} times`,
      });
    }
  }

  // Rule a5-4: duplicate exercise IDs
  const seenExerciseIds = new Map<string, number>();
  for (const ex of exercises) {
    seenExerciseIds.set(ex.id, (seenExerciseIds.get(ex.id) ?? 0) + 1);
  }
  for (const [id, count] of seenExerciseIds) {
    if (count > 1) {
      violations.push({
        rule: "duplicate_exercise_id",
        lessonId: "",
        exerciseId: id,
        detail: `Exercise ID "${id}" appears ${count} times`,
      });
    }
  }

  // -----------------------------------------------------------------

  // -----------------------------------------------------------------
  // Rule skill-1: exercises that declare a skillId must reference a known skill
  // -----------------------------------------------------------------
  if (skills.length > 0) {
    const skillIdSet = new Set(skills.map((s) => s.id));
    for (const ex of exercises) {
      const allDeclared = [
        ...(ex.skillId ? [ex.skillId] : []),
        ...(ex.secondarySkillIds ?? []),
      ];
      for (const sid of allDeclared) {
        if (!skillIdSet.has(sid)) {
          violations.push({
            rule: "unknown_skill_id",
            lessonId: ex.lessonId,
            exerciseId: ex.id,
            detail: `Skill "${sid}" is not in the skills registry`,
          });
        }
      }
    }

    // Rule misconception-1: every misconception targetSkillId must reference a known skill
    for (const m of misconceptions) {
      if (!skillIdSet.has(m.targetSkillId)) {
        violations.push({
          rule: "unknown_misconception_skill_id",
          lessonId: "",
          exerciseId: "",
          detail: `Misconception "${m.id}" references unknown skill "${m.targetSkillId}"`,
        });
      }
    }
  }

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
    const genre: LessonGenre = lesson.lessonGenre ?? "standard";

    // -----------------------------------------------------------------
    // classroom_language genre rules — checked first, then skip most
    // standard rules that do not apply to this genre.
    // -----------------------------------------------------------------

    if (genre === "classroom_language") {
      // Must have at least one instruct step
      if (!exs.some((e) => e.stepType === "instruct")) {
        violations.push({
          rule: "classroom_language_missing_instruct_step",
          lessonId: lesson.id,
          exerciseId: "",
          detail: "classroom_language lesson must have at least one instruct exercise",
        });
      }
      // Every instruct exercise must have instructCards with at least one card
      for (const ex of exs.filter((e) => e.stepType === "instruct")) {
        if (!ex.instructCards || ex.instructCards.length === 0) {
          violations.push({
            rule: "instruct_exercise_missing_cards",
            lessonId: lesson.id,
            exerciseId: ex.id,
            detail: "instruct exercise must have at least one InstructCard in instructCards",
          });
        }
      }
      // Skip all standard-genre rules for this lesson
      continue;
    }

    // -----------------------------------------------------------------
    // scenario_attempt genre rules — checked as a separate block, then skip
    // all standard rules that do not apply to this genre.
    // -----------------------------------------------------------------

    if (genre === "scenario_attempt") {
      const stepTypes = new Set(exs.map((e) => e.stepType));

      // Must have the core structural steps
      const requiredSteps: LessonStepType[] = [
        "instruct", "production", "feedback", "focus_on_form",
        "controlled_practice", "transfer", "reflection",
      ];
      for (const required of requiredSteps) {
        if (!stepTypes.has(required)) {
          violations.push({
            rule: "scenario_attempt_missing_required_step",
            lessonId: lesson.id,
            exerciseId: "",
            detail: `scenario_attempt lesson must have a "${required}" step`,
          });
        }
      }

      // Must NOT have input or comprehension_task (reveals content before attempt)
      for (const forbidden of ["input", "comprehension_task"] as LessonStepType[]) {
        if (stepTypes.has(forbidden)) {
          violations.push({
            rule: "scenario_attempt_forbidden_step",
            lessonId: lesson.id,
            exerciseId: "",
            detail: `scenario_attempt lesson must not have a "${forbidden}" step — this would reveal content before the learner's first attempt`,
          });
        }
      }

      // Instruct exercises must have instructCards with at least one card
      for (const ex of exs.filter((e) => e.stepType === "instruct")) {
        if (!ex.instructCards || ex.instructCards.length === 0) {
          violations.push({
            rule: "instruct_exercise_missing_cards",
            lessonId: lesson.id,
            exerciseId: ex.id,
            detail: "instruct exercise must have at least one InstructCard in instructCards",
          });
        }
      }

      // Production must come before feedback in step sequence
      const prodIdx = exs.findIndex((e) => e.stepType === "production");
      const fbIdx = exs.findIndex((e) => e.stepType === "feedback");
      if (prodIdx !== -1 && fbIdx !== -1 && prodIdx > fbIdx) {
        violations.push({
          rule: "scenario_attempt_feedback_before_production",
          lessonId: lesson.id,
          exerciseId: exs[fbIdx].id,
          detail: "feedback step appears before the first production step — learner must attempt first",
        });
      }

      // Steps must follow SCENARIO_ATTEMPT_STEP_ORDER (allow repeated production).
      // Use a forward pointer so each exercise finds the earliest matching slot
      // at or after the current position — handles production appearing twice.
      const orderedExs = exs.filter((e) =>
        (SCENARIO_ATTEMPT_STEP_ORDER as string[]).includes(e.stepType)
      );
      let orderPtr = 0;
      for (const ex of orderedExs) {
        const found = SCENARIO_ATTEMPT_STEP_ORDER.indexOf(ex.stepType as LessonStepType, orderPtr);
        if (found === -1) {
          violations.push({
            rule: "scenario_attempt_step_order_violation",
            lessonId: lesson.id,
            exerciseId: ex.id,
            detail: `"${ex.stepType}" appears out of order — violates scenario_attempt step order`,
          });
          break;
        }
        orderPtr = found;
      }

      // Skip all standard-genre rules for this lesson
      continue;
    }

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

    // Rule v1-1b: comprehension_task requires a visible text passage in the lesson's input exercise.
    // A comprehension_task asks the learner to recall or re-read text from the passage.
    // listen_type inputs (transcript only, no passageText) show no readable text — the learner
    // hears audio but sees no script, so comprehension questions about content (e.g. speaker names,
    // written details) are unanswerable. passageText is required; dialogueLines alone is not enough
    // because they may be audio-only (interactionMode "listen_type" when passageText is absent).
    if (compEx) {
      const hasReadablePassage = Boolean(inputEx && inputEx.passageText?.trim());
      if (!hasReadablePassage) {
        violations.push({
          rule: "comprehension_task_without_readable_passage",
          lessonId: lesson.id,
          exerciseId: compEx.id,
          detail: `comprehension_task "${compEx.prompt}" requires a readable passage — the input exercise must have passageText (audio-only listen_type exercises do not show visible text)`,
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

    // Rule v1-2c: every transfer exercise must declare requiredTerms with at least one entry
    if (transferEx && (!transferEx.requiredTerms || transferEx.requiredTerms.length === 0)) {
      violations.push({
        rule: "transfer_missing_required_terms",
        lessonId: lesson.id,
        exerciseId: transferEx.id,
        detail: `transfer exercise has no requiredTerms — add 2–4 key words or phrases the learner must use`,
      });
    }

    // NOTE: issue #12 (Theme 1) recommended a rule flagging transfer.expectedOutputs
    // identical to production.expectedOutputs. We deliberately did NOT add it: in every
    // current case the expectedOutputs are the TARGET FORM (a verb / set of modals /
    // connectors), not a model answer, and a transfer legitimately drills the same target
    // in a new context ("same skill, new context" is what transfer IS). A structural
    // "must differ" check false-positives on that valid design. "Weak transfer" is a
    // fuzzy quality judgment — left to the advisory Haiku sense-check sweep, not a gate.

    // NOTE: issue #12 (Bucket C) listed four concrete content defects. Two were real
    // and fixed in content/nl/data.ts (b1-environment focus_on_form: the non-standard
    // analytic comparative "meer duurzaam dan" → synthetic "duurzamer dan"; bridge-opinion
    // controlled_practice: fragment outputs like "volgens mij" that, in variant scoring,
    // exact-match to a full score on a "frame the whole claim" task → trimmed to the
    // complete sentence). Neither generalises to a clean deterministic rule: the comparative
    // case needs a lexicon of which adjectives inflect synthetically vs analytically, and the
    // fragment case is structurally indistinguishable from a legitimate keyword list
    // (e.g. focusOutputs ["meer","dan","meer duurzaam dan"], where the short tokens ARE
    // valid keyword alternatives). A prefix/substring "no fragment" rule false-positives on
    // every such list. These are fuzzy correctness/laxity judgments — the advisory Haiku
    // sweep's territory, same boundary as the transfer-dupe rule above. The other two Bucket
    // C items were false positives: b1-mediation's required surname IS in the passage
    // ("Portret: Thomas de Graaf"), and b1-institutions' "Neem" IS the correct separable
    // imperative of meenemen modelled in the passage (we only widened it to accept "Neemt u").

    // Rule v1-2e: a reflection step must carry no keyword scoring. Reflection is
    // open-ended (the learner reviews/consolidates), so any real expected output means
    // it was mis-authored as a scored step (issue #12, Theme 2). Empty-string placeholders
    // ([""]) are the baseline convention and carry no scoring, so they are not flagged —
    // only genuine tokens are.
    for (const ex of exs) {
      if (ex.stepType !== "reflection") continue;
      const scoredOutputs = ex.expectedOutputs.filter((o) => normalizeText(o).length > 0);
      if (scoredOutputs.length > 0) {
        violations.push({
          rule: "reflection_has_expected_outputs",
          lessonId: lesson.id,
          exerciseId: ex.id,
          detail: `reflection step carries keyword scoring [${scoredOutputs.join(", ")}] — reflection is open-ended and must not score expected outputs (use [] or [""])`,
        });
      }
    }

    // Rule v1-2b: noticing and focus_on_form must not share identical expectedOutputs
    // unless focus_on_form is clearly a sentence-production task (writing sentences *with*
    // the target form). Identical outputs on non-production focus steps mean the same
    // identification task is being repeated, possibly just in a different language.
    const noticingEx = exs.find((e) => e.stepType === "noticing");
    const focusEx = exs.find((e) => e.stepType === "focus_on_form");
    if (noticingEx && focusEx) {
      const noticingOutputs = [...noticingEx.expectedOutputs].map(normalizeText).sort().join("|");
      const focusOutputs = [...focusEx.expectedOutputs].map(normalizeText).sort().join("|");
      // "zin(nen) met" / "sentence(s) with/using" signals a sentence-production task,
      // not identification. Those share output tokens legitimately.
      const focusIsProduction = /\bzin(nen)?\s+met\b|\bsentences?\s+(with|using)\b/i.test(focusEx.prompt);
      if (noticingOutputs === focusOutputs && !focusIsProduction) {
        violations.push({
          rule: "focus_on_form_repeats_noticing",
          lessonId: lesson.id,
          exerciseId: focusEx.id,
          detail: `focus_on_form and noticing share identical expectedOutputs [${noticingEx.expectedOutputs.join(", ")}] — this tests the same skill, possibly in a different language`,
        });
      }
    }

    // Rule v1-5: answer must not appear in parentheses in the prompt.
    // Catches: exact "(answer)", and slash/comma-separated lists "(a/b)" or "(a, b)"
    // where any token matches an expected output exactly (case-insensitive).
    // Does NOT flag lemma/infinitive hints like "(werken)" for answer "werk" —
    // giving the base verb form without the conjugation is pedagogically acceptable.
    for (const ex of exs) {
      const parentheticals = [...ex.prompt.matchAll(/\(([^)]+)\)/g)].map((m) => m[1]);
      let flagged = false;
      for (const paren of parentheticals) {
        if (flagged) break;
        const tokens = paren.split(/[\/,]+/).map((t) => t.trim().toLowerCase()).filter(Boolean);
        for (const output of ex.expectedOutputs) {
          const norm = output.toLowerCase().trim();
          if (tokens.includes(norm)) {
            violations.push({
              rule: "answer_in_prompt_parentheses",
              lessonId: lesson.id,
              exerciseId: ex.id,
              detail: `Prompt reveals the answer "${output}" in parentheses: "${ex.prompt}"`,
            });
            flagged = true;
            break;
          }
        }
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
      // Rule 3.3: B1 lessons must anchor new B1 vocabulary against known A1/A2
      // items somewhere across their exercises. Pedagogically, scaffolding
      // happens at the lesson level (the learner encounters new B1 words in
      // passages full of familiar A1/A2 grammar) — not necessarily within every
      // single exercise. Fire once per lesson when the lesson's combined
      // targetItemIds contain B1 items but zero A1/A2 anchors.
      const lessonItemIds = new Set(exs.flatMap((ex) => ex.targetItemIds));
      const hasB1 = [...lessonItemIds].some((id) => itemMap.get(id)?.cefr === "B1");
      const hasAnchor = [...lessonItemIds].some((id) => {
        const cefr = itemMap.get(id)?.cefr;
        return cefr === "A1" || cefr === "A2";
      });
      if (hasB1 && !hasAnchor) {
        const b1Items = [...lessonItemIds].filter((id) => itemMap.get(id)?.cefr === "B1");
        violations.push({
          rule: "b1_isolated_vocabulary",
          lessonId: lesson.id,
          exerciseId: "",
          detail: `B1 lesson has no A1/A2 anchor items anywhere across its exercises. B1 items: ${b1Items.join(", ")}`,
        });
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

    // -----------------------------------------------------------------
    // SLA noticing rules — applies to tap_sound_match semantic noticing
    // (phoneme exercises where soundCuePhonemeIpa is set are exempt throughout)
    // -----------------------------------------------------------------

    const semanticTapNoticing = exs.filter(
      (e) =>
        e.stepType === "noticing" &&
        e.interactionMode === "tap_sound_match" &&
        !e.soundCuePhonemeIpa,
    );

    // Rule noticing-1: prompt must direct learner to consult the text
    // Schmidt's Noticing Hypothesis requires the input to be present and attended
    // to during the task. A prompt that asks "which did X use?" frames the task
    // as memory retrieval, not noticing in context. Prompts must contain a
    // "look at the text" directive so learners engage with the input directly.
    const TEXT_REFERENCE_RE =
      /\b(lees|zoek|bekijk|kijk|opnieuw)\b|in (de tekst|het gesprek|het portret|de post|het profiel)/i;
    for (const ex of semanticTapNoticing) {
      if (!TEXT_REFERENCE_RE.test(ex.prompt)) {
        violations.push({
          rule: "noticing_tap_prompt_missing_text_reference",
          lessonId: lesson.id,
          exerciseId: ex.id,
          detail: `tap_sound_match noticing prompt must direct the learner to consult the text (e.g. "Lees opnieuw", "Zoek in het gesprek"). Got: "${ex.prompt}"`,
        });
      }
    }

    // Rule noticing-2: multi-word distractor tokens must not be verbatim content
    // phrases from the passage. When a multi-word distractor can be found
    // word-for-word in the input text, students can reject it by remembering
    // the passage rather than by recognising the target functional category.
    // Single-word distractors are exempt (function words like "toch" are
    // legitimate plausible-alternative distractors even when they appear in text).
    const noticing_inputEx = exs.find((e) => e.stepType === "input");
    if (noticing_inputEx) {
      const passageChunks = [
        noticing_inputEx.passageText ?? "",
        ...(noticing_inputEx.dialogueLines?.map((l) => l.text) ?? []),
      ];
      const normalizedPassage = normalizeText(passageChunks.join(" "));

      for (const ex of semanticTapNoticing) {
        if (!ex.displayTokens || !ex.correctTokens) continue;
        const correctSet = new Set(ex.correctTokens.map(normalizeText));
        const distractors = ex.displayTokens
          .map(normalizeText)
          .filter((t) => !correctSet.has(t));

        for (const distractor of distractors) {
          if (distractor.split(/\s+/).length < 2) continue; // single-word: exempt
          if (normalizedPassage.includes(distractor)) {
            violations.push({
              rule: "noticing_tap_multiword_distractor_in_passage",
              lessonId: lesson.id,
              exerciseId: ex.id,
              detail: `Distractor "${distractor}" appears verbatim in the passage. Replace with a plausible functional-category alternative that is not present in the input text.`,
            });
          }
        }
      }
    }

    // -----------------------------------------------------------------
    // Rule practice-text-1: controlled_practice cloze template must share
    // content words with the lesson's source passage.
    //
    // Discovered via live testing of b1-ch-12: practicePrompt was
    // "Vul in: 'Het museum ___ in 1895 ___.' (oprichten, passief verleden
    // tijd)" — neither "museum" nor "1895" appears in the Grachtengordel
    // passage shown as "Source text". The learner is told to use the
    // passage but it is irrelevant to the question.
    //
    // Heuristic: extract content words (≥ 4 characters) from the fixed
    // (non-blank) parts of the quoted template. At least one must appear
    // in the lesson's passageText. Exercises without a quoted cloze
    // template or without a passageText are exempt.
    // -----------------------------------------------------------------
    {
      const practiceEx = exs.find((e) => e.stepType === "controlled_practice");
      if (practiceEx && inputEx?.passageText) {
        const quoteRe = /['\"''""]([^'"''""]*_{2,}[^'"''""]*)['\"''"]/;
        const tmMatch = practiceEx.prompt.match(quoteRe);
        if (tmMatch) {
          const template = tmMatch[1];
          const fixedParts = template.split(/_{2,}/);
          const contentWords = fixedParts
            .flatMap((part) =>
              normalizeText(part)
                .replace(/[.,!?;:()]/g, "")
                .split(/\s+/)
                .filter((t) => t.length >= 4),
            )
            .filter(Boolean);
          if (contentWords.length > 0) {
            const passageNorm = normalizeText(inputEx.passageText);
            const anyMatch = contentWords.some((w) => passageNorm.includes(w));
            if (!anyMatch) {
              violations.push({
                rule: "practice_template_not_in_passage",
                lessonId: lesson.id,
                exerciseId: practiceEx.id,
                detail: `controlled_practice cloze template "${template}" has no content words (≥ 4 chars) in the lesson passage. The "Source text" shown alongside this question is irrelevant — the learner cannot use it to answer. Rewrite the template using a sentence from the passage. Content words checked: [${contentWords.join(", ")}]`,
              });
            }
          }
        }
      }
    }
  }

  // -----------------------------------------------------------------
  // Rule conv-role-1: Every conversation scenario must establish the tutor's role
  // explicitly with "You are the/a/an [noun]".
  //
  // The scenario string is used as the tutor's system prompt. Without a clear
  // role declaration the model may read "You are calling..." as itself being the
  // caller and open with the learner's lines instead of the counterpart character.
  // Also flags "Respond in Dutch" / "Respond in B1 Dutch" etc. — those are
  // learner instructions that do not belong in the tutor's system prompt.
  // -----------------------------------------------------------------
  const TUTOR_ROLE_RE = /\bYou are (the|a|an) (?!at\b)\w+/i;
  const LEARNER_INSTRUCTION_RE = /\bRespond in (Dutch|B[12]|A[12]|the target language)\b/i;

  for (const ex of exercises) {
    if (ex.stepType !== "conversation" || !ex.conversationConfig) continue;
    const { scenario } = ex.conversationConfig;
    if (!TUTOR_ROLE_RE.test(scenario)) {
      violations.push({
        rule: "conversation_scenario_missing_tutor_role",
        lessonId: ex.lessonId,
        exerciseId: ex.id,
        detail: `Conversation scenario does not establish the tutor's role. Start with "You are the/a/an [role]" so the model knows whose part it is playing. Got: "${scenario.slice(0, 120)}"`,
      });
    }
    if (LEARNER_INSTRUCTION_RE.test(scenario)) {
      violations.push({
        rule: "conversation_scenario_learner_instruction_in_tutor_prompt",
        lessonId: ex.lessonId,
        exerciseId: ex.id,
        detail: `Conversation scenario contains a learner-directed instruction ("Respond in ..."). The scenario is the tutor's system prompt — move language/register instructions to the exercise prompt instead. Got: "${scenario.slice(0, 120)}"`,
      });
    }
    if (!ex.conversationConfig.openingInstruction?.trim()) {
      violations.push({
        rule: "conversation_missing_opening_instruction",
        lessonId: ex.lessonId,
        exerciseId: ex.id,
        detail: `Conversation exercise has no openingInstruction. Add one with a specific greeting style and 1–2 example phrases so the tutor opens with a single focused question.`,
      });
    }
  }

  // -----------------------------------------------------------------
  // Rule 4.3: Conversation turn budget must fit register/scenario switches
  //
  // Discovered via live testing of conv-bridge-register: scenario asked the
  // learner to begin formally with the gemeente, then switch to informal with
  // a friend ("Twee korte gesprekjes"). With turns=2, the tutor's formal half
  // consumed both turns before the informal switch happened, so the learner
  // could not produce the required informal `kun je` and was failed for it.
  //
  // Heuristic: detect scenario/prompt markers of a register switch or
  // multi-scenario structure ("Then switch", "schakel over", "twee gesprek",
  // formal/informal contrast). Such conversations need at least 4 turns
  // (2 per half) to give the learner a fair chance.
  // -----------------------------------------------------------------
  const REGISTER_SWITCH_MARKERS = [
    /\bthen switch\b/i,
    /\bschakel over\b/i,
    /\btwee gespre/i, // "twee gesprek", "twee gesprekjes"
    /\bdan belt\b/i,
    /\btwo scenarios?\b/i,
    /formeel[^.]*informeel|informeel[^.]*formeel/i,
  ];
  for (const ex of exercises) {
    if (ex.stepType !== "conversation" || !ex.conversationConfig) continue;
    const { turns, scenario } = ex.conversationConfig;
    const haystack = `${scenario}\n${ex.prompt}`;
    const hasSwitch = REGISTER_SWITCH_MARKERS.some((re) => re.test(haystack));
    if (hasSwitch && turns < 4) {
      violations.push({
        rule: "conversation_turns_too_few_for_register_switch",
        lessonId: ex.lessonId,
        exerciseId: ex.id,
        detail: `Conversation scenario describes a register/scenario switch but only ${turns} turns are budgeted (minimum 4)`,
      });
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
  // Rule conv-vocab-1 / conv-vocab-2: the final conversation in a unit must
  // make the learner practise vocabulary drawn from the rest of the lesson.
  //
  // The conversation is the unit's communicative payoff: it should recycle the
  // words/phrases the learner met in the preceding steps, not introduce an
  // unrelated task. We encode that as two deterministic checks on the
  // conversation's requiredTerms (the vocab it explicitly asks the learner to use):
  //   conv-vocab-2: the conversation must declare at least one requiredTerm.
  //   conv-vocab-1: every requiredTerm must also appear somewhere in the OTHER
  //                 exercises of the same lesson (prompt / outputs / variants /
  //                 requiredTerms / passage / hint / suggested responses /
  //                 instruct cards). Matching reuses matchesTerm() so multi-word
  //                 and "..." wildcard terms (e.g. "eerst...maar nu") are honoured.
  //
  // We deliberately gate on requiredTerms rather than targetItemIds: item ↔ text
  // matching is unreliable (lemma vs inflected surface, e.g. "kunnen" vs "kan";
  // sentence-form item text like "Ik woon in Utrecht.") and lesson.itemIds also
  // carry review/prerequisite anchors that never surface in the lesson text by
  // design — so an item-surface rule would false-positive on valid content.
  // -----------------------------------------------------------------
  const exerciseById = new Map(exercises.map((e) => [e.id, e]));
  const lessonById = new Map(lessons.map((l) => [l.id, l]));
  for (const lessonId of lessonsWithConversation) {
    const convId = convIdFn(lessonId);
    const conv = exerciseById.get(convId);
    const lesson = lessonById.get(lessonId);
    if (!conv || conv.stepType !== "conversation" || !lesson) continue; // missing-conv handled above

    const requiredTerms = conv.requiredTerms ?? [];
    if (requiredTerms.length === 0) {
      violations.push({
        rule: "conversation_missing_required_terms",
        lessonId,
        exerciseId: convId,
        detail: `final conversation has no requiredTerms — it must ask the learner to reuse 1–3 words/phrases taught earlier in the lesson`,
      });
      continue;
    }

    // Build a corpus from every OTHER exercise in the lesson (exclude the
    // conversation itself so a term cannot satisfy the rule via its own text).
    const restCorpus = lesson.exerciseIds
      .filter((id) => id !== convId)
      .map((id) => exerciseById.get(id))
      .filter((e): e is Exercise => Boolean(e))
      .flatMap((e) => [
        e.prompt,
        ...(e.expectedOutputs ?? []),
        ...(e.allowedVariants ?? []),
        ...(e.requiredTerms ?? []),
        e.passageText ?? "",
        e.hint ?? "",
        ...(e.conversationConfig?.suggestedResponses ?? []),
        ...((e.instructCards ?? []).flatMap((c) => [c.title ?? "", c.body, c.exampleText ?? ""])),
      ])
      .join("  \n  ");

    for (const term of requiredTerms) {
      if (!matchesTerm(term, restCorpus)) {
        violations.push({
          rule: "conversation_required_term_not_practiced_in_lesson",
          lessonId,
          exerciseId: convId,
          detail: `conversation requiredTerm "${term}" does not appear anywhere else in the lesson — the final conversation should reuse vocab from earlier steps, not introduce new vocab`,
        });
      }
    }
  }

  // -----------------------------------------------------------------
  // Rule audio-1: dialogueLines must match passageText for chat/dialogue input exercises
  //
  // dialogueLines are derived from passageText and must stay in sync so that
  // "Play conversation audio" plays exactly the text that is displayed on screen.
  // A mismatch would cause audio to play wrong content.
  // -----------------------------------------------------------------
  for (const exercise of exercises) {
    if (exercise.stepType !== "input") continue;
    if (exercise.passageType !== "chat" && exercise.passageType !== "dialogue") continue;
    if (!exercise.passageText || !exercise.dialogueLines?.length) continue;

    const expectedLines = exercise.passageText
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const sep = l.indexOf(": ");
        return sep > -1 ? l.slice(sep + 2) : l;
      });

    const actualLines = exercise.dialogueLines.map((dl) => dl.text);

    const mismatch = expectedLines.some((text, i) => actualLines[i] !== text) || expectedLines.length !== actualLines.length;
    if (mismatch) {
      violations.push({
        rule: "dialogue_lines_mismatch_passage_text",
        lessonId: exercise.lessonId,
        exerciseId: exercise.id,
        detail: `dialogueLines texts do not match passageText. Audio would play different content than what is displayed. passageText has ${expectedLines.length} lines, dialogueLines has ${actualLines.length}.`,
      });
    }
  }

  // -----------------------------------------------------------------
  // Rule retrieval-1: retrieval prompts containing ___ must name the recall target.
  //
  // A prompt like "Complete: 'Ik ben naar de winkel ___.' " tells the learner to
  // fill a blank but gives no cue about WHAT knowledge to retrieve. Learners need
  // to know whether they are recalling a past participle, a modal verb, a pronoun, etc.
  //
  // A prompt is considered well-specified if it:
  //   (a) contains a question mark (the question itself frames the recall target), OR
  //   (b) starts with a concept-naming instruction verb (Schrijf, Vertaal, Noem,
  //       Hoe, Welk, Wat, Gebruik, Vul, Geef, Beschrijf, Recall …), OR
  //   (c) contains an explicit grammatical concept word in the prompt text.
  //
  // Prompts that start with "Complete:" or "Fill" and contain ___ but satisfy none
  // of the above are flagged.
  // -----------------------------------------------------------------
  const RETRIEVAL_GOOD_OPENER_RE =
    /^(schrijf|vertaal|noem|hoe|welk|wat|gebruik|vul|geef|beschrijf|recall|type the dutch|translate|give|name|write|which)\b/i;
  const RETRIEVAL_CONCEPT_WORD_RE =
    /voltooid|perfectum|deelwoord|hulpwerkwoord|bijvoeglijk|voornaamwoord|infinitief|stam|vervoeging|werkwoord|substantief|lidwoord|bijwoord|modal|form\b|forme\b|past participle|conjugat/i;

  for (const exercise of exercises) {
    if (exercise.stepType !== "retrieval") continue;
    const prompt = exercise.prompt;
    if (!prompt.includes("___")) continue;
    const hasQuestion = prompt.includes("?");
    const hasGoodOpener = RETRIEVAL_GOOD_OPENER_RE.test(prompt.trimStart());
    const hasConceptWord = RETRIEVAL_CONCEPT_WORD_RE.test(prompt);
    if (!hasQuestion && !hasGoodOpener && !hasConceptWord) {
      violations.push({
        rule: "retrieval_prompt_missing_recall_target",
        lessonId: exercise.lessonId,
        exerciseId: exercise.id,
        detail: `Retrieval prompt with fill-in-blank (___) does not name the recall target. Add a question ("Which auxiliary verb...?") or concept label ("Recall the past participle: ..."). Got: "${prompt}"`,
      });
    }
  }

  // -----------------------------------------------------------------
  // Rule cloze-1: every accepted answer to a fill-in-the-blank prompt must
  // actually fit the blank.
  //
  // Discovered via live testing (huisarts-controlled-practice): the template
  // "Ik heb _____ al een week last van." accepted both
  // "Ik heb er al een week last van." (fits the blank) and
  // "Ik heb al een week last van mijn rug." (puts the noun at the END — it
  // cannot be produced by filling that blank). A learner who follows the
  // "(my back)" clue and types "mijn rug" into the blank produces the
  // ungrammatical "Ik heb mijn rug al een week last van" and is marked wrong.
  //
  // The prompt carries a quoted template containing a blank (a run of 2+
  // underscores). We split it into the fixed text before/after the blank. An
  // exercise that has at least one expectedOutput which DOES fit the template
  // (so it follows the full-sentence cloze convention) but also one that does
  // NOT fit is internally inconsistent and is flagged. Exercises whose answers
  // are only the missing word (no answer reproduces the surrounding text) use a
  // different convention and are out of scope.
  // -----------------------------------------------------------------
  const QUOTE_CHARS = "['\"‘’“”]";
  const CLOZE_TEMPLATE_RE = new RegExp(
    `${QUOTE_CHARS}([^'"‘’“”]*_{2,}[^'"‘’“”]*)${QUOTE_CHARS}`,
  );
  const clozeTokens = (text: string): string[] =>
    text
      .toLowerCase()
      .replace(/[.,!?;:'"‘’“”]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .split(" ")
      .filter(Boolean);
  const tokensEqual = (a: string[], b: string[]) =>
    a.length === b.length && a.every((t, i) => t === b[i]);

  for (const exercise of exercises) {
    const templateMatch = exercise.prompt.match(CLOZE_TEMPLATE_RE);
    if (!templateMatch) continue;
    const template = templateMatch[1];
    const around = template.split(/_{2,}/);
    if (around.length !== 2) continue; // 0 or 2+ blanks — out of scope
    const prefixTokens = clozeTokens(around[0]);
    const suffixTokens = clozeTokens(around[1]);
    if (prefixTokens.length === 0 && suffixTokens.length === 0) continue;

    const fitsBlank = (output: string): boolean => {
      const out = clozeTokens(output);
      if (out.length < prefixTokens.length + suffixTokens.length) return false;
      const startOk = tokensEqual(out.slice(0, prefixTokens.length), prefixTokens);
      const endOk =
        suffixTokens.length === 0 ||
        tokensEqual(out.slice(out.length - suffixTokens.length), suffixTokens);
      return startOk && endOk;
    };

    const fitting = exercise.expectedOutputs.filter(fitsBlank);
    const nonFitting = exercise.expectedOutputs.filter((o) => !fitsBlank(o));
    if (fitting.length > 0 && nonFitting.length > 0) {
      for (const bad of nonFitting) {
        violations.push({
          rule: "cloze_answer_does_not_fit_blank",
          lessonId: exercise.lessonId,
          exerciseId: exercise.id,
          detail: `Accepted answer "${bad}" cannot be produced by filling the blank in template "${template}". The fixed text is "${around[0].trim()} ___ ${around[1].trim()}".`,
        });
      }
    }
  }

  // -----------------------------------------------------------------
  // Rule speak-prompt-1: "say it aloud: '<X>'" must have X as an expected answer.
  //
  // Discovered via live testing (huisarts speaking steps): the prompt
  // "Now say it aloud: 'Waarmee kan ik u helpen?' — speak your request..."
  // reads as an instruction to UTTER that question, but the question is the
  // receptionist's line and the learner is meant to RESPOND to it (the expected
  // answer is a symptom/appointment sentence). When the phrase the learner is
  // told to say aloud is not among the accepted answers, it is almost always the
  // interlocutor's prompt mistakenly framed as the target utterance. Reframe as
  // "The receptionist asks: '<X>' — now answer aloud: ...". A genuine
  // "say it aloud: '<X>'" drill is exempt because there X is an accepted answer.
  // -----------------------------------------------------------------
  const SAY_ALOUD_QUOTED_RE =
    /\bsay\b[^.?!]*\baloud\b\s*:?\s*\*{0,2}['"‘’“”]([^'"‘’“”]+?)['"‘’“”]/i;
  for (const ex of exercises) {
    const m = ex.prompt.match(SAY_ALOUD_QUOTED_RE);
    if (!m) continue;
    const quotedNorm = normalizeText(m[1]);
    const answers = [...ex.expectedOutputs, ...(ex.allowedVariants ?? [])].map(normalizeText);
    const isAnswer = answers.some(
      (a) => a === quotedNorm || a.includes(quotedNorm) || quotedNorm.includes(a),
    );
    if (!isAnswer) {
      violations.push({
        rule: "speak_aloud_prompt_quotes_non_answer",
        lessonId: ex.lessonId,
        exerciseId: ex.id,
        detail: `Prompt tells the learner to say aloud "${m[1].trim()}", but that phrase is not among the expected answers — it is likely the interlocutor's line, and the learner is meant to respond to it. Reframe as "The receptionist asks: '${m[1].trim()}' — now answer aloud: …".`,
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

  // -----------------------------------------------------------------
  // Rule chunk-tier-1: Tier 3 chunks must not have production target of A1 or A2
  // -----------------------------------------------------------------
  if (scenarioChunks.length > 0) {
    const BEGINNER_LEVELS = new Set(["A1", "A2"]);
    for (const chunk of scenarioChunks) {
      if (chunk.vocabTier === 3 && BEGINNER_LEVELS.has(chunk.targetModes.production)) {
        violations.push({
          rule: "chunk-tier-1",
          lessonId: "",
          exerciseId: chunk.id,
          detail: `Tier 3 chunk "${chunk.text}" has production target "${chunk.targetModes.production}" — Tier 3 items are specialist vocabulary and must not be required for production at A1 or A2.`,
        });
      }
    }
  }

  // -----------------------------------------------------------------
  // Rule chunk-tier-2: production exercises must only reference chunks of tier ≤ 2
  // -----------------------------------------------------------------
  if (scenarioChunks.length > 0) {
    for (const ex of exercises) {
      if (ex.stepType !== "production") continue;
      const referencedChunk = scenarioChunks.find(
        (c) => ex.id.includes(c.id) || ex.targetItemIds.includes(c.id)
      );
      if (referencedChunk && referencedChunk.vocabTier === 3) {
        violations.push({
          rule: "chunk-tier-2",
          lessonId: ex.lessonId,
          exerciseId: ex.id,
          detail: `Production exercise references Tier 3 chunk "${referencedChunk.text}" (${referencedChunk.id}). Tier 3 items must not be drilled productively.`,
        });
      }
    }
  }

  return violations;
}

// ---------------------------------------------------------------------------
// Scenario content validator — pure function, no side effects.
// ---------------------------------------------------------------------------

export function checkScenarioViolations(
  scenarios: Scenario[],
  scenarioChunks: ScenarioChunk[],
  skills: Skill[] = [],
  lessons: Lesson[] = [],
): Violation[] {
  const violations: Violation[] = [];

  // Rule sc-1: no duplicate scenario IDs
  const seenScenarioIds = new Map<string, number>();
  for (const s of scenarios) {
    seenScenarioIds.set(s.id, (seenScenarioIds.get(s.id) ?? 0) + 1);
  }
  for (const [id, count] of seenScenarioIds) {
    if (count > 1) {
      violations.push({ rule: "scenario_duplicate_id", lessonId: id, exerciseId: "", detail: `Scenario ID "${id}" appears ${count} times` });
    }
  }

  // Rule sc-2: scenario must have at least one communicative function
  for (const s of scenarios) {
    if (!s.communicativeFunctions || s.communicativeFunctions.length === 0) {
      violations.push({ rule: "scenario_missing_communicative_functions", lessonId: s.id, exerciseId: "", detail: `Scenario "${s.label}" has no communicativeFunctions` });
    }
    if (!s.requiredSkills || s.requiredSkills.length === 0) {
      violations.push({ rule: "scenario_missing_required_skills", lessonId: s.id, exerciseId: "", detail: `Scenario "${s.label}" has no requiredSkills` });
    }
    if (!s.description?.trim()) {
      violations.push({ rule: "scenario_empty_description", lessonId: s.id, exerciseId: "", detail: `Scenario "${s.label}" has an empty description` });
    }
  }

  const scenarioIdSet = new Set(scenarios.map((s) => s.id));
  const chunkIdSet = new Set(scenarioChunks.map((c) => c.id));
  const skillIdSet = new Set(skills.map((s) => s.id));

  // Rule sc-3: no duplicate chunk IDs
  const seenChunkIds = new Map<string, number>();
  for (const c of scenarioChunks) {
    seenChunkIds.set(c.id, (seenChunkIds.get(c.id) ?? 0) + 1);
  }
  for (const [id, count] of seenChunkIds) {
    if (count > 1) {
      violations.push({ rule: "scenario_duplicate_chunk_id", lessonId: "", exerciseId: id, detail: `Chunk ID "${id}" appears ${count} times` });
    }
  }

  for (const chunk of scenarioChunks) {
    // Rule sc-4: chunk must reference a known scenario
    if (!scenarioIdSet.has(chunk.scenarioId)) {
      violations.push({ rule: "scenario_chunk_invalid_scenario_ref", lessonId: chunk.scenarioId, exerciseId: chunk.id, detail: `Chunk "${chunk.id}" references unknown scenarioId "${chunk.scenarioId}"` });
    }

    // Rule sc-5: chunk ID must follow the pattern {scenarioId}.chunk.{slug}
    const expectedPrefix = `${chunk.scenarioId}.chunk.`;
    const slug = chunk.id.startsWith(expectedPrefix) ? chunk.id.slice(expectedPrefix.length) : "";
    if (!slug) {
      violations.push({ rule: "scenario_chunk_id_format", lessonId: chunk.scenarioId, exerciseId: chunk.id, detail: `Chunk ID "${chunk.id}" must follow the format "{scenarioId}.chunk.{slug}" — expected prefix "${expectedPrefix}"` });
    }

    // Rule sc-6: chunk text and gloss must be non-empty
    if (!chunk.text?.trim()) {
      violations.push({ rule: "scenario_chunk_empty_text", lessonId: chunk.scenarioId, exerciseId: chunk.id, detail: `Chunk "${chunk.id}" has empty text` });
    }
    if (!chunk.englishGloss?.trim()) {
      violations.push({ rule: "scenario_chunk_empty_gloss", lessonId: chunk.scenarioId, exerciseId: chunk.id, detail: `Chunk "${chunk.id}" has empty englishGloss` });
    }

    // Rule sc-7: dependsOn entries must reference known skill or chunk IDs
    if (skills.length > 0 || chunkIdSet.size > 0) {
      for (const dep of chunk.dependsOn) {
        if (!skillIdSet.has(dep) && !chunkIdSet.has(dep)) {
          violations.push({ rule: "scenario_chunk_unknown_dep", lessonId: chunk.scenarioId, exerciseId: chunk.id, detail: `Chunk "${chunk.id}" depends on "${dep}" which is not a known skill or chunk ID` });
        }
      }
    }
  }

  // Rule sc-8: every scenario must have at least one Tier 0 or Tier 1 chunk (entry point for learners)
  const tierMap = new Map<string, number>(); // scenarioId → min tier
  for (const chunk of scenarioChunks) {
    const current = tierMap.get(chunk.scenarioId) ?? Infinity;
    if (chunk.vocabTier < current) tierMap.set(chunk.scenarioId, chunk.vocabTier);
  }
  for (const s of scenarios) {
    const minTier = tierMap.get(s.id) ?? Infinity;
    if (minTier > 1) {
      violations.push({ rule: "scenario_missing_low_tier_chunk", lessonId: s.id, exerciseId: "", detail: `Scenario "${s.label}" has no Tier 0 or Tier 1 chunks — learners need accessible entry points before Tier 2+ material` });
    }
  }

  // -----------------------------------------------------------------
  // Scenario-family rules — operate on the set of scenario_attempt lessons
  // sharing the same scenarioId and a scenarioVariantOrder.
  // -----------------------------------------------------------------

  const CEFR_RANK: Record<string, number> = {
    "Intro": 0,
    "A1 Review": 1,
    "A2 Consolidation": 2,
    "B1 Bridge": 3,
  };

  const families = new Map<string, Lesson[]>();
  for (const lesson of lessons) {
    if (lesson.lessonGenre !== "scenario_attempt") continue;
    if (typeof lesson.scenarioVariantOrder !== "number") continue;
    if (!lesson.scenarioId) continue;
    const group = families.get(lesson.scenarioId) ?? [];
    group.push(lesson);
    families.set(lesson.scenarioId, group);
  }

  for (const [scenarioId, familyLessons] of families) {
    const sorted = [...familyLessons].sort(
      (a, b) => (a.scenarioVariantOrder ?? 0) - (b.scenarioVariantOrder ?? 0)
    );
    const orders = sorted.map((l) => l.scenarioVariantOrder!);

    // Rule sf-1: variant orders must form a contiguous 1..N sequence with no gaps/dupes
    const expected = orders.map((_, i) => i + 1);
    if (orders.join(",") !== expected.join(",")) {
      violations.push({
        rule: "scenario_family_non_contiguous_variants",
        lessonId: scenarioId,
        exerciseId: "",
        detail: `Scenario "${scenarioId}" variants must form a contiguous 1..N sequence. Got [${orders.join(", ")}]`,
      });
    }

    // Rule sf-2: cefrBand non-decreasing as variantOrder rises
    for (let i = 1; i < sorted.length; i++) {
      const prevRank = CEFR_RANK[sorted[i - 1].cefrBand] ?? 99;
      const currRank = CEFR_RANK[sorted[i].cefrBand] ?? 99;
      if (currRank < prevRank) {
        violations.push({
          rule: "scenario_family_cefr_decreases",
          lessonId: sorted[i].id,
          exerciseId: "",
          detail: `Variant ${sorted[i].scenarioVariantOrder} cefrBand "${sorted[i].cefrBand}" is below variant ${sorted[i - 1].scenarioVariantOrder} band "${sorted[i - 1].cefrBand}"`,
        });
        break;
      }
    }

    // Rule sf-3: variant 1 must reference at least one Tier 0/1 chunk introduced
    //           in variant 1 (accessible entry point for new learners)
    const v1Chunks = scenarioChunks.filter(
      (c) => c.scenarioId === scenarioId && (c.introducedInVariant ?? 1) === 1
    );
    if (v1Chunks.length > 0 && !v1Chunks.some((c) => c.vocabTier <= 1)) {
      violations.push({
        rule: "scenario_family_v1_missing_low_tier",
        lessonId: scenarioId,
        exerciseId: "",
        detail: `Scenario "${scenarioId}" variant 1 introduces no Tier 0/1 chunks — beginners need an accessible entry point`,
      });
    }
  }

  // Rule sf-4: chunks with introducedInVariant must reference a real variant
  //           (introducedInVariant ≤ maxVariant in the family)
  for (const chunk of scenarioChunks) {
    if (typeof chunk.introducedInVariant !== "number") continue;
    const familyLessons = families.get(chunk.scenarioId) ?? [];
    if (familyLessons.length === 0) continue; // scenario has no variants → unrestricted
    const maxOrder = Math.max(...familyLessons.map((l) => l.scenarioVariantOrder ?? 0));
    if (chunk.introducedInVariant > maxOrder) {
      violations.push({
        rule: "scenario_family_chunk_orphaned_variant",
        lessonId: chunk.scenarioId,
        exerciseId: chunk.id,
        detail: `Chunk "${chunk.id}" has introducedInVariant=${chunk.introducedInVariant} but scenario only has ${maxOrder} authored variants`,
      });
    }
  }

  return violations;
}

// ---------------------------------------------------------------------------
// main — script entry point (only runs when executed directly, not on import)
// ---------------------------------------------------------------------------

function main() {
  const { exercises, lessons, languageItems, grammarPatterns, skills, misconceptions, scenarioChunks, scenarios } = initialState;
  const violations = [
    ...checkViolations(
      lessons,
      exercises,
      REQUIRED_TERM_GROUPS,
      LESSONS_WITH_CONVERSATION,
      lessonConvId,
      languageItems,
      grammarPatterns,
      skills,
      misconceptions,
      scenarioChunks,
    ),
    ...checkScenarioViolations(scenarios, scenarioChunks, skills, lessons),
  ];

  if (violations.length === 0) {
    console.log(`✓ All ${lessons.length} lessons and ${scenarios.length} scenarios valid`);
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
