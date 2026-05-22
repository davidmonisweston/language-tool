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

describe("checkViolations — clean data", () => {
  it("returns empty array when no lessons or exercises are provided", () => {
    const result = checkViolations([], [], noTermGroups, [], defaultConvId);
    expect(result).toEqual([]);
  });

  it("returns empty array for a well-formed lesson with distinct prompts", () => {
    const lesson = makeLesson({ id: "lesson-good", exerciseIds: ["ex-input", "ex-comp"] });
    const inputEx = makeExercise({ id: "ex-input", lessonId: "lesson-good", stepType: "input", prompt: "Read the text." });
    const compEx = makeExercise({ id: "ex-comp", lessonId: "lesson-good", stepType: "comprehension_task", prompt: "What is the main idea?" });
    const result = checkViolations([lesson], [inputEx, compEx], noTermGroups, [], defaultConvId);
    expect(result).toEqual([]);
  });
});

describe("checkViolations — rule: comprehension_task_prompt_equals_input_prompt", () => {
  it("reports 1 violation when comprehension_task prompt equals input prompt", () => {
    const sharedPrompt = "Lees de tekst.";
    const lesson = makeLesson({ id: "lesson-rule1", exerciseIds: ["ex-input", "ex-comp"] });
    const inputEx = makeExercise({ id: "ex-input", lessonId: "lesson-rule1", stepType: "input", prompt: sharedPrompt });
    const compEx = makeExercise({ id: "ex-comp", lessonId: "lesson-rule1", stepType: "comprehension_task", prompt: sharedPrompt });

    const result = checkViolations([lesson], [inputEx, compEx], noTermGroups, [], defaultConvId);
    expect(result).toHaveLength(1);
    expect(result[0].rule).toBe("comprehension_task_prompt_equals_input_prompt");
    expect(result[0].lessonId).toBe("lesson-rule1");
    expect(result[0].exerciseId).toBe("ex-comp");
  });

  it("does not report a violation when prompts differ", () => {
    const lesson = makeLesson({ id: "lesson-rule1-ok", exerciseIds: ["ex-input", "ex-comp"] });
    const inputEx = makeExercise({ id: "ex-input", lessonId: "lesson-rule1-ok", stepType: "input", prompt: "Lees de tekst." });
    const compEx = makeExercise({ id: "ex-comp", lessonId: "lesson-rule1-ok", stepType: "comprehension_task", prompt: "Wat is het onderwerp?" });

    const result = checkViolations([lesson], [inputEx, compEx], noTermGroups, [], defaultConvId);
    expect(result).toEqual([]);
  });
});

describe("checkViolations — rule: transfer_prompt_equals_production_prompt", () => {
  it("reports 1 violation when transfer prompt equals production prompt", () => {
    const sharedPrompt = "Beschrijf je huis.";
    const lesson = makeLesson({ id: "lesson-rule2", exerciseIds: ["ex-prod", "ex-transfer"] });
    const prodEx = makeExercise({ id: "ex-prod", lessonId: "lesson-rule2", stepType: "production", prompt: sharedPrompt });
    const transferEx = makeExercise({ id: "ex-transfer", lessonId: "lesson-rule2", stepType: "transfer", prompt: sharedPrompt });

    const result = checkViolations([lesson], [prodEx, transferEx], noTermGroups, [], defaultConvId);
    expect(result).toHaveLength(1);
    expect(result[0].rule).toBe("transfer_prompt_equals_production_prompt");
    expect(result[0].exerciseId).toBe("ex-transfer");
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
    expect(result).toHaveLength(1);
    expect(result[0].rule).toBe("comprehension_task_kijk_naar_in_hint");
    expect(result[0].exerciseId).toBe("ex-comp");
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
    expect(result).toHaveLength(1);
    expect(result[0].rule).toBe("comprehension_task_kijk_naar_in_hint");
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
    expect(result).toHaveLength(1);
    expect(result[0].rule).toBe("comprehension_task_sentence_number_reference");
    expect(result[0].exerciseId).toBe("ex-comp");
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
    const rules = result.map((v) => v.rule);
    expect(rules).toContain("comprehension_task_sentence_number_reference");
  });
});

describe("checkViolations — rule: missing_conversation_exercise", () => {
  it("reports 1 violation when a lesson in lessonsWithConversation has no matching conv exercise", () => {
    const lesson = makeLesson({ id: "lesson-conv", exerciseIds: [] });
    // The conv exercise is NOT in the exercises array
    const result = checkViolations(
      [lesson],
      [],
      noTermGroups,
      ["lesson-conv"],
      defaultConvId,
    );
    expect(result).toHaveLength(1);
    expect(result[0].rule).toBe("missing_conversation_exercise");
    expect(result[0].lessonId).toBe("lesson-conv");
  });

  it("does not report a violation when the conv exercise exists", () => {
    const lesson = makeLesson({ id: "lesson-conv-ok", exerciseIds: ["conv-conv-ok"] });
    const convEx = makeExercise({
      id: "conv-conv-ok",
      lessonId: "lesson-conv-ok",
      stepType: "conversation",
      prompt: "Have a conversation.",
    });
    const result = checkViolations(
      [lesson],
      [convEx],
      noTermGroups,
      ["lesson-conv-ok"],
      defaultConvId,
    );
    expect(result).toEqual([]);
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

    // noTermGroups has no entry for "ex-ret" → should flag it
    const result = checkViolations([lesson], [retEx], noTermGroups, [], defaultConvId);
    expect(result).toHaveLength(1);
    expect(result[0].rule).toBe("multi_word_retrieval_not_in_REQUIRED_TERM_GROUPS");
    expect(result[0].exerciseId).toBe("ex-ret");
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
    expect(result).toEqual([]);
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
    expect(result).toEqual([]);
  });
});
