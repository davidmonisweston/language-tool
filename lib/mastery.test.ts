import { describe, it, expect, vi } from "vitest";
import { computeMasteryUpdates } from "@/lib/logic";
import { initialState, DEMO_USER_ID } from "@/lib/data";
import { DEFAULT_LANGUAGE_ID } from "@/lib/languages";
import type { AppState, Exercise } from "@/lib/types";

const TEST_USER = "test-user-mastery-001";

function makeExercise(overrides: Partial<Exercise>): Exercise {
  return {
    id: "ex-test-001",
    lessonId: "lesson-test-001",
    stepType: "production",
    prompt: "Test prompt",
    expectedOutputs: [],
    allowedVariants: [],
    scoringMode: "rubric",
    targetItemIds: [],
    ...overrides,
  };
}

const HUISARTS_SCENARIO_ID = "nl.scenario.huisarts";

describe("computeMasteryUpdates", () => {
  it("returns empty arrays when exercise has no skill or chunk links", () => {
    const exercise = makeExercise({ skillId: undefined, targetItemIds: [] });
    const result = computeMasteryUpdates(initialState, exercise, { correct: true, retried: false }, TEST_USER);
    expect(result.skillProgress).toHaveLength(0);
    expect(result.chunkProgress).toHaveLength(0);
    expect(result.scenarioProgress).toHaveLength(0);
  });

  it("creates a new skill progress record when none exists", () => {
    const exercise = makeExercise({ skillId: "nl.grammar.word_order.v2" });
    const result = computeMasteryUpdates(initialState, exercise, { correct: true, retried: false }, TEST_USER);
    expect(result.skillProgress).toHaveLength(1);
    expect(result.skillProgress[0].skillId).toBe("nl.grammar.word_order.v2");
    expect(result.skillProgress[0].userId).toBe(TEST_USER);
    expect(result.skillProgress[0].mastery).toBeGreaterThan(0);
  });

  it("raises mastery for correct_first_attempt", () => {
    const exercise = makeExercise({ skillId: "nl.grammar.word_order.v2" });
    const result = computeMasteryUpdates(initialState, exercise, { correct: true, retried: false }, TEST_USER);
    // correct_first_attempt delta is 0.08
    expect(result.skillProgress[0].mastery).toBeCloseTo(0.08, 5);
  });

  it("raises mastery more for repaired (correct after retry)", () => {
    const exercise = makeExercise({ skillId: "nl.grammar.word_order.v2" });
    const result = computeMasteryUpdates(initialState, exercise, { correct: true, retried: true }, TEST_USER);
    // repaired delta is 0.15
    expect(result.skillProgress[0].mastery).toBeCloseTo(0.15, 5);
  });

  it("decreases mastery for unrepaired error", () => {
    // Start with some mastery
    const state: AppState = {
      ...initialState,
      learnerSkillProgress: [{
        id: `lsp-${TEST_USER}-nl.grammar.word_order.v2`,
        userId: TEST_USER,
        languageId: DEFAULT_LANGUAGE_ID,
        skillId: "nl.grammar.word_order.v2",
        mastery: 0.5,
        evidenceCount: 5,
        errorCount: 1,
        lastEvidenceAt: "2026-01-01T00:00:00Z",
        status: "developing",
        updatedAt: "2026-01-01T00:00:00Z",
      }],
    };
    const exercise = makeExercise({ skillId: "nl.grammar.word_order.v2" });
    const result = computeMasteryUpdates(state, exercise, { correct: false, retried: false }, TEST_USER);
    expect(result.skillProgress[0].mastery).toBeLessThan(0.5);
  });

  it("updates both primary and secondary skills", () => {
    const exercise = makeExercise({
      skillId: "nl.grammar.word_order.v2",
      secondarySkillIds: ["nl.grammar.inversion"],
    });
    const result = computeMasteryUpdates(initialState, exercise, { correct: true, retried: false }, TEST_USER);
    expect(result.skillProgress).toHaveLength(2);
    const ids = result.skillProgress.map((p) => p.skillId);
    expect(ids).toContain("nl.grammar.word_order.v2");
    expect(ids).toContain("nl.grammar.inversion");
  });

  it("updates chunk progress for targetItemIds that are scenario chunks", () => {
    const chunk = initialState.scenarioChunks[0];
    if (!chunk) return;
    const exercise = makeExercise({
      stepType: "production",
      targetItemIds: [chunk.id],
    });
    const result = computeMasteryUpdates(initialState, exercise, { correct: true, retried: false }, TEST_USER);
    expect(result.chunkProgress).toHaveLength(1);
    expect(result.chunkProgress[0].scenarioChunkId).toBe(chunk.id);
    expect(result.chunkProgress[0].production).toBeGreaterThan(0);
  });

  it("sets dueAt on chunk progress after an attempt (SRS scheduling)", () => {
    const chunk = initialState.scenarioChunks[0];
    if (!chunk) return;
    const exercise = makeExercise({ stepType: "production", targetItemIds: [chunk.id] });
    const result = computeMasteryUpdates(initialState, exercise, { correct: true, retried: false }, TEST_USER);
    expect(result.chunkProgress[0].dueAt).not.toBeNull();
    expect(new Date(result.chunkProgress[0].dueAt!).getTime()).toBeGreaterThan(Date.now());
  });

  it("correct_first_attempt schedules a later review than error_unrepaired", () => {
    const chunk = initialState.scenarioChunks[0];
    if (!chunk) return;
    const exercise = makeExercise({ stepType: "production", targetItemIds: [chunk.id] });
    // Freeze the clock so both computations stamp dueAt from the same `now`.
    // computeMasteryUpdates reads Date.now() internally; without a fixed clock,
    // `bad` is computed a moment after `good`, so when the SRS intervals are
    // equal it lands ~1ms later and fails the comparison spuriously. Freezing
    // the clock isolates the property under test: the good interval ≥ the bad one.
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
    try {
      const good = computeMasteryUpdates(initialState, exercise, { correct: true, retried: false }, TEST_USER);
      const bad  = computeMasteryUpdates(initialState, exercise, { correct: false, retried: false }, TEST_USER);
      const goodDue = new Date(good.chunkProgress[0].dueAt!).getTime();
      const badDue  = new Date(bad.chunkProgress[0].dueAt!).getTime();
      expect(goodDue).toBeGreaterThanOrEqual(badDue);
    } finally {
      vi.useRealTimers();
    }
  });

  it("uses recognition mode for non-production step types", () => {
    const chunk = initialState.scenarioChunks[0];
    if (!chunk) return;
    const exercise = makeExercise({
      stepType: "focus_on_form",
      targetItemIds: [chunk.id],
    });
    const result = computeMasteryUpdates(initialState, exercise, { correct: true, retried: false }, TEST_USER);
    expect(result.chunkProgress[0].recognition).toBeGreaterThan(0);
    expect(result.chunkProgress[0].production).toBe(0);
  });

  it("creates scenario progress when a chunk scenario is touched", () => {
    const chunk = initialState.scenarioChunks.find((c) => c.scenarioId === HUISARTS_SCENARIO_ID);
    if (!chunk) return;
    const exercise = makeExercise({ targetItemIds: [chunk.id] });
    const result = computeMasteryUpdates(initialState, exercise, { correct: true, retried: false }, TEST_USER);
    expect(result.scenarioProgress.some((p) => p.scenarioId === HUISARTS_SCENARIO_ID)).toBe(true);
  });

  it("marks scenario as completed when stepType is reflection", () => {
    const chunk = initialState.scenarioChunks.find((c) => c.scenarioId === HUISARTS_SCENARIO_ID);
    if (!chunk) return;
    const exercise = makeExercise({ stepType: "reflection", targetItemIds: [chunk.id] });
    const result = computeMasteryUpdates(initialState, exercise, { correct: true, retried: false }, TEST_USER);
    const scenProg = result.scenarioProgress.find((p) => p.scenarioId === HUISARTS_SCENARIO_ID);
    expect(scenProg?.completions).toBe(1);
  });

  it("does not create scenario progress for targetItemIds that are not chunks", () => {
    const exercise = makeExercise({ targetItemIds: ["nl-vocab-gemeente", "nl-vocab-afspraak"] });
    const result = computeMasteryUpdates(initialState, exercise, { correct: true, retried: false }, TEST_USER);
    expect(result.scenarioProgress).toHaveLength(0);
  });

  it("merges into existing skill progress (not replacing it)", () => {
    const state: AppState = {
      ...initialState,
      learnerSkillProgress: [{
        id: `lsp-${TEST_USER}-nl.grammar.word_order.v2`,
        userId: TEST_USER,
        languageId: DEFAULT_LANGUAGE_ID,
        skillId: "nl.grammar.word_order.v2",
        mastery: 0.3,
        evidenceCount: 3,
        errorCount: 0,
        lastEvidenceAt: "2026-01-01T00:00:00Z",
        status: "developing",
        updatedAt: "2026-01-01T00:00:00Z",
      }],
    };
    const exercise = makeExercise({ skillId: "nl.grammar.word_order.v2" });
    const result = computeMasteryUpdates(state, exercise, { correct: true, retried: false }, TEST_USER);
    expect(result.skillProgress[0].mastery).toBeCloseTo(0.38, 5);
    expect(result.skillProgress[0].evidenceCount).toBe(4);
  });
});
