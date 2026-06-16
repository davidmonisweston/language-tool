/**
 * Meta-tests for the checkViolations pure function extracted from validate-lessons.ts.
 *
 * Each test builds the smallest possible fixture data and asserts exactly the
 * violation count and rule name expected. No real lesson data is used.
 */

import { describe, it, expect } from "vitest";
import { checkViolations, checkScenarioViolations } from "@/scripts/validate-lessons";
import type { Exercise, InstructCard, Lesson, Scenario, ScenarioChunk, Skill } from "@/lib/types";
import { DEFAULT_LANGUAGE_ID } from "@/lib/types";

// ---------------------------------------------------------------------------
// Minimal fixture builders
// ---------------------------------------------------------------------------

function makeLesson(overrides: Partial<Lesson> & { id: string }): Lesson {
  return {
    sectionId: "section-test",
    title: "Test Lesson",
    cefrBand: "A1 Review",
    lessonGenre: "standard",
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

describe("checkViolations — rule: transform_optional_slot_variable_filler", () => {
  const RULE = "transform_optional_slot_variable_filler";
  // The reported "wennen aan" bug: an optional adverb slot filled by two
  // different uncued words, with the model answer demanding one of them.
  const buggyOutputs = ["Ik wen er aan.", "Ik wen er langzaam aan.", "Ik wen er snel aan."];
  const buggyPrompt = "Rewrite using 'er ... aan wennen': Ik word gewend aan mijn nieuwe werk. → Ik wen ___";

  it("flags a transform whose optional slot is filled by multiple uncued words", () => {
    const lesson = makeLesson({ id: "lesson-x", exerciseIds: ["ex-fof"] });
    const ex = makeExercise({
      id: "ex-fof", lessonId: "lesson-x", stepType: "focus_on_form",
      prompt: buggyPrompt, expectedOutputs: buggyOutputs, scoringMode: "variant",
    });
    const flagged = byRule(checkViolations([lesson], [ex], noTermGroups, [], defaultConvId), RULE);
    expect(flagged).toHaveLength(1);
    expect(flagged[0].exerciseId).toBe("ex-fof");
  });

  it("does NOT flag the deterministic fix (faithful rewrite + spelling variant)", () => {
    const lesson = makeLesson({ id: "lesson-ok", exerciseIds: ["ex-fof"] });
    const ex = makeExercise({
      id: "ex-fof", lessonId: "lesson-ok", stepType: "focus_on_form",
      prompt: buggyPrompt, expectedOutputs: ["Ik wen eraan.", "Ik wen er aan."], scoringMode: "variant",
    });
    expect(byRule(checkViolations([lesson], [ex], noTermGroups, [], defaultConvId), RULE)).toHaveLength(0);
  });

  it("does NOT flag a legitimate cloze with mutually-exclusive single-word answers", () => {
    const lesson = makeLesson({ id: "lesson-multi", exerciseIds: ["ex-cp"] });
    const ex = makeExercise({
      id: "ex-cp", lessonId: "lesson-multi", stepType: "controlled_practice",
      prompt: "Waar werk je? Ik werk ___", expectedOutputs: ["thuis", "kantoor"], scoringMode: "variant",
    });
    expect(byRule(checkViolations([lesson], [ex], noTermGroups, [], defaultConvId), RULE)).toHaveLength(0);
  });

  it("does NOT flag when the prompt itself cues the filler words", () => {
    const lesson = makeLesson({ id: "lesson-cued", exerciseIds: ["ex-fof"] });
    const ex = makeExercise({
      id: "ex-fof", lessonId: "lesson-cued", stepType: "focus_on_form",
      prompt: "Add 'langzaam' or 'snel': Ik wen er ___ aan", expectedOutputs: buggyOutputs, scoringMode: "variant",
    });
    expect(byRule(checkViolations([lesson], [ex], noTermGroups, [], defaultConvId), RULE)).toHaveLength(0);
  });

  it("ignores open production steps (out of scope for transforms)", () => {
    const lesson = makeLesson({ id: "lesson-prod", exerciseIds: ["ex-prod"] });
    const ex = makeExercise({
      id: "ex-prod", lessonId: "lesson-prod", stepType: "production",
      prompt: buggyPrompt, expectedOutputs: buggyOutputs, scoringMode: "variant",
    });
    expect(byRule(checkViolations([lesson], [ex], noTermGroups, [], defaultConvId), RULE)).toHaveLength(0);
  });
});

describe("checkViolations — rule: exact_cloze_answer_unreachable", () => {
  const RULE = "exact_cloze_answer_unreachable";
  const clozePrompt = "Complete the sentence: 'Het _____ me heel goed hier.'";

  it("flags an exact-scored cloze whose expectedOutputs is only the blank-fill", () => {
    const lesson = makeLesson({ id: "lesson-x", exerciseIds: ["ex-cp"] });
    const ex = makeExercise({
      id: "ex-cp", lessonId: "lesson-x", stepType: "controlled_practice",
      prompt: clozePrompt, expectedOutputs: ["bevalt"], allowedVariants: ["bevalt"], scoringMode: "exact",
    });
    const flagged = byRule(checkViolations([lesson], [ex], noTermGroups, [], defaultConvId), RULE);
    expect(flagged).toHaveLength(1);
    expect(flagged[0].exerciseId).toBe("ex-cp");
  });

  it("does NOT flag when expectedOutputs is the full reconstructed sentence", () => {
    const lesson = makeLesson({ id: "lesson-ok", exerciseIds: ["ex-cp"] });
    const ex = makeExercise({
      id: "ex-cp", lessonId: "lesson-ok", stepType: "controlled_practice",
      prompt: clozePrompt, expectedOutputs: ["Het bevalt me heel goed hier."], scoringMode: "exact",
    });
    expect(byRule(checkViolations([lesson], [ex], noTermGroups, [], defaultConvId), RULE)).toHaveLength(0);
  });

  it("does NOT flag a variant-scored cloze (substring match makes the word reachable)", () => {
    const lesson = makeLesson({ id: "lesson-var", exerciseIds: ["ex-cp"] });
    const ex = makeExercise({
      id: "ex-cp", lessonId: "lesson-var", stepType: "controlled_practice",
      prompt: clozePrompt, expectedOutputs: ["bevalt"], allowedVariants: ["bevalt"], scoringMode: "variant",
    });
    expect(byRule(checkViolations([lesson], [ex], noTermGroups, [], defaultConvId), RULE)).toHaveLength(0);
  });

  it("does NOT flag a non-cloze exact exercise (no blank in the prompt)", () => {
    const lesson = makeLesson({ id: "lesson-nb", exerciseIds: ["ex-fof"] });
    const ex = makeExercise({
      id: "ex-fof", lessonId: "lesson-nb", stepType: "focus_on_form",
      prompt: "Translate: I am happy.", expectedOutputs: ["ik ben blij"], scoringMode: "exact",
    });
    expect(byRule(checkViolations([lesson], [ex], noTermGroups, [], defaultConvId), RULE)).toHaveLength(0);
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

describe("checkViolations — rule: speak_aloud_prompt_quotes_non_answer", () => {
  // Reproduces the live huisarts-speaking bug: the prompt tells the learner to
  // say the receptionist's question aloud, but the expected answer is a response.
  it("flags a 'say aloud' prompt whose quoted phrase is not an expected answer", () => {
    const ex = makeExercise({
      id: "ex-speak-bad",
      lessonId: "lesson-speak",
      stepType: "production",
      interactionMode: "speak_response",
      prompt: "Now say it aloud: **'Waarmee kan ik u helpen?'** — speak two short symptom sentences.",
      expectedOutputs: ["Ik heb koorts. Ik voel me niet goed."],
      allowedVariants: ["ik heb koorts"],
      scoringMode: "rubric",
    });
    const result = checkViolations([], [ex], noTermGroups, [], defaultConvId);
    const filtered = byRule(result, "speak_aloud_prompt_quotes_non_answer");
    expect(filtered).toHaveLength(1);
    expect(filtered[0].exerciseId).toBe("ex-speak-bad");
  });

  it("does not flag a reframed prompt ('the receptionist asks … now answer aloud')", () => {
    const ex = makeExercise({
      id: "ex-speak-reframed",
      lessonId: "lesson-speak",
      stepType: "production",
      interactionMode: "speak_response",
      prompt: "The receptionist asks: **'Waarmee kan ik u helpen?'** — now answer aloud: request an appointment and describe your symptoms.",
      expectedOutputs: ["Ik wil een afspraak maken."],
      scoringMode: "rubric",
    });
    const result = checkViolations([], [ex], noTermGroups, [], defaultConvId);
    expect(byRule(result, "speak_aloud_prompt_quotes_non_answer")).toHaveLength(0);
  });

  it("does not flag a genuine 'say it aloud' drill where the quoted phrase IS the answer", () => {
    const ex = makeExercise({
      id: "ex-speak-drill",
      lessonId: "lesson-speak",
      stepType: "production",
      interactionMode: "speak_response",
      prompt: "Now say it aloud: **'Kunt u dat herhalen?'**",
      expectedOutputs: ["Kunt u dat herhalen?"],
      scoringMode: "rubric",
    });
    const result = checkViolations([], [ex], noTermGroups, [], defaultConvId);
    expect(byRule(result, "speak_aloud_prompt_quotes_non_answer")).toHaveLength(0);
  });
});

describe("checkViolations — rule: cloze_answer_does_not_fit_blank", () => {
  // Reproduces the live huisarts-controlled-practice bug: the blank sits where
  // "er" goes, but one accepted answer puts the noun at the end of the sentence
  // so it cannot be produced by filling that blank.
  it("reports a violation for an answer that cannot fill the blank", () => {
    const ex = makeExercise({
      id: "ex-cloze-bad",
      lessonId: "lesson-cloze",
      stepType: "controlled_practice",
      prompt: "Fill in the blank: 'Ik heb _____ al een week last van.' (my back)",
      expectedOutputs: ["Ik heb er al een week last van.", "Ik heb al een week last van mijn rug."],
      scoringMode: "variant",
    });
    const result = checkViolations([], [ex], noTermGroups, [], defaultConvId);
    const filtered = byRule(result, "cloze_answer_does_not_fit_blank");
    expect(filtered).toHaveLength(1);
    expect(filtered[0].exerciseId).toBe("ex-cloze-bad");
    expect(filtered[0].detail).toContain("mijn rug");
  });

  it("does not fire when every accepted answer fits the blank", () => {
    const ex = makeExercise({
      id: "ex-cloze-ok",
      lessonId: "lesson-cloze",
      stepType: "controlled_practice",
      prompt: "Fill in the blank: 'Ik heb _____ al een week last van.'",
      expectedOutputs: ["Ik heb er al een week last van."],
      scoringMode: "variant",
    });
    const result = checkViolations([], [ex], noTermGroups, [], defaultConvId);
    expect(byRule(result, "cloze_answer_does_not_fit_blank")).toHaveLength(0);
  });

  it("does not fire when answers are only the missing word (word-only convention)", () => {
    const ex = makeExercise({
      id: "ex-cloze-word",
      lessonId: "lesson-cloze",
      stepType: "controlled_practice",
      prompt: "Fill in the blank: 'Ik heb _____ al een week last van.'",
      expectedOutputs: ["er"],
      scoringMode: "variant",
    });
    const result = checkViolations([], [ex], noTermGroups, [], defaultConvId);
    expect(byRule(result, "cloze_answer_does_not_fit_blank")).toHaveLength(0);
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

describe("checkViolations — rule: conversation vocab drawn from the lesson", () => {
  const NOT_PRACTISED = "conversation_required_term_not_practiced_in_lesson";
  const MISSING_TERMS = "conversation_missing_required_terms";

  function setup(opts: { convRequiredTerms?: string[]; transferRequiredTerms?: string[]; transferPrompt?: string }) {
    const lesson = makeLesson({ id: "lesson-cv", exerciseIds: ["ex-transfer", "conv-cv"] });
    const transferEx = makeExercise({
      id: "ex-transfer",
      lessonId: "lesson-cv",
      stepType: "transfer",
      prompt: opts.transferPrompt ?? "Schrijf een kort profiel.",
      requiredTerms: opts.transferRequiredTerms ?? ["is afkomstig", "woont"],
    });
    const convEx = makeExercise({
      id: "conv-cv",
      lessonId: "lesson-cv",
      stepType: "conversation",
      prompt: "Vertel over Amara.",
      requiredTerms: opts.convRequiredTerms,
      conversationConfig: { turns: 2, scenario: "You are a Dutch-speaking friend. Ask about Amara." },
    });
    return checkViolations([lesson], [transferEx, convEx], noTermGroups, ["lesson-cv"], defaultConvId);
  }

  it("reports a violation when a conversation requiredTerm appears nowhere else in the lesson", () => {
    const flagged = byRule(setup({ convRequiredTerms: ["is afkomstig", "zwemmen"] }), NOT_PRACTISED);
    expect(flagged).toHaveLength(1);
    expect(flagged[0].detail).toContain("zwemmen");
  });

  it("does not fire when every conversation requiredTerm is practised earlier in the lesson", () => {
    // both terms appear in the transfer step's requiredTerms / prompt
    const result = setup({ convRequiredTerms: ["is afkomstig", "woont"] });
    expect(byRule(result, NOT_PRACTISED)).toHaveLength(0);
    expect(byRule(result, MISSING_TERMS)).toHaveLength(0);
  });

  it("matches multi-word and wildcard ('...') terms against the rest of the lesson", () => {
    const result = setup({
      convRequiredTerms: ["eerst...nu"],
      transferPrompt: "Beschrijf: eerst woonde ze in Senegal, nu woont ze in Utrecht.",
    });
    expect(byRule(result, NOT_PRACTISED)).toHaveLength(0);
  });

  it("reports a violation when the final conversation declares no requiredTerms", () => {
    const flagged = byRule(setup({ convRequiredTerms: undefined }), MISSING_TERMS);
    expect(flagged).toHaveLength(1);
    expect(flagged[0].exerciseId).toBe("conv-cv");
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
  it("flags a lesson with only input, noticing and reflection (no learner output)", () => {
    const lesson = makeLesson({ id: "lesson-no-prod", exerciseIds: ["ex-input", "ex-not", "ex-refl"] });
    const inputEx = makeExercise({ id: "ex-input", lessonId: "lesson-no-prod", stepType: "input", prompt: "Read." });
    const notEx = makeExercise({ id: "ex-not", lessonId: "lesson-no-prod", stepType: "noticing", prompt: "Notice the form." });
    const reflEx = makeExercise({ id: "ex-refl", lessonId: "lesson-no-prod", stepType: "reflection", prompt: "Reflect." });

    const violations = checkViolations([lesson], [inputEx, notEx, reflEx], noTermGroups, [], defaultConvId);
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
    // input, noticing, reflection, feedback are non-productive. production is productive.
    const lesson = makeLesson({ id: "lesson-ratio-bad", exerciseIds: ["ex-inp", "ex-not", "ex-refl", "ex-prod"] });
    const exs = [
      makeExercise({ id: "ex-inp", lessonId: "lesson-ratio-bad", stepType: "input", prompt: "Read." }),
      makeExercise({ id: "ex-not", lessonId: "lesson-ratio-bad", stepType: "noticing", prompt: "Notice." }),
      makeExercise({ id: "ex-refl", lessonId: "lesson-ratio-bad", stepType: "reflection", prompt: "Reflect." }),
      makeExercise({ id: "ex-prod", lessonId: "lesson-ratio-bad", stepType: "production", prompt: "Write." }),
    ];

    const violations = checkViolations([lesson], exs, noTermGroups, [], defaultConvId);
    expect(violations.filter((v) => v.rule === "productive_ratio_below_60pct")).toHaveLength(1);
  });

  it("counts comprehension_task and focus_on_form as productive (learner writes L2 output)", () => {
    // 3 productive (comprehension_task, focus_on_form, production) / 5 total = 60% — passes threshold.
    const lesson = makeLesson({ id: "lesson-ratio-mixed", exerciseIds: ["e1", "e2", "e3", "e4", "e5"] });
    const exs = [
      makeExercise({ id: "e1", lessonId: "lesson-ratio-mixed", stepType: "input", prompt: "Read." }),
      makeExercise({ id: "e2", lessonId: "lesson-ratio-mixed", stepType: "comprehension_task", prompt: "Wie?" }),
      makeExercise({ id: "e3", lessonId: "lesson-ratio-mixed", stepType: "noticing", prompt: "Notice." }),
      makeExercise({ id: "e4", lessonId: "lesson-ratio-mixed", stepType: "focus_on_form", prompt: "Schrijf." }),
      makeExercise({ id: "e5", lessonId: "lesson-ratio-mixed", stepType: "production", prompt: "Write." }),
    ];

    const violations = checkViolations([lesson], exs, noTermGroups, [], defaultConvId);
    expect(violations.filter((v) => v.rule === "productive_ratio_below_60pct")).toHaveLength(0);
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

describe("checkViolations — rule: answer_in_prompt_parentheses", () => {
  it("flags when an expected output appears in parentheses in the prompt", () => {
    const lesson = makeLesson({ id: "lesson-ans-paren", exerciseIds: ["ex-fof"] });
    const ex = makeExercise({
      id: "ex-fof",
      lessonId: "lesson-ans-paren",
      stepType: "focus_on_form",
      prompt: "Schrijf de formele aanspreekvorm: 'Heeft ___ een afspraak?' (u)",
      expectedOutputs: ["u", "heeft u"],
    });

    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId);
    expect(byRule(violations, "answer_in_prompt_parentheses")).toHaveLength(1);
  });

  it("is case-insensitive", () => {
    const lesson = makeLesson({ id: "lesson-ans-case", exerciseIds: ["ex-cp"] });
    const ex = makeExercise({
      id: "ex-cp",
      lessonId: "lesson-ans-case",
      stepType: "controlled_practice",
      prompt: "Vul in: 'Ik ___ naar huis.' (ZOU)",
      expectedOutputs: ["zou"],
    });

    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId);
    expect(byRule(violations, "answer_in_prompt_parentheses")).toHaveLength(1);
  });

  it("flags slash-separated parenthetical where a token matches an output", () => {
    const lesson = makeLesson({ id: "lesson-ans-slash", exerciseIds: ["ex-fof3"] });
    const ex = makeExercise({
      id: "ex-fof3",
      lessonId: "lesson-ans-slash",
      stepType: "focus_on_form",
      prompt: "Schrijf de twee locaties: 'Op maandag ___ en op woensdag ___.' (kantoor/thuis)",
      expectedOutputs: ["op kantoor", "thuis", "kantoor"],
    });

    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId);
    expect(byRule(violations, "answer_in_prompt_parentheses")).toHaveLength(1);
  });

  it("flags comma-separated parenthetical where a token matches an output", () => {
    const lesson = makeLesson({ id: "lesson-ans-comma", exerciseIds: ["ex-fof4"] });
    const ex = makeExercise({
      id: "ex-fof4",
      lessonId: "lesson-ans-comma",
      stepType: "controlled_practice",
      prompt: "Kies het juiste woord: 'Ik ___ naar huis.' (ga, kom)",
      expectedOutputs: ["ga"],
    });

    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId);
    expect(byRule(violations, "answer_in_prompt_parentheses")).toHaveLength(1);
  });

  it("does not flag a lemma/infinitive hint for a conjugated answer", () => {
    const lesson = makeLesson({ id: "lesson-ans-lemma", exerciseIds: ["ex-cp2"] });
    const ex = makeExercise({
      id: "ex-cp2",
      lessonId: "lesson-ans-lemma",
      stepType: "controlled_practice",
      prompt: "Vul in: 'Woensdag ___ ik thuis.' (werken)",
      expectedOutputs: ["werk"],
    });

    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId);
    expect(byRule(violations, "answer_in_prompt_parentheses")).toHaveLength(0);
  });

  it("does not flag parenthetical notes that are not the answer", () => {
    const lesson = makeLesson({ id: "lesson-ans-ok", exerciseIds: ["ex-fof2"] });
    const ex = makeExercise({
      id: "ex-fof2",
      lessonId: "lesson-ans-ok",
      stepType: "focus_on_form",
      prompt: "Vul in (gebruik de formele vorm): 'Heeft ___ een afspraak?'",
      expectedOutputs: ["u"],
    });

    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId);
    expect(byRule(violations, "answer_in_prompt_parentheses")).toHaveLength(0);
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

describe("checkViolations — rule: b1_isolated_vocabulary (lesson-level)", () => {
  it("flags a B1 lesson whose exercises collectively have no A1/A2 anchor", () => {
    const lesson = makeLesson({ id: "lesson-b1-x", exerciseIds: ["ex-b1"], cefrBand: "B1 Bridge" });
    const ex = makeExercise({ id: "ex-b1", lessonId: "lesson-b1-x", stepType: "production", prompt: "Use the word.", targetItemIds: ["item-b1"] });
    const items = [makeItem("item-b1", "B1")];

    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId, items);
    expect(violations.filter((v) => v.rule === "b1_isolated_vocabulary")).toHaveLength(1);
  });

  it("does not flag when the same exercise carries an A2 anchor", () => {
    const lesson = makeLesson({ id: "lesson-b1-y", exerciseIds: ["ex-mixed"], cefrBand: "B1 Bridge" });
    const ex = makeExercise({
      id: "ex-mixed", lessonId: "lesson-b1-y", stepType: "production",
      prompt: "Use the words.", targetItemIds: ["item-b1", "item-a2"],
    });
    const items = [makeItem("item-b1", "B1"), makeItem("item-a2", "A2")];

    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId, items);
    expect(violations.filter((v) => v.rule === "b1_isolated_vocabulary")).toHaveLength(0);
  });

  it("does not flag when an anchor appears in a different exercise of the lesson", () => {
    // Scaffolding can happen across exercises (e.g. anchor surfaces in input,
    // B1 production builds on it). Lesson-level check should accept this.
    const lesson = makeLesson({ id: "lesson-b1-spread", exerciseIds: ["ex-input", "ex-prod"], cefrBand: "B1 Bridge" });
    const exInput = makeExercise({
      id: "ex-input", lessonId: "lesson-b1-spread", stepType: "input",
      prompt: "Read.", targetItemIds: ["item-a1"], passageText: "Een tekst.",
    });
    const exProd = makeExercise({
      id: "ex-prod", lessonId: "lesson-b1-spread", stepType: "production",
      prompt: "Use the new word.", targetItemIds: ["item-b1"],
    });
    const items = [makeItem("item-a1", "A1"), makeItem("item-b1", "B1")];

    const violations = checkViolations([lesson], [exInput, exProd], noTermGroups, [], defaultConvId, items);
    expect(violations.filter((v) => v.rule === "b1_isolated_vocabulary")).toHaveLength(0);
  });

  it("does not apply to non-B1-Bridge lessons", () => {
    const lesson = makeLesson({ id: "lesson-a1-z", exerciseIds: ["ex-a1"], cefrBand: "A1 Review" });
    const ex = makeExercise({ id: "ex-a1", lessonId: "lesson-a1-z", stepType: "production", prompt: "Write.", targetItemIds: ["item-b1"] });
    const items = [makeItem("item-b1", "B1")];

    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId, items);
    expect(violations.filter((v) => v.rule === "b1_isolated_vocabulary")).toHaveLength(0);
  });

  it("fires at most once per lesson (no per-exercise cascade)", () => {
    const lesson = makeLesson({ id: "lesson-b1-many", exerciseIds: ["e1", "e2", "e3"], cefrBand: "B1 Bridge" });
    const exs = ["e1", "e2", "e3"].map((id) =>
      makeExercise({ id, lessonId: "lesson-b1-many", stepType: "production", prompt: "P", targetItemIds: ["item-b1"] }),
    );
    const items = [makeItem("item-b1", "B1")];

    const violations = checkViolations([lesson], exs, noTermGroups, [], defaultConvId, items);
    expect(violations.filter((v) => v.rule === "b1_isolated_vocabulary")).toHaveLength(1);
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

// ---------------------------------------------------------------------------
// Rule 4.3: conversation_turns_too_few_for_register_switch
// Reproduces the live-testing bug on conv-bridge-register (CLAUDE.md test-first).
// ---------------------------------------------------------------------------

describe("checkViolations — rule: conversation_turns_too_few_for_register_switch", () => {
  it("flags a conversation with a register switch and only 2 turns", () => {
    const lesson = makeLesson({ id: "lesson-reg", exerciseIds: ["conv-reg"] });
    const ex = makeExercise({
      id: "conv-reg", lessonId: "lesson-reg", stepType: "conversation",
      prompt: "Begin formeel met 'u', schakel over naar informeel. Twee korte gesprekjes.",
      requiredTerms: ["u", "kun je"],
      conversationConfig: {
        turns: 2,
        scenario: "First scenario: formal with the gemeente. Then switch: informal with a friend.",
      },
    });
    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId);
    expect(byRule(violations, "conversation_turns_too_few_for_register_switch")).toHaveLength(1);
  });

  it("does not flag a register-switch conversation that budgets 4 turns", () => {
    const lesson = makeLesson({ id: "lesson-reg-ok", exerciseIds: ["conv-ok"] });
    const ex = makeExercise({
      id: "conv-ok", lessonId: "lesson-reg-ok", stepType: "conversation",
      prompt: "Twee gesprekjes: eerst formeel, dan informeel.",
      requiredTerms: ["u", "kun je"],
      conversationConfig: {
        turns: 4,
        scenario: "First half: formal. Then switch to informal.",
      },
    });
    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId);
    expect(byRule(violations, "conversation_turns_too_few_for_register_switch")).toHaveLength(0);
  });

  it("does not flag a single-scenario conversation with 2 turns", () => {
    const lesson = makeLesson({ id: "lesson-single", exerciseIds: ["conv-single"] });
    const ex = makeExercise({
      id: "conv-single", lessonId: "lesson-single", stepType: "conversation",
      prompt: "Bestel een koffie bij de balie.",
      requiredTerms: ["graag"],
      conversationConfig: {
        turns: 2,
        scenario: "You are a barista. The learner orders a drink.",
      },
    });
    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId);
    expect(byRule(violations, "conversation_turns_too_few_for_register_switch")).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// Rule conv-role-1: conversation_scenario_missing_tutor_role
// Rule conv-role-2: conversation_scenario_learner_instruction_in_tutor_prompt
//
// Scenarios must tell the tutor who it is playing. Without "You are the/a/an [role]"
// the model reads learner-action phrases as its own actions and opens as the wrong
// character (the bug seen on the GP lesson where the tutor opened with the patient's
// symptom description instead of the receptionist's greeting).
// ---------------------------------------------------------------------------

describe("checkViolations — rule: conversation_scenario_missing_tutor_role", () => {
  function makeConvLesson(id: string, scenario: string, turns = 2) {
    const lesson = makeLesson({ id, exerciseIds: [`${id}-conv`] });
    const ex = makeExercise({
      id: `${id}-conv`, lessonId: id, stepType: "conversation",
      conversationConfig: { turns, scenario },
    });
    return { lesson, ex };
  }

  it("flags a scenario written from the learner's calling perspective (no role declared)", () => {
    const { lesson, ex } = makeConvLesson("l1",
      "You called the GP surgery and described a simple symptom. The receptionist asks follow-up questions."
    );
    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId);
    expect(byRule(violations, "conversation_scenario_missing_tutor_role")).toHaveLength(1);
  });

  it("flags a scenario placing the tutor at a location without a role", () => {
    const { lesson, ex } = makeConvLesson("l2",
      "You are at the company borrel. Your Dutch colleague chats about your first week."
    );
    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId);
    expect(byRule(violations, "conversation_scenario_missing_tutor_role")).toHaveLength(1);
  });

  it("flags a scenario with 'You phoned' (learner placed as caller)", () => {
    const { lesson, ex } = makeConvLesson("l3",
      "You phoned to discuss blood test results. The receptionist confirms and proposes a slot."
    );
    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId);
    expect(byRule(violations, "conversation_scenario_missing_tutor_role")).toHaveLength(1);
  });

  it("does not flag a scenario that starts with an explicit role for the tutor", () => {
    const { lesson, ex } = makeConvLesson("l4",
      "You are the receptionist at a GP surgery. The learner has called to report a symptom. Ask follow-up questions."
    );
    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId);
    expect(byRule(violations, "conversation_scenario_missing_tutor_role")).toHaveLength(0);
  });

  it("does not flag a scenario using 'You are a [role]'", () => {
    const { lesson, ex } = makeConvLesson("l5",
      "You are a friendly Dutch barista. The learner is ordering a coffee. Be welcoming."
    );
    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId);
    expect(byRule(violations, "conversation_scenario_missing_tutor_role")).toHaveLength(0);
  });
});

describe("checkViolations — rule: conversation_scenario_learner_instruction_in_tutor_prompt", () => {
  function makeConvLesson(id: string, scenario: string) {
    const lesson = makeLesson({ id, exerciseIds: [`${id}-conv`] });
    const ex = makeExercise({
      id: `${id}-conv`, lessonId: id, stepType: "conversation",
      conversationConfig: { turns: 3, scenario },
    });
    return { lesson, ex };
  }

  it("flags 'Respond in Dutch' in the scenario", () => {
    const { lesson, ex } = makeConvLesson("li1",
      "You are a Dutch colleague. Chat about the weekend. Respond in Dutch using informal register."
    );
    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId);
    expect(byRule(violations, "conversation_scenario_learner_instruction_in_tutor_prompt")).toHaveLength(1);
  });

  it("flags 'Respond in B1 Dutch' in the scenario", () => {
    const { lesson, ex } = makeConvLesson("li2",
      "You are the receptionist. Confirm the appointment. Respond in B1 Dutch using 'u'."
    );
    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId);
    expect(byRule(violations, "conversation_scenario_learner_instruction_in_tutor_prompt")).toHaveLength(1);
  });

  it("does not flag a scenario with no learner-directed instructions", () => {
    const { lesson, ex } = makeConvLesson("li3",
      "You are the receptionist at a GP surgery. The learner has called. Ask how you can help and note their symptom."
    );
    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId);
    expect(byRule(violations, "conversation_scenario_learner_instruction_in_tutor_prompt")).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// Rule conv-role-3: conversation_missing_opening_instruction
//
// Every conversation exercise must provide openingInstruction so the tutor
// knows exactly how to open — preventing multi-question first turns.
// ---------------------------------------------------------------------------

describe("checkViolations — rule: conversation_missing_opening_instruction", () => {
  it("flags a conversation exercise with no openingInstruction", () => {
    const lesson = makeLesson({ id: "l-no-opening", exerciseIds: ["conv-no-opening"] });
    const ex = makeExercise({
      id: "conv-no-opening", lessonId: "l-no-opening", stepType: "conversation",
      conversationConfig: {
        turns: 3,
        scenario: "You are the receptionist at a GP surgery. The learner has called to report a symptom.",
      },
    });
    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId);
    expect(byRule(violations, "conversation_missing_opening_instruction")).toHaveLength(1);
  });

  it("flags a conversation exercise with an empty openingInstruction", () => {
    const lesson = makeLesson({ id: "l-empty-opening", exerciseIds: ["conv-empty-opening"] });
    const ex = makeExercise({
      id: "conv-empty-opening", lessonId: "l-empty-opening", stepType: "conversation",
      conversationConfig: {
        turns: 3,
        scenario: "You are the receptionist at a GP surgery. The learner has called to report a symptom.",
        openingInstruction: "   ",
      },
    });
    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId);
    expect(byRule(violations, "conversation_missing_opening_instruction")).toHaveLength(1);
  });

  it("does not flag a conversation exercise with a populated openingInstruction", () => {
    const lesson = makeLesson({ id: "l-has-opening", exerciseIds: ["conv-has-opening"] });
    const ex = makeExercise({
      id: "conv-has-opening", lessonId: "l-has-opening", stepType: "conversation",
      conversationConfig: {
        turns: 3,
        scenario: "You are the receptionist at a GP surgery. The learner has called to report a symptom.",
        openingInstruction: "Open with 'Goedemorgen, waarmee kan ik u helpen?' or similar.",
      },
    });
    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId);
    expect(byRule(violations, "conversation_missing_opening_instruction")).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// classroom_language genre rules
// ---------------------------------------------------------------------------

describe("instruct step in standard lesson (now allowed)", () => {
  it("does not flag an instruct exercise in a standard-genre lesson", () => {
    const lesson = makeLesson({ id: "lesson-std-instruct", exerciseIds: ["ex-instruct"] });
    const card: InstructCard = { body: "goedemorgen means good morning" };
    const ex = makeExercise({
      id: "ex-instruct", lessonId: "lesson-std-instruct", stepType: "instruct",
      instructCards: [card],
    });
    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId);
    // instruct is valid in any lesson genre — no rule fires for this
    expect(byRule(violations, "instruct_step_in_standard_lesson")).toHaveLength(0);
  });
});

describe("checkViolations — rule: classroom_language_missing_instruct_step", () => {
  it("flags a classroom_language lesson with no instruct exercise", () => {
    const lesson = makeLesson({ id: "lesson-cl-noinst", exerciseIds: ["ex-noticing"], lessonGenre: "classroom_language" });
    const ex = makeExercise({ id: "ex-noticing", lessonId: "lesson-cl-noinst", stepType: "noticing", prompt: "Notice this." });
    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId);
    expect(byRule(violations, "classroom_language_missing_instruct_step")).toHaveLength(1);
  });

  it("does not flag when classroom_language lesson has an instruct exercise with cards", () => {
    const lesson = makeLesson({ id: "lesson-cl-ok", exerciseIds: ["ex-inst"], lessonGenre: "classroom_language" });
    const card: InstructCard = { title: "schrijven", body: "to write" };
    const ex = makeExercise({
      id: "ex-inst", lessonId: "lesson-cl-ok", stepType: "instruct",
      instructCards: [card],
    });
    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId);
    expect(byRule(violations, "classroom_language_missing_instruct_step")).toHaveLength(0);
    expect(byRule(violations, "instruct_exercise_missing_cards")).toHaveLength(0);
  });
});

describe("checkViolations — rule: instruct_exercise_missing_cards", () => {
  it("flags an instruct exercise with no instructCards", () => {
    const lesson = makeLesson({ id: "lesson-cl-nocards", exerciseIds: ["ex-inst"], lessonGenre: "classroom_language" });
    const ex = makeExercise({
      id: "ex-inst", lessonId: "lesson-cl-nocards", stepType: "instruct",
      // no instructCards
    });
    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId);
    expect(byRule(violations, "instruct_exercise_missing_cards")).toHaveLength(1);
  });

  it("flags an instruct exercise with an empty instructCards array", () => {
    const lesson = makeLesson({ id: "lesson-cl-emptycards", exerciseIds: ["ex-inst"], lessonGenre: "classroom_language" });
    const ex = makeExercise({
      id: "ex-inst", lessonId: "lesson-cl-emptycards", stepType: "instruct",
      instructCards: [],
    });
    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId);
    expect(byRule(violations, "instruct_exercise_missing_cards")).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// SLA noticing rules
// ---------------------------------------------------------------------------

describe("checkViolations — rule: noticing_tap_prompt_missing_text_reference", () => {
  function makeNoticingLesson(promptText: string, phoneIpa?: string) {
    const lesson = makeLesson({ id: "lesson-ntap", exerciseIds: ["ex-inp", "ex-not"] });
    const inputEx = makeExercise({
      id: "ex-inp", lessonId: "lesson-ntap", stepType: "input",
      prompt: "Lees de tekst.",
      passageText: "Ik vind dat dit leuk is. Naar mijn mening ook. Volgens mij wel.",
    });
    const notEx = makeExercise({
      id: "ex-not", lessonId: "lesson-ntap", stepType: "noticing",
      interactionMode: "tap_sound_match",
      prompt: promptText,
      soundCuePhonemeIpa: phoneIpa,
      displayTokens: ["Ik vind dat", "Ik denk dat", "Naar mijn mening", "Volgens mij"],
      correctTokens: ["Ik vind dat", "Naar mijn mening", "Volgens mij"],
      expectedOutputs: ["Ik vind dat", "Naar mijn mening", "Volgens mij"],
    });
    return { lesson, exercises: [inputEx, notEx] };
  }

  it("flags a tap noticing prompt with no text-reference directive", () => {
    const { lesson, exercises } = makeNoticingLesson(
      "Tik de uitdrukkingen aan die gebruikt worden om een mening te introduceren.",
    );
    const violations = checkViolations([lesson], exercises, noTermGroups, [], defaultConvId);
    expect(byRule(violations, "noticing_tap_prompt_missing_text_reference")).toHaveLength(1);
    expect(byRule(violations, "noticing_tap_prompt_missing_text_reference")[0].exerciseId).toBe("ex-not");
  });

  it("does not flag a prompt containing 'Lees opnieuw'", () => {
    const { lesson, exercises } = makeNoticingLesson(
      "Lees de tekst opnieuw. Tik elke opiniefrase aan.",
    );
    const violations = checkViolations([lesson], exercises, noTermGroups, [], defaultConvId);
    expect(byRule(violations, "noticing_tap_prompt_missing_text_reference")).toHaveLength(0);
  });

  it("does not flag a prompt containing 'Zoek in het gesprek'", () => {
    const { lesson, exercises } = makeNoticingLesson(
      "Zoek in het gesprek: welke uitdrukkingen introduceert Ravi zijn mening mee?",
    );
    const violations = checkViolations([lesson], exercises, noTermGroups, [], defaultConvId);
    expect(byRule(violations, "noticing_tap_prompt_missing_text_reference")).toHaveLength(0);
  });

  it("does not flag a phoneme exercise even when the prompt has no text-reference directive", () => {
    const { lesson, exercises } = makeNoticingLesson(
      "Listen to the sound, then tap every word that contains it.",
      "ɣ",
    );
    const violations = checkViolations([lesson], exercises, noTermGroups, [], defaultConvId);
    expect(byRule(violations, "noticing_tap_prompt_missing_text_reference")).toHaveLength(0);
  });
});

describe("checkViolations — rule: noticing_tap_multiword_distractor_in_passage", () => {
  const passageText = "Ik vind dat Nederlandse winkels te vroeg sluiten. Mensen die werken tot 18:00 hebben er last van.";

  function makePassageNoticing(displayTokens: string[], correctTokens: string[]) {
    const lesson = makeLesson({ id: "lesson-dist", exerciseIds: ["ex-inp", "ex-not"] });
    const inputEx = makeExercise({
      id: "ex-inp", lessonId: "lesson-dist", stepType: "input",
      prompt: "Lees de tekst.", passageText,
    });
    const notEx = makeExercise({
      id: "ex-not", lessonId: "lesson-dist", stepType: "noticing",
      interactionMode: "tap_sound_match",
      prompt: "Lees de tekst opnieuw. Tik elke opiniefrase aan.",
      displayTokens,
      correctTokens,
      expectedOutputs: correctTokens,
    });
    return { lesson, exercises: [inputEx, notEx] };
  }

  it("flags a multi-word distractor that appears verbatim in the passage", () => {
    const { lesson, exercises } = makePassageNoticing(
      ["Ik vind dat", "Ik denk dat", "Mensen die werken"],
      ["Ik vind dat"],
    );
    const violations = checkViolations([lesson], exercises, noTermGroups, [], defaultConvId);
    const matches = byRule(violations, "noticing_tap_multiword_distractor_in_passage");
    expect(matches).toHaveLength(1);
    expect(matches[0].detail).toContain("mensen die werken");
  });

  it("does not flag a single-word distractor that appears in the passage", () => {
    // "winkels" appears in the passage but single-word distractors are exempt
    const { lesson, exercises } = makePassageNoticing(
      ["Ik vind dat", "Ik denk dat", "winkels"],
      ["Ik vind dat"],
    );
    const violations = checkViolations([lesson], exercises, noTermGroups, [], defaultConvId);
    expect(byRule(violations, "noticing_tap_multiword_distractor_in_passage")).toHaveLength(0);
  });

  it("does not flag a multi-word distractor that is NOT in the passage", () => {
    const { lesson, exercises } = makePassageNoticing(
      ["Ik vind dat", "Ik denk dat", "Wat mij betreft"],
      ["Ik vind dat"],
    );
    const violations = checkViolations([lesson], exercises, noTermGroups, [], defaultConvId);
    expect(byRule(violations, "noticing_tap_multiword_distractor_in_passage")).toHaveLength(0);
  });

  it("does not flag phoneme exercises even when displayTokens appear in the passage", () => {
    const lesson = makeLesson({ id: "lesson-phone", exerciseIds: ["ex-inp", "ex-not"] });
    const inputEx = makeExercise({
      id: "ex-inp", lessonId: "lesson-phone", stepType: "input",
      prompt: "Listen.", passageText: "goedemorgen hoe gaat het met u",
    });
    const notEx = makeExercise({
      id: "ex-not", lessonId: "lesson-phone", stepType: "noticing",
      interactionMode: "tap_sound_match",
      prompt: "Listen to the sound, then tap every word that contains it.",
      soundCuePhonemeIpa: "ɣ",
      displayTokens: ["goedemorgen", "hoe gaat", "het met"],
      correctTokens: ["goedemorgen", "hoe gaat"],
      expectedOutputs: ["goedemorgen", "hoe gaat"],
    });
    const violations = checkViolations([lesson], [inputEx, notEx], noTermGroups, [], defaultConvId);
    expect(byRule(violations, "noticing_tap_multiword_distractor_in_passage")).toHaveLength(0);
  });

  it("flags multiple violating distractors in the same exercise", () => {
    const { lesson, exercises } = makePassageNoticing(
      ["Ik vind dat", "Mensen die werken", "te vroeg sluiten"],
      ["Ik vind dat"],
    );
    const violations = checkViolations([lesson], exercises, noTermGroups, [], defaultConvId);
    expect(byRule(violations, "noticing_tap_multiword_distractor_in_passage").length).toBeGreaterThanOrEqual(2);
  });
});

// ---------------------------------------------------------------------------
// scenario_attempt genre rules
// ---------------------------------------------------------------------------

function makeScenarioLesson(overrides: Partial<Lesson> & { id: string }): Lesson {
  return makeLesson({ ...overrides, lessonGenre: "scenario_attempt" });
}

function makeFullScenarioExercises(lessonId: string): Exercise[] {
  const card: InstructCard = { title: "De situatie", body: "Situation description." };
  return [
    makeExercise({ id: `${lessonId}-instruct`, lessonId, stepType: "instruct", instructCards: [card], prompt: "Read the situation." }),
    makeExercise({ id: `${lessonId}-production`, lessonId, stepType: "production", prompt: "Respond in Dutch." }),
    makeExercise({ id: `${lessonId}-feedback`, lessonId, stepType: "feedback", prompt: "Feedback." }),
    makeExercise({ id: `${lessonId}-fof`, lessonId, stepType: "focus_on_form", prompt: "Practise the form." }),
    makeExercise({ id: `${lessonId}-cp`, lessonId, stepType: "controlled_practice", prompt: "Complete the sentence." }),
    makeExercise({ id: `${lessonId}-transfer`, lessonId, stepType: "transfer", prompt: "Apply in new context.", requiredTerms: ["wennen"] }),
    makeExercise({ id: `${lessonId}-speaking`, lessonId, stepType: "production", interactionMode: "speak_response", prompt: "Say it aloud." }),
    makeExercise({ id: `${lessonId}-conv`, lessonId, stepType: "conversation", prompt: "Continue the conversation.", conversationConfig: { turns: 4, scenario: "Chat scenario." } }),
    makeExercise({ id: `${lessonId}-reflection`, lessonId, stepType: "reflection", prompt: "Reflect on the scenario." }),
  ];
}

describe("checkViolations — scenario_attempt: well-formed lesson passes", () => {
  it("returns no scenario-specific violations for a complete, correct scenario lesson", () => {
    const lessonId = "lesson-scenario-ok";
    const lesson = makeScenarioLesson({ id: lessonId, exerciseIds: makeFullScenarioExercises(lessonId).map((e) => e.id) });
    const exs = makeFullScenarioExercises(lessonId);
    const violations = checkViolations([lesson], exs, noTermGroups, [], defaultConvId);
    const scenarioRules = [
      "scenario_attempt_missing_required_step",
      "scenario_attempt_forbidden_step",
      "instruct_exercise_missing_cards",
      "scenario_attempt_feedback_before_production",
      "scenario_attempt_step_order_violation",
    ];
    for (const rule of scenarioRules) {
      expect(byRule(violations, rule)).toHaveLength(0);
    }
  });

  it("does NOT apply standard rules (productive_ratio, step_order_violation) to scenario lessons", () => {
    const lessonId = "lesson-scenario-nostd";
    const lesson = makeScenarioLesson({ id: lessonId, exerciseIds: makeFullScenarioExercises(lessonId).map((e) => e.id) });
    const exs = makeFullScenarioExercises(lessonId);
    const violations = checkViolations([lesson], exs, noTermGroups, [], defaultConvId);
    expect(byRule(violations, "productive_ratio_below_60pct")).toHaveLength(0);
    expect(byRule(violations, "production_without_feedback_step")).toHaveLength(0);
    expect(byRule(violations, "step_order_violation")).toHaveLength(0);
  });
});

describe("checkViolations — rule: scenario_attempt_missing_required_step", () => {
  it("flags missing instruct step", () => {
    const lessonId = "lesson-s-no-instruct";
    const exs = makeFullScenarioExercises(lessonId).filter((e) => e.stepType !== "instruct");
    const lesson = makeScenarioLesson({ id: lessonId, exerciseIds: exs.map((e) => e.id) });
    const violations = checkViolations([lesson], exs, noTermGroups, [], defaultConvId);
    const missing = byRule(violations, "scenario_attempt_missing_required_step");
    expect(missing.some((v) => v.detail.includes('"instruct"'))).toBe(true);
  });

  it("flags missing feedback step", () => {
    const lessonId = "lesson-s-no-feedback";
    const exs = makeFullScenarioExercises(lessonId).filter((e) => e.stepType !== "feedback");
    const lesson = makeScenarioLesson({ id: lessonId, exerciseIds: exs.map((e) => e.id) });
    const violations = checkViolations([lesson], exs, noTermGroups, [], defaultConvId);
    const missing = byRule(violations, "scenario_attempt_missing_required_step");
    expect(missing.some((v) => v.detail.includes('"feedback"'))).toBe(true);
  });

  it("flags missing reflection step", () => {
    const lessonId = "lesson-s-no-refl";
    const exs = makeFullScenarioExercises(lessonId).filter((e) => e.stepType !== "reflection");
    const lesson = makeScenarioLesson({ id: lessonId, exerciseIds: exs.map((e) => e.id) });
    const violations = checkViolations([lesson], exs, noTermGroups, [], defaultConvId);
    const missing = byRule(violations, "scenario_attempt_missing_required_step");
    expect(missing.some((v) => v.detail.includes('"reflection"'))).toBe(true);
  });
});

describe("checkViolations — rule: scenario_attempt_forbidden_step", () => {
  it("flags an input step in a scenario_attempt lesson", () => {
    const lessonId = "lesson-s-has-input";
    const exs = [
      ...makeFullScenarioExercises(lessonId),
      makeExercise({ id: `${lessonId}-input`, lessonId, stepType: "input", prompt: "Read.", passageText: "Text." }),
    ];
    const lesson = makeScenarioLesson({ id: lessonId, exerciseIds: exs.map((e) => e.id) });
    const violations = checkViolations([lesson], exs, noTermGroups, [], defaultConvId);
    expect(byRule(violations, "scenario_attempt_forbidden_step").some((v) => v.detail.includes('"input"'))).toBe(true);
  });

  it("flags a comprehension_task step in a scenario_attempt lesson", () => {
    const lessonId = "lesson-s-has-comp";
    const exs = [
      ...makeFullScenarioExercises(lessonId),
      makeExercise({ id: `${lessonId}-comp`, lessonId, stepType: "comprehension_task", prompt: "What happened?" }),
    ];
    const lesson = makeScenarioLesson({ id: lessonId, exerciseIds: exs.map((e) => e.id) });
    const violations = checkViolations([lesson], exs, noTermGroups, [], defaultConvId);
    expect(byRule(violations, "scenario_attempt_forbidden_step").some((v) => v.detail.includes('"comprehension_task"'))).toBe(true);
  });
});

describe("checkViolations — rule: scenario_attempt_feedback_before_production", () => {
  it("flags feedback appearing before production in the exercise list", () => {
    const lessonId = "lesson-s-fb-first";
    const card: InstructCard = { body: "Situation." };
    const exs: Exercise[] = [
      makeExercise({ id: `${lessonId}-instruct`, lessonId, stepType: "instruct", instructCards: [card], prompt: "Situation." }),
      makeExercise({ id: `${lessonId}-feedback`, lessonId, stepType: "feedback", prompt: "Feedback." }),
      makeExercise({ id: `${lessonId}-production`, lessonId, stepType: "production", prompt: "Respond." }),
      makeExercise({ id: `${lessonId}-fof`, lessonId, stepType: "focus_on_form", prompt: "Form." }),
      makeExercise({ id: `${lessonId}-cp`, lessonId, stepType: "controlled_practice", prompt: "Practice." }),
      makeExercise({ id: `${lessonId}-transfer`, lessonId, stepType: "transfer", prompt: "Transfer.", requiredTerms: ["wennen"] }),
      makeExercise({ id: `${lessonId}-reflection`, lessonId, stepType: "reflection", prompt: "Reflect." }),
    ];
    const lesson = makeScenarioLesson({ id: lessonId, exerciseIds: exs.map((e) => e.id) });
    const violations = checkViolations([lesson], exs, noTermGroups, [], defaultConvId);
    expect(byRule(violations, "scenario_attempt_feedback_before_production")).toHaveLength(1);
  });
});

describe("checkViolations — rule: instruct_exercise_missing_cards (scenario_attempt)", () => {
  it("flags an instruct exercise with no cards in a scenario_attempt lesson", () => {
    const lessonId = "lesson-s-nocards";
    const exs = makeFullScenarioExercises(lessonId).map((e) =>
      e.stepType === "instruct" ? { ...e, instructCards: undefined } : e
    );
    const lesson = makeScenarioLesson({ id: lessonId, exerciseIds: exs.map((e) => e.id) });
    const violations = checkViolations([lesson], exs, noTermGroups, [], defaultConvId);
    expect(byRule(violations, "instruct_exercise_missing_cards")).toHaveLength(1);
  });
});

describe("checkViolations — scenario_attempt: real lessons in initialState pass", () => {
  it("borrel scenario lesson passes all scenario validator rules", async () => {
    const { initialState } = await import("@/lib/data");
    const scenarioLessons = initialState.lessons.filter((l) => l.lessonGenre === "scenario_attempt");
    expect(scenarioLessons.length).toBeGreaterThan(0);
    const violations = checkViolations(
      scenarioLessons,
      initialState.exercises,
      noTermGroups,
      [],
      defaultConvId,
    );
    const scenarioRules = [
      "scenario_attempt_missing_required_step",
      "scenario_attempt_forbidden_step",
      "instruct_exercise_missing_cards",
      "scenario_attempt_feedback_before_production",
      "scenario_attempt_step_order_violation",
    ];
    for (const rule of scenarioRules) {
      expect(byRule(violations, rule)).toHaveLength(0);
    }
  });
});

// ---------------------------------------------------------------------------
// Rule skill-1: unknown_skill_id
// ---------------------------------------------------------------------------

function makeSkill(id: string): Skill {
  return {
    id,
    languageId: DEFAULT_LANGUAGE_ID,
    label: `Skill ${id}`,
    category: "grammar",
    cefrBand: "A1 Review",
    description: "Test skill.",
    examples: ["Example."],
    prerequisites: [],
    version: 1,
  };
}

describe("checkViolations — rule: unknown_skill_id", () => {
  it("flags an exercise with a skillId not in the skills registry", () => {
    const lesson = makeLesson({ id: "lesson-bad-skill", exerciseIds: ["ex-skill"] });
    const ex = makeExercise({
      id: "ex-skill",
      lessonId: "lesson-bad-skill",
      stepType: "production",
      prompt: "Write.",
      skillId: "nl.grammar.does_not_exist",
    });
    const knownSkills = [makeSkill("nl.grammar.word_order.v2_main_clause")];
    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId, [], [], knownSkills);
    expect(byRule(violations, "unknown_skill_id")).toHaveLength(1);
    expect(byRule(violations, "unknown_skill_id")[0].detail).toContain("nl.grammar.does_not_exist");
  });

  it("flags an exercise with an unknown secondarySkillId", () => {
    const lesson = makeLesson({ id: "lesson-bad-secondary", exerciseIds: ["ex-sec"] });
    const ex = makeExercise({
      id: "ex-sec",
      lessonId: "lesson-bad-secondary",
      stepType: "focus_on_form",
      prompt: "Practise.",
      skillId: "nl.grammar.word_order.v2_main_clause",
      secondarySkillIds: ["nl.grammar.nonexistent_secondary"],
    });
    const knownSkills = [makeSkill("nl.grammar.word_order.v2_main_clause")];
    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId, [], [], knownSkills);
    expect(byRule(violations, "unknown_skill_id")).toHaveLength(1);
    expect(byRule(violations, "unknown_skill_id")[0].detail).toContain("nl.grammar.nonexistent_secondary");
  });

  it("does not flag an exercise with no skillId", () => {
    const lesson = makeLesson({ id: "lesson-no-skill", exerciseIds: ["ex-noskill"] });
    const ex = makeExercise({
      id: "ex-noskill",
      lessonId: "lesson-no-skill",
      stepType: "production",
      prompt: "Write.",
      // no skillId
    });
    const knownSkills = [makeSkill("nl.grammar.word_order.v2_main_clause")];
    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId, [], [], knownSkills);
    expect(byRule(violations, "unknown_skill_id")).toHaveLength(0);
  });

  it("does not flag an exercise with a valid skillId and secondarySkillIds", () => {
    const lesson = makeLesson({ id: "lesson-good-skill", exerciseIds: ["ex-goodskill"] });
    const ex = makeExercise({
      id: "ex-goodskill",
      lessonId: "lesson-good-skill",
      stepType: "focus_on_form",
      prompt: "Practise.",
      skillId: "nl.grammar.word_order.v2_main_clause",
      secondarySkillIds: ["nl.grammar.modal_verbs"],
    });
    const knownSkills = [
      makeSkill("nl.grammar.word_order.v2_main_clause"),
      makeSkill("nl.grammar.modal_verbs"),
    ];
    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId, [], [], knownSkills);
    expect(byRule(violations, "unknown_skill_id")).toHaveLength(0);
  });

  it("does not run skill check when no skills are passed (empty registry)", () => {
    const lesson = makeLesson({ id: "lesson-skip-skill", exerciseIds: ["ex-skip"] });
    const ex = makeExercise({
      id: "ex-skip",
      lessonId: "lesson-skip-skill",
      stepType: "production",
      prompt: "Write.",
      skillId: "nl.grammar.some_unknown_skill",
    });
    // no skills passed → check is skipped
    const violations = checkViolations([lesson], [ex], noTermGroups, [], defaultConvId, [], [], []);
    expect(byRule(violations, "unknown_skill_id")).toHaveLength(0);
  });

  it("real initialState exercises pass the skill check against the real skills registry", async () => {
    const { initialState } = await import("@/lib/data");
    const violations = checkViolations(
      initialState.lessons,
      initialState.exercises,
      noTermGroups,
      [],
      defaultConvId,
      [],
      [],
      initialState.skills,
    );
    expect(byRule(violations, "unknown_skill_id")).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// Misconception targetSkillId validation
// ---------------------------------------------------------------------------

describe("misconception targetSkillId integrity", () => {
  it("all misconception targetSkillIds are in the skills registry", async () => {
    const { initialState } = await import("@/lib/data");
    const violations = checkViolations(
      [],
      [],
      noTermGroups,
      [],
      defaultConvId,
      [],
      [],
      initialState.skills,
      initialState.misconceptions,
    );
    expect(byRule(violations, "unknown_misconception_skill_id")).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// checkScenarioViolations — fixture builders
// ---------------------------------------------------------------------------

function makeScenario(overrides: Partial<Scenario> & { id: string }): Scenario {
  return {
    languageId: DEFAULT_LANGUAGE_ID,
    label: "Test Scenario",
    description: "A test scenario for validation.",
    cefrTarget: "B1",
    communicativeFunctions: ["Make a request", "Respond politely"],
    requiredSkills: ["nl.grammar.word_order.v2"],
    version: 1,
    ...overrides,
  };
}

function makeChunk(overrides: Partial<ScenarioChunk> & { id: string; scenarioId: string }): ScenarioChunk {
  return {
    languageId: DEFAULT_LANGUAGE_ID,
    type: "phrase_chunk",
    text: "Ik wil een afspraak maken.",
    englishGloss: "I would like to make an appointment.",
    vocabTier: 1,
    targetModes: { recognition: "A2", production: "B1" },
    dependsOn: [],
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// checkScenarioViolations — tests
// ---------------------------------------------------------------------------

describe("checkScenarioViolations — clean data", () => {
  it("returns no violations for well-formed scenario and chunks", () => {
    const scenario = makeScenario({ id: "nl.scenario.test" });
    const chunk = makeChunk({
      id: "nl.scenario.test.chunk.afspraak",
      scenarioId: "nl.scenario.test",
      vocabTier: 1,
    });
    const result = checkScenarioViolations([scenario], [chunk]);
    expect(result).toHaveLength(0);
  });

  it("returns no violations for the real initialState scenarios", async () => {
    const { initialState } = await import("@/lib/data");
    const result = checkScenarioViolations(
      initialState.scenarios,
      initialState.scenarioChunks,
      initialState.skills,
    );
    expect(byRule(result, "scenario_duplicate_id")).toHaveLength(0);
    expect(byRule(result, "scenario_duplicate_chunk_id")).toHaveLength(0);
    expect(byRule(result, "scenario_chunk_empty_text")).toHaveLength(0);
    expect(byRule(result, "scenario_chunk_empty_gloss")).toHaveLength(0);
    expect(byRule(result, "scenario_chunk_invalid_scenario_ref")).toHaveLength(0);
    expect(byRule(result, "scenario_chunk_id_format")).toHaveLength(0);
    expect(byRule(result, "scenario_missing_low_tier_chunk")).toHaveLength(0);
  });
});

describe("checkScenarioViolations — rule: scenario_duplicate_id", () => {
  it("flags duplicate scenario IDs", () => {
    const s1 = makeScenario({ id: "nl.scenario.dupe" });
    const s2 = makeScenario({ id: "nl.scenario.dupe", label: "Duplicate" });
    const result = checkScenarioViolations([s1, s2], []);
    expect(byRule(result, "scenario_duplicate_id")).toHaveLength(1);
  });

  it("does not flag unique scenario IDs", () => {
    const s1 = makeScenario({ id: "nl.scenario.a" });
    const s2 = makeScenario({ id: "nl.scenario.b" });
    const result = checkScenarioViolations([s1, s2], []);
    expect(byRule(result, "scenario_duplicate_id")).toHaveLength(0);
  });
});

describe("checkScenarioViolations — rule: scenario_duplicate_chunk_id", () => {
  it("flags duplicate chunk IDs", () => {
    const scenario = makeScenario({ id: "nl.scenario.test" });
    const c1 = makeChunk({ id: "nl.scenario.test.chunk.a", scenarioId: "nl.scenario.test" });
    const c2 = makeChunk({ id: "nl.scenario.test.chunk.a", scenarioId: "nl.scenario.test" });
    const result = checkScenarioViolations([scenario], [c1, c2]);
    expect(byRule(result, "scenario_duplicate_chunk_id")).toHaveLength(1);
  });
});

describe("checkScenarioViolations — rule: scenario_chunk_empty_text / empty_gloss", () => {
  it("flags a chunk with empty text", () => {
    const scenario = makeScenario({ id: "nl.scenario.test" });
    const chunk = makeChunk({ id: "nl.scenario.test.chunk.empty", scenarioId: "nl.scenario.test", text: "" });
    const result = checkScenarioViolations([scenario], [chunk]);
    expect(byRule(result, "scenario_chunk_empty_text")).toHaveLength(1);
  });

  it("flags a chunk with whitespace-only gloss", () => {
    const scenario = makeScenario({ id: "nl.scenario.test" });
    const chunk = makeChunk({ id: "nl.scenario.test.chunk.nogloss", scenarioId: "nl.scenario.test", englishGloss: "   " });
    const result = checkScenarioViolations([scenario], [chunk]);
    expect(byRule(result, "scenario_chunk_empty_gloss")).toHaveLength(1);
  });
});

describe("checkScenarioViolations — rule: scenario_chunk_invalid_scenario_ref", () => {
  it("flags a chunk referencing a non-existent scenario", () => {
    const scenario = makeScenario({ id: "nl.scenario.real" });
    const chunk = makeChunk({
      id: "nl.scenario.ghost.chunk.a",
      scenarioId: "nl.scenario.ghost",
    });
    const result = checkScenarioViolations([scenario], [chunk]);
    expect(byRule(result, "scenario_chunk_invalid_scenario_ref")).toHaveLength(1);
  });
});

describe("checkScenarioViolations — rule: scenario_chunk_id_format", () => {
  it("flags a chunk whose ID does not start with {scenarioId}.chunk.", () => {
    const scenario = makeScenario({ id: "nl.scenario.test" });
    const chunk = makeChunk({
      id: "nl.scenario.test.afspraak",  // missing '.chunk.'
      scenarioId: "nl.scenario.test",
    });
    const result = checkScenarioViolations([scenario], [chunk]);
    expect(byRule(result, "scenario_chunk_id_format")).toHaveLength(1);
  });

  it("flags a chunk with correct prefix but empty slug", () => {
    const scenario = makeScenario({ id: "nl.scenario.test" });
    const chunk = makeChunk({
      id: "nl.scenario.test.chunk.",  // empty slug
      scenarioId: "nl.scenario.test",
    });
    const result = checkScenarioViolations([scenario], [chunk]);
    expect(byRule(result, "scenario_chunk_id_format")).toHaveLength(1);
  });

  it("does not flag a correctly formed chunk ID", () => {
    const scenario = makeScenario({ id: "nl.scenario.test" });
    const chunk = makeChunk({ id: "nl.scenario.test.chunk.afspraak", scenarioId: "nl.scenario.test" });
    const result = checkScenarioViolations([scenario], [chunk]);
    expect(byRule(result, "scenario_chunk_id_format")).toHaveLength(0);
  });
});

describe("checkScenarioViolations — rule: scenario_missing_low_tier_chunk", () => {
  it("flags a scenario whose chunks are all Tier 2+", () => {
    const scenario = makeScenario({ id: "nl.scenario.test" });
    const chunk = makeChunk({ id: "nl.scenario.test.chunk.a", scenarioId: "nl.scenario.test", vocabTier: 2 });
    const result = checkScenarioViolations([scenario], [chunk]);
    expect(byRule(result, "scenario_missing_low_tier_chunk")).toHaveLength(1);
  });

  it("does not flag a scenario with a Tier 1 chunk", () => {
    const scenario = makeScenario({ id: "nl.scenario.test" });
    const tier1 = makeChunk({ id: "nl.scenario.test.chunk.a", scenarioId: "nl.scenario.test", vocabTier: 1 });
    const tier2 = makeChunk({ id: "nl.scenario.test.chunk.b", scenarioId: "nl.scenario.test", vocabTier: 2 });
    const result = checkScenarioViolations([scenario], [tier1, tier2]);
    expect(byRule(result, "scenario_missing_low_tier_chunk")).toHaveLength(0);
  });

  it("does not flag a scenario with a Tier 0 chunk", () => {
    const scenario = makeScenario({ id: "nl.scenario.test" });
    const tier0 = makeChunk({ id: "nl.scenario.test.chunk.a", scenarioId: "nl.scenario.test", vocabTier: 0 });
    const result = checkScenarioViolations([scenario], [tier0]);
    expect(byRule(result, "scenario_missing_low_tier_chunk")).toHaveLength(0);
  });
});

describe("checkScenarioViolations — rule: scenario_chunk_unknown_dep", () => {
  it("flags a chunk whose dependsOn references an unknown skill or chunk", () => {
    const scenario = makeScenario({ id: "nl.scenario.test" });
    const skill: Skill = {
      id: "nl.grammar.word_order.v2",
      languageId: DEFAULT_LANGUAGE_ID,
      label: "Word order",
      category: "grammar",
      cefrBand: "A2 Consolidation",
      description: "Basic word order",
      examples: [],
      prerequisites: [],
      version: 1,
    };
    const chunk = makeChunk({
      id: "nl.scenario.test.chunk.a",
      scenarioId: "nl.scenario.test",
      dependsOn: ["nl.grammar.word_order.v2", "nl.nonexistent.skill"],
    });
    const result = checkScenarioViolations([scenario], [chunk], [skill]);
    const dep = byRule(result, "scenario_chunk_unknown_dep");
    expect(dep).toHaveLength(1);
    expect(dep[0].detail).toContain("nl.nonexistent.skill");
  });

  it("does not flag a dependsOn that references a known skill", () => {
    const scenario = makeScenario({ id: "nl.scenario.test" });
    const skill: Skill = {
      id: "nl.grammar.word_order.v2",
      languageId: DEFAULT_LANGUAGE_ID,
      label: "Word order",
      category: "grammar",
      cefrBand: "A2 Consolidation",
      description: "Basic word order",
      examples: [],
      prerequisites: [],
      version: 1,
    };
    const chunk = makeChunk({
      id: "nl.scenario.test.chunk.a",
      scenarioId: "nl.scenario.test",
      dependsOn: ["nl.grammar.word_order.v2"],
    });
    const result = checkScenarioViolations([scenario], [chunk], [skill]);
    expect(byRule(result, "scenario_chunk_unknown_dep")).toHaveLength(0);
  });

  it("does not flag a dependsOn that references a sibling chunk ID", () => {
    const scenario = makeScenario({ id: "nl.scenario.test" });
    const chunkA = makeChunk({ id: "nl.scenario.test.chunk.a", scenarioId: "nl.scenario.test", dependsOn: [] });
    const chunkB = makeChunk({
      id: "nl.scenario.test.chunk.b",
      scenarioId: "nl.scenario.test",
      dependsOn: ["nl.scenario.test.chunk.a"],
    });
    const result = checkScenarioViolations([scenario], [chunkA, chunkB]);
    expect(byRule(result, "scenario_chunk_unknown_dep")).toHaveLength(0);
  });
});

describe("checkScenarioViolations — rule: scenario_missing_communicative_functions / required_skills", () => {
  it("flags a scenario with no communicative functions", () => {
    const scenario = makeScenario({ id: "nl.scenario.test", communicativeFunctions: [] });
    const result = checkScenarioViolations([scenario], []);
    expect(byRule(result, "scenario_missing_communicative_functions")).toHaveLength(1);
  });

  it("flags a scenario with no required skills", () => {
    const scenario = makeScenario({ id: "nl.scenario.test", requiredSkills: [] });
    const result = checkScenarioViolations([scenario], []);
    expect(byRule(result, "scenario_missing_required_skills")).toHaveLength(1);
  });

  it("flags a scenario with empty description", () => {
    const scenario = makeScenario({ id: "nl.scenario.test", description: "" });
    const result = checkScenarioViolations([scenario], []);
    expect(byRule(result, "scenario_empty_description")).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// Scenario family rules
// ---------------------------------------------------------------------------

function makeFamilyLesson(overrides: Partial<Lesson> & { id: string; scenarioVariantOrder: number; scenarioId: string }): Lesson {
  return makeLesson({
    lessonGenre: "scenario_attempt",
    cefrBand: "B1 Bridge",
    ...overrides,
  });
}

describe("checkScenarioViolations — scenario family rules", () => {
  const scenario = makeScenario({ id: "nl.scenario.test" });
  const goodChunk = makeChunk({
    id: "nl.scenario.test.chunk.entry",
    scenarioId: "nl.scenario.test",
    vocabTier: 1,
    introducedInVariant: 1,
  });

  it("does not flag a contiguous 1..3 family with non-decreasing CEFR", () => {
    const lessons: Lesson[] = [
      makeFamilyLesson({ id: "l1", scenarioVariantOrder: 1, scenarioId: "nl.scenario.test", cefrBand: "A2 Consolidation" }),
      makeFamilyLesson({ id: "l2", scenarioVariantOrder: 2, scenarioId: "nl.scenario.test", cefrBand: "B1 Bridge" }),
      makeFamilyLesson({ id: "l3", scenarioVariantOrder: 3, scenarioId: "nl.scenario.test", cefrBand: "B1 Bridge" }),
    ];
    const result = checkScenarioViolations([scenario], [goodChunk], [], lessons);
    expect(byRule(result, "scenario_family_non_contiguous_variants")).toHaveLength(0);
    expect(byRule(result, "scenario_family_cefr_decreases")).toHaveLength(0);
    expect(byRule(result, "scenario_family_v1_missing_low_tier")).toHaveLength(0);
  });

  it("flags a family with a gap in variant orders (1, 3 — missing 2)", () => {
    const lessons: Lesson[] = [
      makeFamilyLesson({ id: "l1", scenarioVariantOrder: 1, scenarioId: "nl.scenario.test" }),
      makeFamilyLesson({ id: "l3", scenarioVariantOrder: 3, scenarioId: "nl.scenario.test" }),
    ];
    const result = checkScenarioViolations([scenario], [goodChunk], [], lessons);
    expect(byRule(result, "scenario_family_non_contiguous_variants")).toHaveLength(1);
  });

  it("flags a family with duplicate variant orders", () => {
    const lessons: Lesson[] = [
      makeFamilyLesson({ id: "l1a", scenarioVariantOrder: 1, scenarioId: "nl.scenario.test" }),
      makeFamilyLesson({ id: "l1b", scenarioVariantOrder: 1, scenarioId: "nl.scenario.test" }),
    ];
    const result = checkScenarioViolations([scenario], [goodChunk], [], lessons);
    expect(byRule(result, "scenario_family_non_contiguous_variants")).toHaveLength(1);
  });

  it("flags a family where CEFR decreases across variants", () => {
    const lessons: Lesson[] = [
      makeFamilyLesson({ id: "l1", scenarioVariantOrder: 1, scenarioId: "nl.scenario.test", cefrBand: "B1 Bridge" }),
      makeFamilyLesson({ id: "l2", scenarioVariantOrder: 2, scenarioId: "nl.scenario.test", cefrBand: "A2 Consolidation" }),
    ];
    const result = checkScenarioViolations([scenario], [goodChunk], [], lessons);
    expect(byRule(result, "scenario_family_cefr_decreases")).toHaveLength(1);
  });

  it("flags variant 1 having no Tier 0/1 chunk introduced in it", () => {
    const tier2OnlyV1 = makeChunk({
      id: "nl.scenario.test.chunk.hard",
      scenarioId: "nl.scenario.test",
      vocabTier: 2,
      introducedInVariant: 1,
    });
    const lessons: Lesson[] = [
      makeFamilyLesson({ id: "l1", scenarioVariantOrder: 1, scenarioId: "nl.scenario.test" }),
    ];
    const result = checkScenarioViolations([scenario], [tier2OnlyV1], [], lessons);
    expect(byRule(result, "scenario_family_v1_missing_low_tier")).toHaveLength(1);
  });

  it("flags a chunk whose introducedInVariant is beyond the authored ladder", () => {
    const orphan = makeChunk({
      id: "nl.scenario.test.chunk.future",
      scenarioId: "nl.scenario.test",
      vocabTier: 1,
      introducedInVariant: 5,
    });
    const lessons: Lesson[] = [
      makeFamilyLesson({ id: "l1", scenarioVariantOrder: 1, scenarioId: "nl.scenario.test" }),
      makeFamilyLesson({ id: "l2", scenarioVariantOrder: 2, scenarioId: "nl.scenario.test" }),
    ];
    const result = checkScenarioViolations([scenario], [goodChunk, orphan], [], lessons);
    expect(byRule(result, "scenario_family_chunk_orphaned_variant")).toHaveLength(1);
  });

  it("ignores chunks with introducedInVariant when scenario has no variants", () => {
    const orphan = makeChunk({
      id: "nl.scenario.test.chunk.x",
      scenarioId: "nl.scenario.test",
      vocabTier: 1,
      introducedInVariant: 3,
    });
    const result = checkScenarioViolations([scenario], [orphan], [], []);
    expect(byRule(result, "scenario_family_chunk_orphaned_variant")).toHaveLength(0);
  });
});
