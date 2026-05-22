/**
 * Meta-tests for the checkViolations pure function extracted from validate-lessons.ts.
 *
 * Each test builds the smallest possible fixture data and asserts exactly the
 * violation count and rule name expected. No real lesson data is used.
 */

import { describe, it, expect } from "vitest";
import { checkViolations } from "@/scripts/validate-lessons";
import type { Exercise, Lesson } from "@/lib/types";

// ---------------------------------------------------------------------------
// Minimal fixture builders
// ---------------------------------------------------------------------------

function makeLesson(overrides: Partial<Lesson> & { id: string }): Lesson {
  return {
    sectionId: "section-test",
    title: "Test Lesson",
    cefrBand: "A1 Review",
    targetSkills: [],
    prerequisiteTags: [],
    published: true,
    chapterLabel: "Test",
    itemIds: [],
    grammarPatternIds: [],
    exerciseIds: [],
    stretchPreview: false,
    ...overrides,
  };
}

function makeExercise(overrides: Partial<Exercise> & { id: string; lessonId: string; stepType: Exercise["stepType"] }): Exercise {
  return {
    prompt: "Test prompt",
    expectedOutputs: ["answer"],
    allowedVariants: [],
    scoringMode: "exact",
    targetItemIds: [],
    ...overrides,
  };
}

/** Default no-op convIdFn: returns a predictable conv exercise id. */
const defaultConvId = (lessonId: string) => `conv-${lessonId.replace(/^lesson-/, "")}`;

/** Empty REQUIRED_TERM_GROUPS for tests that do not need it. */
const noTermGroups = {} as Record<string, { label: string; alternatives: string[] }[]>;

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

// Helper: filter violations to only those matching a specific rule
function byRule(violations: ReturnType<typeof checkViolations>, rule: string) {
  return violations.filter((v) => v.rule === rule);
}

describe("checkViolations — clean data", () => {
  it("returns empty array when no lessons or exercises are provided", () => {
    const result = checkViolations([], [], noTermGroups, [], defaultConvId);
    expect(result).toEqual([]);
  });

  it("no v1 rule violations for a well-formed lesson with distinct prompts", () => {
    const lesson = makeLesson({ id: "lesson-good", exerciseIds: ["ex-input", "ex-comp"] });
    const inputEx = makeExercise({ id: "ex-input", lessonId: "lesson-good", stepType: "input", prompt: "Read the text." });
    const compEx = makeExercise({ id: "ex-comp", lessonId: "lesson-good", stepType: "comprehension_task", prompt: "What is the main idea?" });
    const result = checkViolations([lesson], [inputEx, compEx], noTermGroups, [], defaultConvId);
    // v1 rules should not fire; v2 rules may fire on this minimal fixture
    expect(byRule(result, "comprehension_task_prompt_equals_input_prompt")).toHaveLength(0);
    expect(byRule(result, "transfer_prompt_equals_production_prompt")).toHaveLength(0);
  });
});

describe("checkViolations — rule: comprehension_task_prompt_equals_input_prompt", () => {
  it("reports 1 violation when comprehension_task prompt equals input prompt", () => {
    const sharedPrompt = "Lees de tekst.";
    const lesson = makeLesson({ id: "lesson-rule1", exerciseIds: ["ex-input", "ex-comp"] });
    const inputEx = makeExercise({ id: "ex-input", lessonId: "lesson-rule1", stepType: "input", prompt: sharedPrompt });
    const compEx = makeExercise({ id: "ex-comp", lessonId: "lesson-rule1", stepType: "comprehension_task", prompt: sharedPrompt });

    const result = checkViolations([lesson], [inputEx, compEx], noTermGroups, [], defaultConvId);
    const filtered = byRule(result, "comprehension_task_prompt_equals_input_prompt");
    expect(filtered).toHaveLength(1);
    expect(filtered[0].lessonId).toBe("lesson-rule1");
    expect(filtered[0].exerciseId).toBe("ex-comp");
  });

  it("does not report a violation when prompts differ", () => {
    const lesson = makeLesson({ id: "lesson-rule1-ok", exerciseIds: ["ex-input", "ex-comp"] });
    const inputEx = makeExercise({ id: "ex-input", lessonId: "lesson-rule1-ok", stepType: "input", prompt: "Lees de tekst." });
    const compEx = makeExercise({ id: "ex-comp", lessonId: "lesson-rule1-ok", stepType: "comprehension_task", prompt: "Wat is het onderwerp?" });

    const result = checkViolations([lesson], [inputEx, compEx], noTermGroups, [], defaultConvId);
    expect(byRule(result, "comprehension_task_prompt_equals_input_prompt")).toHaveLength(0);
  });
});

describe("checkViolations — rule: transfer_prompt_equals_production_prompt", () => {
  it("reports 1 violation when transfer prompt equals production prompt", () => {
    const sharedPrompt = "Beschrijf je huis.";
    const lesson = makeLesson({ id: "lesson-rule2", exerciseIds: ["ex-prod", "ex-transfer"] });
    const prodEx = makeExercise({ id: "ex-prod", lessonId: "lesson-rule2", stepType: "production", prompt: sharedPrompt });
    const transferEx = makeExercise({ id: "ex-transfer", lessonId: "lesson-rule2", stepType: "transfer", prompt: sharedPrompt });

    const result = checkViolations([lesson], [prodEx, transferEx], noTermGroups, [], defaultConvId);
    const filtered = byRule(result, "transfer_prompt_equals_production_prompt");
    expect(filtered).toHaveLength(1);
    expect(filtered[0].exerciseId).toBe("ex-transfer");
  });
});

describe("checkViolations — rule: comprehension_task_kijk_naar_in_hint", () => {
  it("reports 1 violation when comprehension_task hint contains 'Kijk naar de passage'", () => {
    const lesson = makeLesson({ id: "lesson-kijk", exerciseIds: ["ex-comp"] });
    const compEx = makeExercise({
      id: "ex-comp",
      lessonId: "lesson-kijk",
      stepType: "comprehension_task",
      prompt: "Wat begrijp je?",
      hint: "Kijk naar de passage voor aanwijzingen.",
    });

    const result = checkViolations([lesson], [compEx], noTermGroups, [], defaultConvId);
    const filtered = byRule(result, "comprehension_task_kijk_naar_in_hint");
    expect(filtered).toHaveLength(1);
    expect(filtered[0].exerciseId).toBe("ex-comp");
  });

  it("is case-insensitive for 'Kijk naar'", () => {
    const lesson = makeLesson({ id: "lesson-kijk2", exerciseIds: ["ex-comp"] });
    const compEx = makeExercise({
      id: "ex-comp",
      lessonId: "lesson-kijk2",
      stepType: "comprehension_task",
      prompt: "Begrijp je de tekst?",
      hint: "kijk naar de zin hierboven.",
    });

    const result = checkViolations([lesson], [compEx], noTermGroups, [], defaultConvId);
    expect(byRule(result, "comprehension_task_kijk_naar_in_hint")).toHaveLength(1);
  });
});

describe("checkViolations — rule: comprehension_task_sentence_number_reference", () => {
  it("reports 1 violation when comprehension_task prompt contains 'in de derde zin'", () => {
    const lesson = makeLesson({ id: "lesson-zin", exerciseIds: ["ex-comp"] });
    const compEx = makeExercise({
      id: "ex-comp",
      lessonId: "lesson-zin",
      stepType: "comprehension_task",
      prompt: "Wat staat er in de derde zin?",
    });

    const result = checkViolations([lesson], [compEx], noTermGroups, [], defaultConvId);
    const filtered = byRule(result, "comprehension_task_sentence_number_reference");
    expect(filtered).toHaveLength(1);
    expect(filtered[0].exerciseId).toBe("ex-comp");
  });

  it("also detects sentence reference in the hint field", () => {
    const lesson = makeLesson({ id: "lesson-zin2", exerciseIds: ["ex-comp"] });
    const compEx = makeExercise({
      id: "ex-comp",
      lessonId: "lesson-zin2",
      stepType: "comprehension_task",
      prompt: "Wat begrijp je?",
      hint: "Zoek het antwoord in de eerste zin.",
    });

    const result = checkViolations([lesson], [compEx], noTermGroups, [], defaultConvId);
    expect(result.map((v) => v.rule)).toContain("comprehension_task_sentence_number_reference");
  });
});

describe("checkViolations — rule: missing_conversation_exercise", () => {
  it("reports 1 violation when a lesson in lessonsWithConversation has no matching conv exercise", () => {
    const lesson = makeLesson({ id: "lesson-conv", exerciseIds: [] });
    const result = checkViolations([lesson], [], noTermGroups, ["lesson-conv"], defaultConvId);
    const filtered = byRule(result, "missing_conversation_exercise");
    expect(filtered).toHaveLength(1);
    expect(filtered[0].lessonId).toBe("lesson-conv");
  });

  it("does not report a violation when the conv exercise exists", () => {
    const lesson = makeLesson({ id: "lesson-conv-ok", exerciseIds: ["conv-conv-ok"] });
    const convEx = makeExercise({
      id: "conv-conv-ok",
      lessonId: "lesson-conv-ok",
      stepType: "conversation",
      prompt: "Have a conversation.",
    });
    const result = checkViolations([lesson], [convEx], noTermGroups, ["lesson-conv-ok"], defaultConvId);
    expect(byRule(result, "missing_conversation_exercise")).toHaveLength(0);
  });
});

describe("checkViolations — rule: multi_word_retrieval_not_in_REQUIRED_TERM_GROUPS", () => {
  it("reports 1 violation for a retrieval+variant exercise with multi-word output not in REQUIRED_TERM_GROUPS", () => {
    const lesson = makeLesson({ id: "lesson-multi", exerciseIds: ["ex-ret"] });
    const retEx = makeExercise({
      id: "ex-ret",
      lessonId: "lesson-multi",
      stepType: "retrieval",
      scoringMode: "variant",
      expectedOutputs: ["ik zou graag willen"],
      allowedVariants: ["ik zou graag"],
    });

    const result = checkViolations([lesson], [retEx], noTermGroups, [], defaultConvId);
    const filtered = byRule(result, "multi_word_retrieval_not_in_REQUIRED_TERM_GROUPS");
    expect(filtered).toHaveLength(1);
    expect(filtered[0].exerciseId).toBe("ex-ret");
  });

  it("does not report a violation when the exercise IS in REQUIRED_TERM_GROUPS", () => {
    const lesson = makeLesson({ id: "lesson-multi-ok", exerciseIds: ["ex-ret-ok"] });
    const retEx = makeExercise({
      id: "ex-ret-ok",
      lessonId: "lesson-multi-ok",
      stepType: "retrieval",
      scoringMode: "variant",
      expectedOutputs: ["ik zou graag willen"],
      allowedVariants: ["ik zou graag"],
    });

    const termGroups = {
      "ex-ret-ok": [{ label: "ik zou graag", alternatives: ["ik zou graag"] }],
    };

    const result = checkViolations([lesson], [retEx], termGroups, [], defaultConvId);
    expect(byRule(result, "multi_word_retrieval_not_in_REQUIRED_TERM_GROUPS")).toHaveLength(0);
  });

  it("does not flag a retrieval+variant exercise with only single-word outputs", () => {
    const lesson = makeLesson({ id: "lesson-single", exerciseIds: ["ex-ret-single"] });
    const retEx = makeExercise({
      id: "ex-ret-single",
      lessonId: "lesson-single",
      stepType: "retrieval",
      scoringMode: "variant",
      expectedOutputs: ["woon"],
      allowedVariants: ["woon"],
    });

    const result = checkViolations([lesson], [retEx], noTermGroups, [], defaultConvId);
    expect(byRule(result, "multi_word_retrieval_not_in_REQUIRED_TERM_GROUPS")).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// v2 rules — Phase 1
// ---------------------------------------------------------------------------

describe("checkViolations — rule: missing_productive_step", () => {
  it("flags a lesson with only input and comprehension_task exercises", () => {
    const lesson = makeLesson({ id: "lesson-no-prod", exerciseIds: ["ex-input", "ex-comp"] });
    const inputEx = makeExercise({ id: "ex-input", lessonId: "lesson-no-prod", stepType: "input", prompt: "Read." });
    const compEx = makeExercise({ id: "ex-comp", lessonId: "lesson-no-prod", stepType: "comprehension_task", prompt: "What happened?" });

    const violations = checkViolations([lesson], [inputEx, compEx], noTermGroups, [], defaultConvId);
    const rules = violations.map((v) => v.rule);
    expect(rules).toContain("missing_productive_step");
  });

  it("does not flag a lesson with a production exercise", () => {
    const lesson = makeLesson({ id: "lesson-has-prod", exerciseIds: ["ex-prod"] });
    const prodEx = makeExercise({ id: "ex-prod", lessonId: "lesson-has-prod", stepType: "production", prompt: "Write something." });

    const violations = checkViolations([lesson], [prodEx], noTermGroups, [], defaultConvId);
    expect(violations.filter((v) => v.rule === "missing_productive_step")).toHaveLength(0);
  });

  it("does not flag a lesson with only a conversation exercise", () => {
    const lesson = makeLesson({ id: "lesson-conv-only", exerciseIds: ["ex-conv"] });
    const convEx = makeExercise({ id: "ex-conv", lessonId: "lesson-conv-only", stepType: "conversation", prompt: "Talk." });

    const violations = checkViolations([lesson], [convEx], noTermGroups, [], defaultConvId);
    expect(violations.filter((v) => v.rule === "missing_productive_step")).toHaveLength(0);
  });

  it("does not flag a lesson with pronunciationRef exercise", () => {
    const lesson = makeLesson({ id: "lesson-pron", exerciseIds: ["ex-pron"] });
    const pronEx = makeExercise({
      id: "ex-pron",
      lessonId: "lesson-pron",
      stepType: "input",
      prompt: "Listen.",
      pronunciationRef: "goedemorgen",
    });

    const violations = checkViolations([lesson], [pronEx], noTermGroups, [], defaultConvId);
    expect(violations.filter((v) => v.rule === "missing_productive_step")).toHaveLength(0);
  });
});

describe("checkViolations — rule: step_order_violation", () => {
  it("does not flag correct canonical order", () => {
    const lesson = makeLesson({ id: "lesson-order-ok", exerciseIds: ["ex-ret", "ex-prod"] });
    const retEx = makeExercise({ id: "ex-ret", lessonId: "lesson-order-ok", stepType: "retrieval", prompt: "Recall." });
    const prodEx = makeExercise({ id: "ex-prod", lessonId: "lesson-order-ok", stepType: "production", prompt: "Write." });

    const violations = checkViolations([lesson], [retEx, prodEx], noTermGroups, [], defaultConvId);
    expect(violations.filter((v) => v.rule === "step_order_violation")).toHaveLength(0);
  });

  it("flags production appearing before retrieval", () => {
    const lesson = makeLesson({ id: "lesson-order-bad", exerciseIds: ["ex-prod", "ex-ret"] });
    const prodEx = makeExercise({ id: "ex-prod", lessonId: "lesson-order-bad", stepType: "production", prompt: "Write." });
    const retEx = makeExercise({ id: "ex-ret", lessonId: "lesson-order-bad", stepType: "retrieval", prompt: "Recall." });

    const violations = checkViolations([lesson], [prodEx, retEx], noTermGroups, [], defaultConvId);
    expect(violations.filter((v) => v.rule === "step_order_violation")).toHaveLength(1);
    expect(violations.find((v) => v.rule === "step_order_violation")?.exerciseId).toBe("ex-ret");
  });

  it("ignores conversation in ordering (conversation may appear anywhere)", () => {
    const lesson = makeLesson({ id: "lesson-conv-order", exerciseIds: ["ex-prod", "ex-conv", "ex-ret"] });
    const prodEx = makeExercise({ id: "ex-prod", lessonId: "lesson-conv-order", stepType: "production", prompt: "Write." });
    const convEx = makeExercise({ id: "ex-conv", lessonId: "lesson-conv-order", stepType: "conversation", prompt: "Talk." });
    const retEx = makeExercise({ id: "ex-ret", lessonId: "lesson-conv-order", stepType: "retrieval", prompt: "Recall." });

    const violations = checkViolations([lesson], [prodEx, convEx, retEx], noTermGroups, [], defaultConvId);
    // production before retrieval → still a violation (conversation is skipped in ordering check)
    expect(violations.filter((v) => v.rule === "step_order_violation")).toHaveLength(1);
  });
});

describe("checkViolations — rule: productive_ratio_below_60pct", () => {
  it("does not flag when all exercises are productive", () => {
    const lesson = makeLesson({ id: "lesson-ratio-ok", exerciseIds: ["ex-ret", "ex-prod", "ex-trans"] });
    const exs = [
      makeExercise({ id: "ex-ret", lessonId: "lesson-ratio-ok", stepType: "retrieval", prompt: "Recall." }),
      makeExercise({ id: "ex-prod", lessonId: "lesson-ratio-ok", stepType: "production", prompt: "Write." }),
      makeExercise({ id: "ex-trans", lessonId: "lesson-ratio-ok", stepType: "transfer", prompt: "Apply." }),
    ];

    const violations = checkViolations([lesson], exs, noTermGroups, [], defaultConvId);
    expect(violations.filter((v) => v.rule === "productive_ratio_below_60pct")).toHaveLength(0);
  });

  it("flags when only 1 of 4 exercises is productive (25%)", () => {
    const lesson = makeLesson({ id: "lesson-ratio-bad", exerciseIds: ["ex-inp", "ex-comp", "ex-not", "ex-prod"] });
    const exs = [
      makeExercise({ id: "ex-inp", lessonId: "lesson-ratio-bad", stepType: "input", prompt: "Read." }),
      makeExercise({ id: "ex-comp", lessonId: "lesson-ratio-bad", stepType: "comprehension_task", prompt: "Understand." }),
      makeExercise({ id: "ex-not", lessonId: "lesson-ratio-bad", stepType: "noticing", prompt: "Notice." }),
      makeExercise({ id: "ex-prod", lessonId: "lesson-ratio-bad", stepType: "production", prompt: "Write." }),
    ];

    const violations = checkViolations([lesson], exs, noTermGroups, [], defaultConvId);
    expect(violations.filter((v) => v.rule === "productive_ratio_below_60pct")).toHaveLength(1);
  });
});

describe("checkViolations — rule: input_without_passage_content", () => {
  it("flags an input exercise with no passage content", () => {
    const lesson = makeLesson({ id: "lesson-input-empty", exerciseIds: ["ex-inp"] });
    const ex = makeExercise({ id: "ex-inp", lessonId: "lesson-input-empty", stepType: "input", prompt: "Read the text." });

    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId);
    expect(violations.filter((v) => v.rule === "input_without_passage_content")).toHaveLength(1);
  });

  it("does not flag an input exercise with passageText", () => {
    const lesson = makeLesson({ id: "lesson-input-ok", exerciseIds: ["ex-inp"] });
    const ex = makeExercise({
      id: "ex-inp",
      lessonId: "lesson-input-ok",
      stepType: "input",
      prompt: "Read the text.",
      passageText: "Hallo! Ik woon in Amsterdam.",
    });

    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId);
    expect(violations.filter((v) => v.rule === "input_without_passage_content")).toHaveLength(0);
  });

  it("does not flag an input exercise with dialogueLines", () => {
    const lesson = makeLesson({ id: "lesson-input-dlg", exerciseIds: ["ex-inp"] });
    const ex = makeExercise({
      id: "ex-inp",
      lessonId: "lesson-input-dlg",
      stepType: "input",
      prompt: "Listen to the dialogue.",
      dialogueLines: [{ speaker: "A", text: "Goedemorgen!" }],
    });

    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId);
    expect(violations.filter((v) => v.rule === "input_without_passage_content")).toHaveLength(0);
  });
});

describe("checkViolations — rule: production_without_feedback_step", () => {
  it("flags a lesson with production but no feedback", () => {
    const lesson = makeLesson({ id: "lesson-nofb", exerciseIds: ["ex-prod"] });
    const prodEx = makeExercise({ id: "ex-prod", lessonId: "lesson-nofb", stepType: "production", prompt: "Write." });

    const violations = checkViolations([lesson], [prodEx], noTermGroups, [], defaultConvId);
    expect(violations.filter((v) => v.rule === "production_without_feedback_step")).toHaveLength(1);
  });

  it("does not flag a lesson with production + feedback", () => {
    const lesson = makeLesson({ id: "lesson-hasfb", exerciseIds: ["ex-prod", "ex-fb"] });
    const prodEx = makeExercise({ id: "ex-prod", lessonId: "lesson-hasfb", stepType: "production", prompt: "Write." });
    const fbEx = makeExercise({ id: "ex-fb", lessonId: "lesson-hasfb", stepType: "feedback", prompt: "Review." });

    const violations = checkViolations([lesson], [prodEx, fbEx], noTermGroups, [], defaultConvId);
    expect(violations.filter((v) => v.rule === "production_without_feedback_step")).toHaveLength(0);
  });

  it("does not flag a lesson where the only productive step is conversation (has built-in grader)", () => {
    const lesson = makeLesson({ id: "lesson-conv-nofb", exerciseIds: ["ex-conv"] });
    const convEx = makeExercise({ id: "ex-conv", lessonId: "lesson-conv-nofb", stepType: "conversation", prompt: "Talk." });

    const violations = checkViolations([lesson], [convEx], noTermGroups, [], defaultConvId);
    expect(violations.filter((v) => v.rule === "production_without_feedback_step")).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// v2 rules — Phase 2.4: transfer near-duplicate of production
// ---------------------------------------------------------------------------

describe("checkViolations — rule: transfer_near_duplicate_of_production", () => {
  it("flags transfer prompt sharing first 5 content words with production", () => {
    const lesson = makeLesson({ id: "lesson-near-dup", exerciseIds: ["ex-prod", "ex-trans", "ex-fb"] });
    const prodEx = makeExercise({
      id: "ex-prod", lessonId: "lesson-near-dup", stepType: "production",
      prompt: "Schrijf over je familie thuis in Nederland vandaag.",
    });
    const transEx = makeExercise({
      id: "ex-trans", lessonId: "lesson-near-dup", stepType: "transfer",
      prompt: "Schrijf over je familie thuis in Nederland morgen.",
    });
    const fbEx = makeExercise({ id: "ex-fb", lessonId: "lesson-near-dup", stepType: "feedback", prompt: "Review." });

    const violations = checkViolations([lesson], [prodEx, transEx, fbEx], noTermGroups, [], defaultConvId);
    expect(violations.filter((v) => v.rule === "transfer_near_duplicate_of_production")).toHaveLength(1);
  });

  it("does not flag when production and transfer have clearly different content words", () => {
    const lesson = makeLesson({ id: "lesson-diff-topics", exerciseIds: ["ex-prod", "ex-trans", "ex-fb"] });
    const prodEx = makeExercise({
      id: "ex-prod", lessonId: "lesson-diff-topics", stepType: "production",
      prompt: "Beschrijf je huis en de kamers.",
    });
    const transEx = makeExercise({
      id: "ex-trans", lessonId: "lesson-diff-topics", stepType: "transfer",
      prompt: "Schrijf over je werkplek en collega's.",
    });
    const fbEx = makeExercise({ id: "ex-fb", lessonId: "lesson-diff-topics", stepType: "feedback", prompt: "Review." });

    const violations = checkViolations([lesson], [prodEx, transEx, fbEx], noTermGroups, [], defaultConvId);
    expect(violations.filter((v) => v.rule === "transfer_near_duplicate_of_production")).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// v2 rules — Phase 3.2: four-strands balance
// ---------------------------------------------------------------------------

describe("checkViolations — rule: four_strands_imbalance", () => {
  it("flags a lesson where all exercises are input (meaning_input > 50%)", () => {
    const lesson = makeLesson({ id: "lesson-all-input", exerciseIds: ["ex1", "ex2", "ex3", "ex4"] });
    const exs = [
      makeExercise({ id: "ex1", lessonId: "lesson-all-input", stepType: "input", prompt: "Read.", passageText: "Text." }),
      makeExercise({ id: "ex2", lessonId: "lesson-all-input", stepType: "input", prompt: "Read 2.", passageText: "Text." }),
      makeExercise({ id: "ex3", lessonId: "lesson-all-input", stepType: "input", prompt: "Read 3.", passageText: "Text." }),
      makeExercise({ id: "ex4", lessonId: "lesson-all-input", stepType: "input", prompt: "Read 4.", passageText: "Text." }),
    ];

    const violations = checkViolations([lesson], exs, noTermGroups, [], defaultConvId);
    // All input → meaning_input = 3/3 = 100% > 50% → imbalance
    expect(violations.filter((v) => v.rule === "four_strands_imbalance")).toHaveLength(1);
    expect(violations.find((v) => v.rule === "four_strands_imbalance")?.detail).toContain("meaning_input");
  });

  it("does not flag a reasonably balanced lesson", () => {
    // retrieval (fluency) + input (meaning_input) + production (meaning_output) + focus_on_form (language_focused)
    const lesson = makeLesson({ id: "lesson-balanced", exerciseIds: ["ex-ret", "ex-inp", "ex-prod", "ex-fof"] });
    const exs = [
      makeExercise({ id: "ex-ret", lessonId: "lesson-balanced", stepType: "retrieval", prompt: "Recall." }),
      makeExercise({ id: "ex-inp", lessonId: "lesson-balanced", stepType: "input", prompt: "Read.", passageText: "Text." }),
      makeExercise({ id: "ex-prod", lessonId: "lesson-balanced", stepType: "production", prompt: "Write." }),
      makeExercise({ id: "ex-fof", lessonId: "lesson-balanced", stepType: "focus_on_form", prompt: "Notice form." }),
    ];

    const violations = checkViolations([lesson], exs, noTermGroups, [], defaultConvId);
    // Each strand = 1/4 = 25% — all within 10%-50% range
    expect(violations.filter((v) => v.rule === "four_strands_imbalance")).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// v2 rules — Phase 3.3: B1 isolated vocabulary
// ---------------------------------------------------------------------------

import type { LanguageItem } from "@/lib/types";

function makeItem(id: string, cefr: string, introducedAt = "lesson-b1-x"): LanguageItem {
  return {
    id,
    text: `word-${id}`,
    translation: `translation-${id}`,
    lemma: `word-${id}`,
    pos: "noun",
    cefr,
    source: "custom" as const,
    tags: [],
    introducedAt,
    notes: "",
  };
}

describe("checkViolations — rule: b1_isolated_vocabulary", () => {
  it("flags B1 exercise with only B1 items and no A1/A2 anchor", () => {
    const lesson = makeLesson({ id: "lesson-b1-x", exerciseIds: ["ex-b1"], cefrBand: "B1 Bridge" });
    const ex = makeExercise({ id: "ex-b1", lessonId: "lesson-b1-x", stepType: "production", prompt: "Use the word.", targetItemIds: ["item-b1"] });
    const items = [makeItem("item-b1", "B1")];

    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId, items);
    expect(violations.filter((v) => v.rule === "b1_isolated_vocabulary")).toHaveLength(1);
  });

  it("does not flag B1 exercise when there is also an A2 anchor item", () => {
    const lesson = makeLesson({ id: "lesson-b1-y", exerciseIds: ["ex-mixed"], cefrBand: "B1 Bridge" });
    const ex = makeExercise({
      id: "ex-mixed", lessonId: "lesson-b1-y", stepType: "production",
      prompt: "Use the words.", targetItemIds: ["item-b1", "item-a2"],
    });
    const items = [makeItem("item-b1", "B1"), makeItem("item-a2", "A2")];

    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId, items);
    expect(violations.filter((v) => v.rule === "b1_isolated_vocabulary")).toHaveLength(0);
  });

  it("does not apply to non-B1-Bridge lessons", () => {
    const lesson = makeLesson({ id: "lesson-a1-z", exerciseIds: ["ex-a1"], cefrBand: "A1 Review" });
    const ex = makeExercise({ id: "ex-a1", lessonId: "lesson-a1-z", stepType: "production", prompt: "Write.", targetItemIds: ["item-b1"] });
    const items = [makeItem("item-b1", "B1")];

    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId, items);
    expect(violations.filter((v) => v.rule === "b1_isolated_vocabulary")).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// v2 rules — Phase 3.4: B1 new-item cap
// ---------------------------------------------------------------------------

describe("checkViolations — rule: b1_too_many_new_items", () => {
  it("flags a B1 lesson introducing more than 5 new B1 items", () => {
    const lessonId = "lesson-b1-cap";
    const lesson = makeLesson({ id: lessonId, exerciseIds: ["ex-main"], cefrBand: "B1 Bridge" });
    // 6 B1 items all with introducedAt = this lesson
    const items = Array.from({ length: 6 }, (_, i) => makeItem(`item-b1-${i}`, "B1", lessonId));
    const ex = makeExercise({
      id: "ex-main", lessonId, stepType: "production",
      prompt: "Use them.", targetItemIds: items.map((it) => it.id),
    });

    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId, items);
    expect(violations.filter((v) => v.rule === "b1_too_many_new_items")).toHaveLength(1);
  });

  it("does not flag a B1 lesson with exactly 5 new B1 items", () => {
    const lessonId = "lesson-b1-cap-ok";
    const lesson = makeLesson({ id: lessonId, exerciseIds: ["ex-main"], cefrBand: "B1 Bridge" });
    const items = Array.from({ length: 5 }, (_, i) => makeItem(`item-b1-${i}`, "B1", lessonId));
    const ex = makeExercise({
      id: "ex-main", lessonId, stepType: "production",
      prompt: "Use them.", targetItemIds: items.map((it) => it.id),
    });

    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId, items);
    expect(violations.filter((v) => v.rule === "b1_too_many_new_items")).toHaveLength(0);
  });
});
