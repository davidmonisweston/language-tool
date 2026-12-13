import { describe, it, expect } from "vitest";
import { normalize, transcriptSimilarity, firstMismatchSegment, scoreVariantAttempt, reviewBand, nextInterval, BAND_INTERVALS, updateReviewForItem, pickNextLesson, computeDashboard, computeAdvance, exerciseStrands, PRONUNCIATION_PASS_THRESHOLD, scorePronunciationAttempt, evaluateExerciseDeterministically, autoGrade, initialStability, initialDifficulty, retrievability, stabilityAfterRecall, stabilityAfterLapse, updateDifficulty, nextFSRSInterval, updateSkillMastery, updateChunkProgress, chooseNextExercise, getUnlockedVocabTier, scheduleChunkReview, pickScenarioVariant, buildFeedback, composeReviewExercises, formatBand, selectSessionExercises, REVIEW_SESSION_MAX, REQUIRED_TERM_GROUPS } from "@/lib/logic";
import { getStepRatingConfig, SELF_RATING_STEP_TYPES, STEP_RATING_CONFIGS, DEFAULT_LANGUAGE_ID } from "@/lib/types";
import type { AppState, Attempt, CanDoStatement, CEFRBand, CourseSection, Exercise, FSRSGrade, Lesson, LanguageItem, LearnerChunkProgress, LearnerScenarioProgress, LearnerSkillProgress, LessonSession, LessonStepType, NextExercise, PronunciationResult, ReviewSchedule, ScenarioChunk, UserProfile } from "@/lib/types";
import { DEMO_USER_ID, initialState } from "@/lib/data";
import { migrateState } from "@/lib/store";

describe("normalize", () => {
  it("strips punctuation and lowercases", () => {
    expect(normalize("Ik HEB, gekocht!")).toBe("ik heb gekocht");
  });
});

describe("scoreVariantAttempt — exact match", () => {
  it("returns correct for exact match", () => {
    const result = scoreVariantAttempt(
      "exercise-not-in-table",
      "ik heb gekocht",
      ["ik heb gekocht"],
      []
    );
    expect(result.correct).toBe(true);
  });
});

describe("scoreVariantAttempt — punctuation/case differences", () => {
  it("returns correct when input differs only in punctuation and case", () => {
    const result = scoreVariantAttempt(
      "exercise-not-in-table",
      "Ik heb gekocht.",
      ["ik heb gekocht"],
      ["ik heb gekocht"]
    );
    expect(result.correct).toBe(true);
  });
});

describe("scoreVariantAttempt — inserted word without REQUIRED_TERM_GROUPS", () => {
  it("returns incorrect for inserted word when exercise not in REQUIRED_TERM_GROUPS", () => {
    // For exercises NOT in REQUIRED_TERM_GROUPS, variant matching uses substring
    // inclusion of the full variant string. "ik heb nieuwe schoenen gekocht" does NOT
    // contain the substring "heb gekocht" (there are extra words between them),
    // so the answer is rejected. This documents the bug shape: learners who include
    // extra words between required tokens get rejected, but REQUIRED_TERM_GROUPS
    // exercises (test below) correctly allow intervening words.
    const result = scoreVariantAttempt(
      "exercise-not-in-table",
      "ik heb nieuwe schoenen gekocht",
      ["ik heb gekocht"],
      ["heb gekocht"]
    );
    expect(result.correct).toBe(false);
  });
});

describe("scoreVariantAttempt — REQUIRED_TERM_GROUPS", () => {
  it("returns correct when all required tokens are present (regression for lesson-a2-hebben-retrieval)", () => {
    const result = scoreVariantAttempt(
      "lesson-a2-hebben-retrieval",
      "ik heb nieuwe schoenen gekocht",
      ["ik heb gekocht"],
      []
    );
    expect(result.correct).toBe(true);
  });

  it("returns incorrect when one required token is missing", () => {
    const result = scoreVariantAttempt(
      "lesson-a2-hebben-retrieval",
      "ik heb schoenen",
      ["ik heb gekocht"],
      []
    );
    expect(result.correct).toBe(false);
    expect(result.reason).toMatch(/gekocht/i);
  });
});

// ---------------------------------------------------------------------------
// evaluateExerciseDeterministically — REQUIRED_TERM_GROUPS near-miss (spelling)
//
// Regression: "opgegroied" (ei/ie transposed) was previously reported as a
// missing term instead of a spelling error, because evaluateRequiredTerms used
// exact substring matching only.
// ---------------------------------------------------------------------------
describe("evaluateExerciseDeterministically — REQUIRED_TERM_GROUPS near-miss detected as spelling", () => {
  function makeRetrievalExercise(id: string): Exercise {
    return {
      id,
      lessonId: "lesson-b1-origins",
      stepType: "retrieval",
      interactionMode: "type_response",
      prompt: "Schrijf: 'Ik ben in [stad/land] opgegroeid, maar nu woon ik in [stad].'",
      expectedOutputs: ["opgegroeid", "woon", "ben opgegroeid"],
      allowedVariants: ["opgegroeid", "woon", "ben opgegroeid"],
      scoringMode: "rubric",
      targetItemIds: [],
      hint: "Verbind verleden met heden.",
    } as unknown as Exercise;
  }

  it("exact spelling passes as correct", () => {
    const result = evaluateExerciseDeterministically(
      "Ik ben in Watford opgegroeid, maar nu woon ik in Londen",
      makeRetrievalExercise("lesson-b1-origins-retrieval")
    );
    expect(result.communicativeSuccess).toBe(true);
    expect(result.targetError).toBe("none");
  });

  it("one-character transposition (opgegroied) is a spelling error, not missing term", () => {
    const result = evaluateExerciseDeterministically(
      "Ik ben in Watford opgegroied, maar nu woon ik in Londen",
      makeRetrievalExercise("lesson-b1-origins-retrieval")
    );
    expect(result.communicativeSuccess).toBe(true);
    expect(result.targetError).toBe("spelling");
    expect(result.hint).toMatch(/opgegroeid/i);
  });

  it("completely missing term is still reported as missing", () => {
    const result = evaluateExerciseDeterministically(
      "Ik ben in Watford geboren, maar nu woon ik in Londen",
      makeRetrievalExercise("lesson-b1-origins-retrieval")
    );
    expect(result.communicativeSuccess).toBe(false);
    expect(result.hint).toMatch(/opgegroeid/i);
  });
});

// ---------------------------------------------------------------------------
// Shared fixture helpers (used by computeDashboard and computeAdvance suites)
// ---------------------------------------------------------------------------

function makeUserProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: DEMO_USER_ID,
    email: "test@example.com",
    currentBand: "Intro" as CEFRBand,
    goal: "",
    selfRatedCefr: "",
    duolingoStatus: "",
    lessonLength: "",
    skillFocus: [],
    overrideB1: false,
    ...overrides,
  };
}

function makeStubLesson(id: string, overrides: Partial<Lesson> = {}): Lesson {
  return {
    id,
    sectionId: "sec-1",
    title: id,
    cefrBand: "Intro" as CEFRBand,
    targetSkills: [],
    prerequisiteTags: [],
    published: true,
    chapterLabel: "1",
    itemIds: [],
    grammarPatternIds: [],
    exerciseIds: [],
    stretchPreview: false,
    ...overrides,
  };
}

function makeStubExercise(id: string, lessonId: string, overrides: Partial<Exercise> = {}): Exercise {
  return {
    id,
    lessonId,
    stepType: "controlled_practice",
    interactionMode: "read_write",
    prompt: "Test prompt",
    expectedOutputs: ["test"],
    allowedVariants: [],
    scoringMode: "exact",
    targetItemIds: [],
    ...overrides,
  };
}

function makeStubSession(id: string, lessonId: string, overrides: Partial<LessonSession> = {}): LessonSession {
  return {
    id,
    userId: DEMO_USER_ID,
    lessonId,
    currentStepIndex: 0,
    state: "active",
    completedStepIds: [],
    retryCounts: {},
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

let stubAttemptClock = 0;
function makeStubAttempt(id: string, exerciseId: string, sessionId = "s1"): Attempt {
  return {
    id,
    sessionId,
    exerciseId,
    userId: DEMO_USER_ID,
    inputText: "test input",
    inputAudioUrl: null,
    correctnessScore: 0.9,
    communicativeSuccess: true,
    targetError: "none",
    retryCount: 0,
    latencyMs: 0,
    // Distinct, increasing times: history is ordered by time, not list position.
    createdAt: new Date(Date.UTC(2026, 0, 1) + ++stubAttemptClock * 1000).toISOString(),
  };
}

function makeCanDo(id: string, linkedSectionIds: string[], masteryState: CanDoStatement["masteryState"] = "not_started"): CanDoStatement {
  return {
    id,
    statement: `Can do ${id}`,
    cefr: "A1",
    linkedSectionIds,
    masteryState,
  };
}

function makeDashboardState(overrides: {
  lessons?: Lesson[];
  sessions?: LessonSession[];
  attempts?: Attempt[];
  reviews?: ReviewSchedule[];
  canDos?: CanDoStatement[];
  languageItems?: LanguageItem[];
  scenarioChunks?: ScenarioChunk[];
} = {}): AppState {
  return {
    users: [makeUserProfile()],
    courseSections: [],
    lessons: overrides.lessons ?? [],
    languageItems: overrides.languageItems ?? [],
    grammarPatterns: [],
    exercises: [],
    lessonSessions: overrides.sessions ?? [],
    attempts: overrides.attempts ?? [],
    feedbackEvents: [],
    reviewSchedules: overrides.reviews ?? [],
    errorProfiles: [],
    canDoStatements: overrides.canDos ?? [],
    placementTasks: [],
    skills: [],
    scenarios: [],
    scenarioChunks: overrides.scenarioChunks ?? [],
    misconceptions: [],
    learnerSkillProgress: [],
    learnerScenarioProgress: [],
    learnerChunkProgress: [],
  };
}

// ---------------------------------------------------------------------------
// computeDashboard
// ---------------------------------------------------------------------------

describe("computeDashboard — empty state", () => {
  it("completedLessons: 0, dueReviews: 0, activeSession: null", () => {
    const state = makeDashboardState();
    const result = computeDashboard(state, DEMO_USER_ID);
    expect(result.completedLessons).toBe(0);
    expect(result.dueReviews).toBe(0);
    expect(result.activeSession).toBeNull();
    expect(result.recentAttempts).toHaveLength(0);
  });
});

describe("computeDashboard — one completed session", () => {
  it("completedLessons: 1", () => {
    const state = makeDashboardState({
      sessions: [makeStubSession("s1", "l1", { state: "completed" })],
    });
    const result = computeDashboard(state, DEMO_USER_ID);
    expect(result.completedLessons).toBe(1);
  });
});

describe("computeDashboard — SRS items due today", () => {
  it("dueReviews > 0 when a review schedule is overdue", () => {
    const overdueReview: ReviewSchedule = {
      id: "r1",
      itemId: "item-1",
      userId: DEMO_USER_ID,
      status: "exposed",
      intervalDays: 1,
      dueAt: new Date(Date.now() - 1000).toISOString(),
      lastResult: "success",
      timesSeen: 1,
      consecutiveSuccesses: 1,
      lapsesCount: 0,
    };
    const state = makeDashboardState({ reviews: [overdueReview] });
    const result = computeDashboard(state, DEMO_USER_ID);
    expect(result.dueReviews).toBeGreaterThan(0);
  });

  it("dueReviews: 0 when review is in the future", () => {
    const futureReview: ReviewSchedule = {
      id: "r2",
      itemId: "item-2",
      userId: DEMO_USER_ID,
      status: "exposed",
      intervalDays: 7,
      dueAt: new Date(Date.now() + 7 * 86400000).toISOString(),
      lastResult: "success",
      timesSeen: 1,
      consecutiveSuccesses: 2,
      lapsesCount: 0,
    };
    const state = makeDashboardState({ reviews: [futureReview] });
    const result = computeDashboard(state, DEMO_USER_ID);
    expect(result.dueReviews).toBe(0);
  });
});

describe("computeDashboard — dueItemTexts are human-readable", () => {
  function dueReview(id: string, itemId: string): ReviewSchedule {
    return {
      id, itemId, userId: DEMO_USER_ID, status: "exposed", intervalDays: 1,
      dueAt: new Date(Date.now() - 1000).toISOString(), lastResult: "success",
      timesSeen: 1, consecutiveSuccesses: 1, lapsesCount: 0,
    };
  }
  const chunk: ScenarioChunk = {
    id: "nl.scenario.huisarts.chunk.ik_ben_verkouden",
    scenarioId: "nl.scenario.huisarts", type: "phrase_chunk",
    text: "Ik ben verkouden.", englishGloss: "I have a cold.",
    vocabTier: 1, targetModes: { recognition: "", production: "" },
    dependsOn: [], languageId: DEFAULT_LANGUAGE_ID,
  };
  const item: LanguageItem = {
    id: "item-gegaan", text: "gegaan", translation: "gone", lemma: "gaan", pos: "verb",
    cefr: "A2", source: "custom", tags: [], introducedAt: new Date(0).toISOString(),
    notes: "", languageId: DEFAULT_LANGUAGE_ID,
  };

  it("resolves a scenario-chunk itemId to its phrase, never the raw id", () => {
    const state = makeDashboardState({
      reviews: [dueReview("r1", chunk.id)],
      scenarioChunks: [chunk],
    });
    const result = computeDashboard(state, DEMO_USER_ID);
    expect(result.dueItemTexts).toEqual(["Ik ben verkouden."]);
    expect(result.dueItemTexts.join(" ")).not.toContain("nl.scenario");
  });

  it("resolves language items and chunks together, dropping any unresolved id", () => {
    const state = makeDashboardState({
      reviews: [dueReview("r1", "item-gegaan"), dueReview("r2", chunk.id), dueReview("r3", "ghost-id")],
      languageItems: [item],
      scenarioChunks: [chunk],
    });
    const result = computeDashboard(state, DEMO_USER_ID);
    // dueReviews still counts all three; only resolvable ones get a label.
    expect(result.dueReviews).toBe(3);
    expect(result.dueItemTexts).toEqual(["gegaan", "Ik ben verkouden."]);
    expect(result.dueItemTexts.some((t) => t.includes("ghost-id"))).toBe(false);
  });
});

describe("computeDashboard — active session", () => {
  it("activeSession is populated when there is an active non-completed session", () => {
    const activeSession = makeStubSession("s-active", "l1", { state: "active" });
    const state = makeDashboardState({ sessions: [activeSession] });
    const result = computeDashboard(state, DEMO_USER_ID);
    expect(result.activeSession).not.toBeNull();
    expect(result.activeSession!.id).toBe("s-active");
  });

  it("activeSession surfaces an active session even when its lesson was previously completed", () => {
    // Reconciled with startLesson: any active session is resumable. A review
    // session's lessonId is an already-completed lesson, so the old behavior
    // (excluding it) is exactly what made the dashboard and startLesson disagree
    // and left "Done" looping. The dashboard must now offer to resume it.
    const completedSession = makeStubSession("s-done", "l1", { state: "completed" });
    const activeForSameLesson = makeStubSession("s-active", "l1", { state: "active" });
    const state = makeDashboardState({ sessions: [completedSession, activeForSameLesson] });
    const result = computeDashboard(state, DEMO_USER_ID);
    expect(result.activeSession?.id).toBe("s-active");
  });
});

describe("computeDashboard — skillBalance", () => {
  it("counts lessons by targetSkills correctly", () => {
    const lessons = [
      makeStubLesson("l1", { targetSkills: ["reading", "writing"] }),
      makeStubLesson("l2", { targetSkills: ["listening"] }),
      makeStubLesson("l3", { targetSkills: ["speaking", "reading"] }),
    ];
    const state = makeDashboardState({ lessons });
    const result = computeDashboard(state, DEMO_USER_ID);
    expect(result.skillBalance.reading).toBe(2);
    expect(result.skillBalance.listening).toBe(1);
    expect(result.skillBalance.speaking).toBe(1);
    expect(result.skillBalance.writing).toBe(1);
  });
});

describe("computeDashboard — canDoStatements mastery", () => {
  it("not_started with no attempts returns not_started canDo", () => {
    const canDo = makeCanDo("cd1", ["sec-1"], "not_started");
    const state = makeDashboardState({ canDos: [canDo] });
    const result = computeDashboard(state, DEMO_USER_ID);
    expect(result.canDoStatements[0].masteryState).toBe("not_started");
  });

  it("in_progress canDo is returned as-is", () => {
    const canDo = makeCanDo("cd1", ["sec-1"], "in_progress");
    const state = makeDashboardState({ canDos: [canDo] });
    const result = computeDashboard(state, DEMO_USER_ID);
    expect(result.canDoStatements[0].masteryState).toBe("in_progress");
  });

  it("secure canDo is returned as-is", () => {
    const canDo = makeCanDo("cd1", ["sec-1"], "secure");
    const state = makeDashboardState({ canDos: [canDo] });
    const result = computeDashboard(state, DEMO_USER_ID);
    expect(result.canDoStatements[0].masteryState).toBe("secure");
  });
});

describe("computeDashboard — recentAttempts", () => {
  it("returns at most the last 5 attempts", () => {
    const attempts = Array.from({ length: 8 }, (_, i) => makeStubAttempt(`a${i}`, "ex1"));
    const state = makeDashboardState({ attempts });
    const result = computeDashboard(state, DEMO_USER_ID);
    expect(result.recentAttempts).toHaveLength(5);
    // The five newest (indices 7–3), newest first
    expect(result.recentAttempts[0].id).toBe("a7");
    expect(result.recentAttempts[4].id).toBe("a3");
  });
});

// ---------------------------------------------------------------------------
// computeAdvance
// ---------------------------------------------------------------------------

function makeAdvanceState(overrides: {
  lessons?: Lesson[];
  exercises?: Exercise[];
  sessions?: LessonSession[];
  courseSections?: AppState["courseSections"];
} = {}): AppState {
  return {
    users: [makeUserProfile()],
    courseSections: overrides.courseSections ?? [],
    lessons: overrides.lessons ?? [],
    languageItems: [],
    grammarPatterns: [],
    exercises: overrides.exercises ?? [],
    lessonSessions: overrides.sessions ?? [],
    attempts: [],
    feedbackEvents: [],
    reviewSchedules: [],
    errorProfiles: [],
    canDoStatements: [],
    placementTasks: [],
    skills: [],
    scenarios: [],
    scenarioChunks: [],
    misconceptions: [],
    learnerSkillProgress: [],
    learnerScenarioProgress: [],
    learnerChunkProgress: [],
  };
}

describe("computeAdvance — mid-session", () => {
  it("increments currentStepIndex when not on last exercise", () => {
    const ex1 = makeStubExercise("ex1", "l1");
    const ex2 = makeStubExercise("ex2", "l1");
    const lesson = makeStubLesson("l1", { exerciseIds: ["ex1", "ex2"] });
    const session = makeStubSession("s1", "l1", { currentStepIndex: 0 });
    const state = makeAdvanceState({ lessons: [lesson], exercises: [ex1, ex2], sessions: [session] });

    const result = computeAdvance(state, "s1", DEMO_USER_ID);
    expect(result.completed).toBe(false);
    if (!result.completed) {
      expect(result.nextExerciseId).toBe("ex2");
    }
    expect(state.lessonSessions[0].currentStepIndex).toBe(1);
    expect(state.lessonSessions[0].state).toBe("active");
  });
});

describe("computeAdvance — last exercise completes session", () => {
  it("sets session state to completed when advancing past the last exercise", () => {
    const ex1 = makeStubExercise("ex1", "l1");
    const lesson = makeStubLesson("l1", { exerciseIds: ["ex1"] });
    const session = makeStubSession("s1", "l1", { currentStepIndex: 0 });
    const state = makeAdvanceState({ lessons: [lesson], exercises: [ex1], sessions: [session] });

    const result = computeAdvance(state, "s1", DEMO_USER_ID);
    expect(result.completed).toBe(true);
    expect(state.lessonSessions[0].state).toBe("completed");
  });

  it("completed result includes bandAdvanced: null when no band transition", () => {
    const ex1 = makeStubExercise("ex1", "l1");
    const lesson = makeStubLesson("l1", { exerciseIds: ["ex1"] });
    const session = makeStubSession("s1", "l1", { currentStepIndex: 0 });
    const state = makeAdvanceState({ lessons: [lesson], exercises: [ex1], sessions: [session] });

    const result = computeAdvance(state, "s1", DEMO_USER_ID);
    expect(result.completed).toBe(true);
    if (result.completed) {
      expect(result.bandAdvanced).toBeNull();
    }
  });
});

describe("computeAdvance — band advancement", () => {
  it("advances user band when all lessons in current band are completed", () => {
    const ex1 = makeStubExercise("ex1", "l1");
    // l1 is the only lesson in section sec-intro which belongs to Intro band
    const lesson = makeStubLesson("l1", {
      exerciseIds: ["ex1"],
      sectionId: "sec-intro",
      cefrBand: "Intro",
    });
    const section: AppState["courseSections"][0] = {
      id: "sec-intro",
      phase: "phase_1",
      label: "Intro Section",
      cefrBand: "Intro",
      ordering: 1,
    };
    const session = makeStubSession("s1", "l1", { currentStepIndex: 0 });
    const state = makeAdvanceState({
      lessons: [lesson],
      exercises: [ex1],
      sessions: [session],
      courseSections: [section],
    });

    const result = computeAdvance(state, "s1", DEMO_USER_ID);
    expect(result.completed).toBe(true);
    if (result.completed) {
      expect(result.bandAdvanced).toBe("A1 Review");
    }
    expect(state.users[0].currentBand).toBe("A1 Review");
  });
});

describe("computeAdvance — SRS update on session completion", () => {
  it("creates review schedules for all lesson itemIds when session completes", () => {
    const ex1 = makeStubExercise("ex1", "l1");
    const lesson = makeStubLesson("l1", { exerciseIds: ["ex1"], itemIds: ["item-a", "item-b"] });
    const session = makeStubSession("s1", "l1", { currentStepIndex: 0 });
    const state = makeAdvanceState({ lessons: [lesson], exercises: [ex1], sessions: [session] });

    computeAdvance(state, "s1", DEMO_USER_ID);
    expect(state.reviewSchedules).toHaveLength(2);
    const itemIds = state.reviewSchedules.map((r) => r.itemId);
    expect(itemIds).toContain("item-a");
    expect(itemIds).toContain("item-b");
  });
});

describe("computeAdvance — feedback step skip", () => {
  it("skips feedback step when current production step was completed", () => {
    const exProduction = makeStubExercise("ex-prod", "l1", { stepType: "production" });
    const exFeedback = makeStubExercise("ex-feedback", "l1", { stepType: "feedback" });
    const exTransfer = makeStubExercise("ex-transfer", "l1", { stepType: "transfer" });
    const lesson = makeStubLesson("l1", { exerciseIds: ["ex-prod", "ex-feedback", "ex-transfer"] });
    const session = makeStubSession("s1", "l1", {
      currentStepIndex: 0,
      completedStepIds: ["ex-prod"], // production was completed → skip feedback
    });
    const state = makeAdvanceState({ lessons: [lesson], exercises: [exProduction, exFeedback, exTransfer], sessions: [session] });

    const result = computeAdvance(state, "s1", DEMO_USER_ID);
    expect(result.completed).toBe(false);
    if (!result.completed) {
      // Should skip ex-feedback and land on ex-transfer
      expect(result.nextExerciseId).toBe("ex-transfer");
    }
    expect(state.lessonSessions[0].currentStepIndex).toBe(2);
  });

  it("does NOT skip feedback step when production was not completed", () => {
    const exProduction = makeStubExercise("ex-prod", "l1", { stepType: "production" });
    const exFeedback = makeStubExercise("ex-feedback", "l1", { stepType: "feedback" });
    const exTransfer = makeStubExercise("ex-transfer", "l1", { stepType: "transfer" });
    const lesson = makeStubLesson("l1", { exerciseIds: ["ex-prod", "ex-feedback", "ex-transfer"] });
    const session = makeStubSession("s1", "l1", {
      currentStepIndex: 0,
      completedStepIds: [], // production not completed → keep feedback
    });
    const state = makeAdvanceState({ lessons: [lesson], exercises: [exProduction, exFeedback, exTransfer], sessions: [session] });

    const result = computeAdvance(state, "s1", DEMO_USER_ID);
    expect(result.completed).toBe(false);
    if (!result.completed) {
      expect(result.nextExerciseId).toBe("ex-feedback");
    }
    expect(state.lessonSessions[0].currentStepIndex).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// SRS helpers
// ---------------------------------------------------------------------------

function makeSchedule(overrides: Partial<ReviewSchedule> = {}): ReviewSchedule {
  return {
    id: "review-test",
    itemId: "item-test",
    userId: DEMO_USER_ID,
    status: "exposed",
    intervalDays: 1,
    dueAt: new Date().toISOString(),
    lastResult: "success",
    timesSeen: 1,
    consecutiveSuccesses: 0,
    lapsesCount: 0,
    ...overrides,
  };
}

function makeState(schedules: ReviewSchedule[] = []): AppState {
  return {
    users: [],
    courseSections: [],
    lessons: [],
    languageItems: [],
    grammarPatterns: [],
    exercises: [],
    lessonSessions: [],
    attempts: [],
    feedbackEvents: [],
    reviewSchedules: schedules,
    errorProfiles: [],
    canDoStatements: [],
    placementTasks: [],
    skills: [],
    scenarios: [],
    scenarioChunks: [],
    misconceptions: [],
    learnerSkillProgress: [],
    learnerScenarioProgress: [],
    learnerChunkProgress: [],
  };
}

// ---------------------------------------------------------------------------
// reviewBand
// ---------------------------------------------------------------------------

describe("reviewBand", () => {
  it("returns acquisition for 0 consecutive successes", () => {
    expect(reviewBand({ consecutiveSuccesses: 0 })).toBe("acquisition");
  });

  it("returns acquisition for 2 consecutive successes", () => {
    expect(reviewBand({ consecutiveSuccesses: 2 })).toBe("acquisition");
  });

  it("returns consolidation at exactly 3 consecutive successes", () => {
    expect(reviewBand({ consecutiveSuccesses: 3 })).toBe("consolidation");
  });

  it("returns consolidation for 5 consecutive successes", () => {
    expect(reviewBand({ consecutiveSuccesses: 5 })).toBe("consolidation");
  });

  it("returns maintenance at exactly 6 consecutive successes", () => {
    expect(reviewBand({ consecutiveSuccesses: 6 })).toBe("maintenance");
  });

  it("returns maintenance for 10 consecutive successes", () => {
    expect(reviewBand({ consecutiveSuccesses: 10 })).toBe("maintenance");
  });
});

// ---------------------------------------------------------------------------
// nextInterval — band progression on correct answers
// ---------------------------------------------------------------------------

describe("nextInterval — correct answer advances band", () => {
  it("stays in acquisition when consecutive successes go from 1 to 2", () => {
    const result = nextInterval({ consecutiveSuccesses: 1, lapsesCount: 0 }, true);
    expect(result.band).toBe("acquisition");
    expect(result.consecutiveSuccesses).toBe(2);
  });

  it("advances from acquisition to consolidation at 3 consecutive successes", () => {
    const result = nextInterval({ consecutiveSuccesses: 2, lapsesCount: 0 }, true);
    expect(result.band).toBe("consolidation");
    expect(result.consecutiveSuccesses).toBe(3);
    expect(result.intervalDays).toBe(BAND_INTERVALS.consolidation[0]);
  });

  it("advances from consolidation to maintenance at 6 consecutive successes", () => {
    const result = nextInterval({ consecutiveSuccesses: 5, lapsesCount: 0 }, true);
    expect(result.band).toBe("maintenance");
    expect(result.consecutiveSuccesses).toBe(6);
    expect(result.intervalDays).toBe(BAND_INTERVALS.maintenance[0]);
  });

  it("already at maintenance with correct answer stays at maintenance", () => {
    const result = nextInterval({ consecutiveSuccesses: 8, lapsesCount: 0 }, true);
    expect(result.band).toBe("maintenance");
    expect(result.consecutiveSuccesses).toBe(9);
  });
});

// ---------------------------------------------------------------------------
// nextInterval — band demotion on wrong answers
// ---------------------------------------------------------------------------

describe("nextInterval — wrong answer demotes band", () => {
  it("demotes from consolidation to acquisition on a lapse", () => {
    // 3 consecutive successes = consolidation; one failure → consecutiveSuccesses - 3 = 0 → acquisition
    const result = nextInterval({ consecutiveSuccesses: 3, lapsesCount: 0 }, false);
    expect(result.band).toBe("acquisition");
    expect(result.lapsesCount).toBe(1);
    expect(result.intervalDays).toBe(BAND_INTERVALS.acquisition[0]);
  });

  it("demotes from maintenance to consolidation on a lapse", () => {
    // 6 consecutive successes = maintenance; failure subtracts 3 → 3 = consolidation
    const result = nextInterval({ consecutiveSuccesses: 6, lapsesCount: 0 }, false);
    expect(result.band).toBe("consolidation");
    expect(result.lapsesCount).toBe(1);
  });

  it("stays at acquisition floor — consecutiveSuccesses cannot go below 0", () => {
    const result = nextInterval({ consecutiveSuccesses: 0, lapsesCount: 0 }, false);
    expect(result.band).toBe("acquisition");
    expect(result.consecutiveSuccesses).toBe(0);
    expect(result.lapsesCount).toBe(1);
  });

  it("already at acquisition (1 success) with wrong answer stays at acquisition", () => {
    const result = nextInterval({ consecutiveSuccesses: 1, lapsesCount: 0 }, false);
    expect(result.band).toBe("acquisition");
    expect(result.consecutiveSuccesses).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// nextInterval — interval distances (correct further out than wrong)
// ---------------------------------------------------------------------------

describe("nextInterval — correct answer sets longer interval than wrong answer", () => {
  it("correct answer yields a longer interval than wrong answer from the same state", () => {
    const base = { consecutiveSuccesses: 1, lapsesCount: 0 };
    const correct = nextInterval(base, true);
    const wrong = nextInterval(base, false);
    expect(correct.intervalDays).toBeGreaterThan(wrong.intervalDays);
  });

  it("correct answer interval is at least 2 days", () => {
    const result = nextInterval({ consecutiveSuccesses: 1, lapsesCount: 0 }, true);
    expect(result.intervalDays).toBeGreaterThanOrEqual(2);
  });

  it("wrong answer sets intervalDays to the acquisition band start (1 day)", () => {
    const result = nextInterval({ consecutiveSuccesses: 1, lapsesCount: 0 }, false);
    expect(result.intervalDays).toBe(BAND_INTERVALS.acquisition[0]);
    expect(result.intervalDays).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// updateReviewForItem — integration through AppState
// ---------------------------------------------------------------------------

describe("updateReviewForItem — creates new schedule when none exists", () => {
  it("pushes a new ReviewSchedule on first Good grade", () => {
    const state = makeState();
    updateReviewForItem(state, "item-abc", 3, DEMO_USER_ID);
    expect(state.reviewSchedules).toHaveLength(1);
    const r = state.reviewSchedules[0];
    expect(r.itemId).toBe("item-abc");
    expect(r.lastResult).toBe("success");
    expect(r.consecutiveSuccesses).toBe(1);
    expect(r.lapsesCount).toBe(0);
    expect(new Date(r.dueAt).getTime()).toBeGreaterThan(Date.now());
    expect(r.stability).toBeCloseTo(initialStability(3), 4);
  });

  it("pushes a new ReviewSchedule on first Again grade", () => {
    const state = makeState();
    updateReviewForItem(state, "item-abc", 1, DEMO_USER_ID);
    const r = state.reviewSchedules[0];
    expect(r.lastResult).toBe("failure");
    expect(r.status).toBe("failed");
    expect(r.consecutiveSuccesses).toBe(0);
    expect(r.lapsesCount).toBe(1);
    expect(r.stability).toBeCloseTo(initialStability(1), 4);
  });

  it("Easy grade (4) gives higher initial stability than Again grade (1)", () => {
    const stateEasy = makeState();
    const stateAgain = makeState();
    updateReviewForItem(stateEasy, "item-abc", 4, DEMO_USER_ID);
    updateReviewForItem(stateAgain, "item-abc", 1, DEMO_USER_ID);
    expect(stateEasy.reviewSchedules[0].stability!).toBeGreaterThan(stateAgain.reviewSchedules[0].stability!);
    expect(stateEasy.reviewSchedules[0].intervalDays).toBeGreaterThan(stateAgain.reviewSchedules[0].intervalDays);
  });
});

describe("updateReviewForItem — updates existing schedule (FSRS migration path)", () => {
  it("recall on legacy entry (no stability) derives stability from intervalDays and grows it", () => {
    const existing = makeSchedule({ intervalDays: 7, consecutiveSuccesses: 3, lapsesCount: 0 });
    const state = makeState([existing]);
    updateReviewForItem(state, "item-test", 3, DEMO_USER_ID);
    const r = state.reviewSchedules[0];
    expect(r.stability).toBeDefined();
    expect(r.stability!).toBeGreaterThan(7); // S grew after recall
    expect(r.lastResult).toBe("success");
    expect(new Date(r.dueAt).getTime()).toBeGreaterThan(Date.now());
  });

  it("lapse reduces stability and marks status failed", () => {
    const existing = makeSchedule({ intervalDays: 14, consecutiveSuccesses: 5, lapsesCount: 0, stability: 14, difficulty: 5 });
    const state = makeState([existing]);
    updateReviewForItem(state, "item-test", 1, DEMO_USER_ID);
    const r = state.reviewSchedules[0];
    expect(r.status).toBe("failed");
    expect(r.lapsesCount).toBe(1);
    expect(r.stability!).toBeLessThan(14);
  });

  it("repeated lapse increments lapsesCount each time", () => {
    const existing = makeSchedule({ consecutiveSuccesses: 0, lapsesCount: 2, stability: 2, difficulty: 6 });
    const state = makeState([existing]);
    updateReviewForItem(state, "item-test", 1, DEMO_USER_ID);
    const r = state.reviewSchedules[0];
    expect(r.status).toBe("failed");
    expect(r.consecutiveSuccesses).toBe(0);
    expect(r.lapsesCount).toBe(3);
  });

  it("Good recall dueAt is further out than Again from the same state", () => {
    const stateGood = makeState([makeSchedule({ intervalDays: 4, stability: 4, difficulty: 5 })]);
    const stateAgain = makeState([makeSchedule({ intervalDays: 4, stability: 4, difficulty: 5 })]);
    updateReviewForItem(stateGood, "item-test", 3, DEMO_USER_ID);
    updateReviewForItem(stateAgain, "item-test", 1, DEMO_USER_ID);
    const goodDue = new Date(stateGood.reviewSchedules[0].dueAt).getTime();
    const againDue = new Date(stateAgain.reviewSchedules[0].dueAt).getTime();
    expect(goodDue).toBeGreaterThan(againDue);
  });
});

describe("autoGrade — maps communicativeSuccess + score to FSRSGrade", () => {
  it("score 0.95 with success → 3 (Good)", () => {
    expect(autoGrade(true, 0.95)).toBe(3);
  });
  it("score 0.75 with success → 2 (Hard)", () => {
    expect(autoGrade(true, 0.75)).toBe(2);
  });
  it("communicativeSuccess false → 1 (Again)", () => {
    expect(autoGrade(false, 0.5)).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// pickNextLesson — sequencer (Task 2)
// ---------------------------------------------------------------------------

function makeUser(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: DEMO_USER_ID,
    email: "test@example.com",
    currentBand: "Intro",
    goal: "",
    selfRatedCefr: "",
    duolingoStatus: "",
    lessonLength: "",
    skillFocus: [],
    overrideB1: false,
    ...overrides,
  };
}

function makeLesson(id: string, overrides: Partial<Lesson> = {}): Lesson {
  return {
    id,
    sectionId: "section-1",
    title: id,
    cefrBand: "Intro",
    targetSkills: [],
    prerequisiteTags: [],
    published: true,
    chapterLabel: "1",
    itemIds: [],
    grammarPatternIds: [],
    exerciseIds: [],
    stretchPreview: false,
    ...overrides,
  };
}

function makeSequencerState(
  lessons: Lesson[],
  completedLessonIds: string[],
  reviewSchedules: ReviewSchedule[] = [],
): AppState {
  const sessions: LessonSession[] = completedLessonIds.map((lessonId, i) => ({
    id: `session-done-${i}`,
    userId: DEMO_USER_ID,
    lessonId,
    currentStepIndex: 0,
    state: "completed" as const,
    completedStepIds: [],
    retryCounts: {},
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }));

  return {
    users: [makeUser()],
    courseSections: [],
    lessons,
    languageItems: [],
    grammarPatterns: [],
    exercises: [],
    lessonSessions: sessions,
    attempts: [],
    feedbackEvents: [],
    reviewSchedules,
    errorProfiles: [],
    canDoStatements: [],
    placementTasks: [],
    skills: [],
    scenarios: [],
    scenarioChunks: [],
    misconceptions: [],
    learnerSkillProgress: [],
    learnerScenarioProgress: [],
    learnerChunkProgress: [],
  };
}

describe("pickNextLesson — basic sequencing", () => {
  it("returns first available lesson when 0 sessions completed, isReview: false", () => {
    const lessons = [makeLesson("l1"), makeLesson("l2"), makeLesson("l3")];
    const state = makeSequencerState(lessons, []);
    const result = pickNextLesson(state, DEMO_USER_ID, null);
    expect(result).not.toBeNull();
    expect(result!.lessonId).toBe("l1");
    expect(result!.isReview).toBe(false);
  });

  it("skips completed lessons and picks the next uncompleted one", () => {
    const lessons = [makeLesson("l1"), makeLesson("l2"), makeLesson("l3")];
    const state = makeSequencerState(lessons, ["l1"]);
    const result = pickNextLesson(state, DEMO_USER_ID, null);
    expect(result!.lessonId).toBe("l2");
    expect(result!.isReview).toBe(false);
  });

  it("with due review items → isReview: true immediately (no session-count gate)", () => {
    const lessons = [
      makeLesson("l1", { itemIds: ["item-1"] }),
      makeLesson("l2", { itemIds: ["item-2"] }),
      makeLesson("l3"),
    ];
    const dueReview: ReviewSchedule = {
      id: "r1",
      itemId: "item-1",
      userId: DEMO_USER_ID,
      status: "failed",
      intervalDays: 1,
      dueAt: new Date(Date.now() - 1000).toISOString(), // overdue
      lastResult: "failure",
      timesSeen: 2,
      consecutiveSuccesses: 0,
      lapsesCount: 1,
    };
    // Even with 0 completed sessions, due items always trigger a review
    const state = makeSequencerState(lessons, [], [dueReview]);
    const result = pickNextLesson(state, DEMO_USER_ID, null);
    expect(result).not.toBeNull();
    expect(result!.isReview).toBe(true);
  });

  it("with due review items → isReview: true regardless of session count", () => {
    const lessons = [
      makeLesson("l1", { itemIds: ["item-1"] }),
      makeLesson("l2", { itemIds: ["item-2"] }),
      makeLesson("l3", { itemIds: ["item-3"] }),
      makeLesson("l4"),
    ];
    const dueReview: ReviewSchedule = {
      id: "r1",
      itemId: "item-1",
      userId: DEMO_USER_ID,
      status: "failed",
      intervalDays: 1,
      dueAt: new Date(Date.now() - 1000).toISOString(),
      lastResult: "failure",
      timesSeen: 2,
      consecutiveSuccesses: 0,
      lapsesCount: 1,
    };
    // 3 completed sessions — under old logic this would NOT trigger review; now it always does
    const state = makeSequencerState(lessons, ["l1", "l2", "l3"], [dueReview]);
    const result = pickNextLesson(state, DEMO_USER_ID, null);
    expect(result).not.toBeNull();
    expect(result!.isReview).toBe(true);
  });

  it("with a specific requestedLessonId → returns that lesson, isReview: false", () => {
    const lessons = [makeLesson("l1"), makeLesson("l2"), makeLesson("l3")];
    const state = makeSequencerState(lessons, []);
    const result = pickNextLesson(state, DEMO_USER_ID, "l3");
    expect(result).not.toBeNull();
    expect(result!.lessonId).toBe("l3");
    expect(result!.isReview).toBe(false);
  });

  it("with requestedLessonId that does not exist → returns null", () => {
    const lessons = [makeLesson("l1")];
    const state = makeSequencerState(lessons, []);
    const result = pickNextLesson(state, DEMO_USER_ID, "nonexistent");
    expect(result).toBeNull();
  });

  it("when all lessons in current band are completed → falls back to review candidates", () => {
    const lessons = [
      makeLesson("l1", { itemIds: ["item-1"] }),
      makeLesson("l2", { itemIds: ["item-2"] }),
    ];
    const dueReview: ReviewSchedule = {
      id: "r1",
      itemId: "item-1",
      userId: DEMO_USER_ID,
      status: "failed",
      intervalDays: 1,
      dueAt: new Date(Date.now() - 1000).toISOString(),
      lastResult: "failure",
      timesSeen: 2,
      consecutiveSuccesses: 0,
      lapsesCount: 1,
    };
    const state = makeSequencerState(lessons, ["l1", "l2"], [dueReview]);
    // All band lessons done, no stretch — falls back to reviewCandidates[0]
    const result = pickNextLesson(state, DEMO_USER_ID, null);
    expect(result).not.toBeNull();
    expect(result!.isReview).toBe(true);
  });

  it("review session picks the lesson whose items have the oldest due date (worst SRS score)", () => {
    // Two lessons covering different items; the one with the most-overdue item should rank first
    const lessons = [
      makeLesson("l-overdue", { itemIds: ["item-overdue"] }),
      makeLesson("l-recent", { itemIds: ["item-recent"] }),
    ];
    const overdueReview: ReviewSchedule = {
      id: "r-old",
      itemId: "item-overdue",
      userId: DEMO_USER_ID,
      status: "failed",
      intervalDays: 1,
      dueAt: new Date(Date.now() - 10 * 86400000).toISOString(), // 10 days overdue
      lastResult: "failure",
      timesSeen: 5,
      consecutiveSuccesses: 0,
      lapsesCount: 3,
    };
    const recentReview: ReviewSchedule = {
      id: "r-new",
      itemId: "item-recent",
      userId: DEMO_USER_ID,
      status: "failed",
      intervalDays: 1,
      dueAt: new Date(Date.now() - 1000).toISOString(), // barely overdue
      lastResult: "failure",
      timesSeen: 1,
      consecutiveSuccesses: 0,
      lapsesCount: 1,
    };
    const state = makeSequencerState(lessons, ["l-overdue", "l-recent"], [overdueReview, recentReview]);
    const result = pickNextLesson(state, DEMO_USER_ID, null);
    expect(result).not.toBeNull();
    expect(result!.isReview).toBe(true);
    // sortReviews sorts by dueAt ascending (oldest first), so the most-overdue lesson comes first
    expect(result!.lessonId).toBe("l-overdue");
  });
});

// ---------------------------------------------------------------------------
// pickNextLesson — first-run-through sequencing respects CourseSection.ordering
// (curriculum-decisions/0002 item A). Section ordering governs NEW-content
// selection only; it must NOT reorder the dynamic review path (ADR-015).
// ---------------------------------------------------------------------------

function makeSection(id: string, ordering: number, overrides: Partial<CourseSection> = {}): CourseSection {
  return {
    id,
    phase: "phase_1",
    label: id,
    cefrBand: "Intro",
    ordering,
    ...overrides,
  };
}

describe("pickNextLesson — section ordering (decision 0002 item A)", () => {
  it("serves new-content lessons in CourseSection.ordering order, not array position", () => {
    // Two sections in the same band; the array is deliberately mis-ordered so
    // array-position selection (the pre-fix behaviour) would pick the wrong one.
    const lessons = [
      makeLesson("l-late", { sectionId: "s-late" }), // ordering 2, but first in array
      makeLesson("l-early", { sectionId: "s-early" }), // ordering 1, but second in array
    ];
    const state = {
      ...makeSequencerState(lessons, []),
      courseSections: [makeSection("s-late", 2), makeSection("s-early", 1)],
    };
    const result = pickNextLesson(state, DEMO_USER_ID, null);
    expect(result).not.toBeNull();
    expect(result!.isReview).toBe(false);
    // Pre-fix this returns "l-late" (array[0]); the fix must return "l-early".
    expect(result!.lessonId).toBe("l-early");
  });

  it("preserves array order within a section and when ordering is equal (stable)", () => {
    const lessons = [
      makeLesson("l1", { sectionId: "s1" }),
      makeLesson("l2", { sectionId: "s1" }),
    ];
    const state = {
      ...makeSequencerState(lessons, []),
      courseSections: [makeSection("s1", 1)],
    };
    const result = pickNextLesson(state, DEMO_USER_ID, null);
    expect(result!.lessonId).toBe("l1");
  });

  it("degrades to array order when there are no courseSections (no regression)", () => {
    const lessons = [makeLesson("l1"), makeLesson("l2"), makeLesson("l3")];
    const state = makeSequencerState(lessons, []); // courseSections: []
    const result = pickNextLesson(state, DEMO_USER_ID, null);
    expect(result!.lessonId).toBe("l1");
  });

  it("does NOT apply section ordering to the review path (ADR-015 dynamism preserved)", () => {
    // Two equally-overlapping review candidates; array order is [l-B, l-A] but
    // section ordering would put l-A (ordering 1) first. The review path must
    // ignore section ordering and keep its own selection (array order here).
    const lessons = [
      makeLesson("l-B", { sectionId: "s-B", itemIds: ["item-B"] }), // section ordering 2
      makeLesson("l-A", { sectionId: "s-A", itemIds: ["item-A"] }), // section ordering 1
    ];
    const due = (id: string, itemId: string): ReviewSchedule => ({
      id,
      itemId,
      userId: DEMO_USER_ID,
      status: "failed",
      intervalDays: 1,
      dueAt: new Date(Date.now() - 1000).toISOString(),
      lastResult: "failure",
      timesSeen: 2,
      consecutiveSuccesses: 0,
      lapsesCount: 1,
    });
    const state = {
      ...makeSequencerState(lessons, ["l-B", "l-A"], [due("r-b", "item-B"), due("r-a", "item-A")]),
      courseSections: [makeSection("s-B", 2), makeSection("s-A", 1)],
    };
    const result = pickNextLesson(state, DEMO_USER_ID, null);
    expect(result).not.toBeNull();
    expect(result!.isReview).toBe(true);
    // If section ordering leaked into the review path, this would be "l-A".
    expect(result!.lessonId).toBe("l-B");
  });
});

// ---------------------------------------------------------------------------
// Phase 2.1 — SRS lapse cascading
// ---------------------------------------------------------------------------

describe("SRS lapse cascading — from consolidation", () => {
  it("two consecutive lapses from consolidation (3 successes) land at acquisition floor", () => {
    // Consolidation = consecutiveSuccesses 3–5
    const r1 = nextInterval({ consecutiveSuccesses: 3, lapsesCount: 0 }, false);
    // 3 - 3 = 0 → acquisition
    expect(r1.band).toBe("acquisition");
    expect(r1.consecutiveSuccesses).toBe(0);

    const r2 = nextInterval({ consecutiveSuccesses: r1.consecutiveSuccesses, lapsesCount: r1.lapsesCount }, false);
    // already at acquisition floor → stays at 0
    expect(r2.band).toBe("acquisition");
    expect(r2.consecutiveSuccesses).toBe(0);
  });
});

describe("SRS lapse cascading — acquisition floor", () => {
  it("5 consecutive wrong answers from acquisition floor stays at 0 consecutiveSuccesses", () => {
    let cs = 0;
    let lc = 0;
    for (let i = 0; i < 5; i++) {
      const r = nextInterval({ consecutiveSuccesses: cs, lapsesCount: lc }, false);
      cs = r.consecutiveSuccesses;
      lc = r.lapsesCount;
    }
    expect(cs).toBe(0);
    expect(reviewBand({ consecutiveSuccesses: cs })).toBe("acquisition");
    expect(lc).toBe(5);
  });
});

describe("SRS lapse cascading — acquisition → consolidation threshold", () => {
  it("exactly 3 consecutive correct answers from 0 reaches consolidation", () => {
    let cs = 0;
    for (let i = 0; i < 3; i++) {
      const r = nextInterval({ consecutiveSuccesses: cs, lapsesCount: 0 }, true);
      cs = r.consecutiveSuccesses;
    }
    expect(cs).toBe(3);
    expect(reviewBand({ consecutiveSuccesses: cs })).toBe("consolidation");
  });
});

// ---------------------------------------------------------------------------
// FSRS-5 pure function unit tests
// ---------------------------------------------------------------------------

describe("FSRS-5 — initialStability", () => {
  it("grade 1 (Again) → FSRS_W[0] ≈ 0.41", () => {
    expect(initialStability(1)).toBeCloseTo(0.4072, 4);
  });
  it("grade 4 (Easy) → FSRS_W[3] ≈ 15.47", () => {
    expect(initialStability(4)).toBeCloseTo(15.4722, 4);
  });
  it("stability increases monotonically with grade", () => {
    expect(initialStability(1)).toBeLessThan(initialStability(2));
    expect(initialStability(2)).toBeLessThan(initialStability(3));
    expect(initialStability(3)).toBeLessThan(initialStability(4));
  });
});

describe("FSRS-5 — initialDifficulty", () => {
  it("grade 4 (Easy) has lower difficulty than grade 1 (Again)", () => {
    expect(initialDifficulty(4)).toBeLessThan(initialDifficulty(1));
  });
  it("result is clamped between 1 and 10", () => {
    for (const g of [1, 2, 3, 4] as FSRSGrade[]) {
      const d = initialDifficulty(g);
      expect(d).toBeGreaterThanOrEqual(1);
      expect(d).toBeLessThanOrEqual(10);
    }
  });
});

describe("FSRS-5 — retrievability", () => {
  it("retrievability(S, S) === 0.9 exactly", () => {
    expect(retrievability(7, 7)).toBeCloseTo(0.9, 10);
  });
  it("retrievability(0, S) === 1.0", () => {
    expect(retrievability(0, 14)).toBeCloseTo(1.0, 10);
  });
  it("decreases as t increases beyond S", () => {
    expect(retrievability(14, 7)).toBeLessThan(0.9);
  });
});

describe("FSRS-5 — stabilityAfterRecall", () => {
  it("Hard < Easy < Good ordering for same state (FSRS-5 default weights)", () => {
    // With FSRS-5 default weights: Hard (w[15]=0.25) reduces growth most, Easy (w[16]=0.41)
    // reduces it less, Good (no modifier) grows most. Both modifiers are < 1.
    const [S, D, R] = [10, 5, 0.9];
    const sHard = stabilityAfterRecall(S, D, R, 2);
    const sGood = stabilityAfterRecall(S, D, R, 3);
    const sEasy = stabilityAfterRecall(S, D, R, 4);
    expect(sHard).toBeLessThan(sEasy);
    expect(sEasy).toBeLessThan(sGood);
  });
  it("stability always grows after recall (result > S)", () => {
    expect(stabilityAfterRecall(5, 5, 0.9, 3)).toBeGreaterThan(5);
  });
  it("high difficulty (D=9) grows less than low difficulty (D=2)", () => {
    const sLowD = stabilityAfterRecall(10, 2, 0.9, 3);
    const sHighD = stabilityAfterRecall(10, 9, 0.9, 3);
    expect(sLowD).toBeGreaterThan(sHighD);
  });
});

describe("FSRS-5 — stabilityAfterLapse", () => {
  it("result is less than input S", () => {
    const newS = stabilityAfterLapse(14, 5, 0.9);
    expect(newS).toBeLessThan(14);
  });
  it("result is at least 0.1", () => {
    expect(stabilityAfterLapse(0.1, 10, 0.1)).toBeGreaterThanOrEqual(0.1);
  });
});

describe("FSRS-5 — updateDifficulty", () => {
  it("Again/Hard raises difficulty", () => {
    const d = 5;
    expect(updateDifficulty(d, 1)).toBeGreaterThan(d);
    expect(updateDifficulty(d, 2)).toBeGreaterThan(d);
  });
  it("Easy lowers difficulty", () => {
    expect(updateDifficulty(5, 4)).toBeLessThan(5);
  });
  it("result is clamped between 1 and 10", () => {
    expect(updateDifficulty(1, 1)).toBeGreaterThanOrEqual(1);
    expect(updateDifficulty(10, 4)).toBeLessThanOrEqual(10);
  });
});

describe("FSRS-5 — nextFSRSInterval", () => {
  it("rounds to nearest integer", () => {
    expect(nextFSRSInterval(3.6)).toBe(4);
    expect(nextFSRSInterval(3.4)).toBe(3);
  });
  it("minimum is 1", () => {
    expect(nextFSRSInterval(0.1)).toBe(1);
  });
  it("maximum is 365", () => {
    expect(nextFSRSInterval(1000)).toBe(365);
  });
});

// ---------------------------------------------------------------------------
// Phase 2.2 — Overdue priority
// ---------------------------------------------------------------------------

describe("overdue priority — sortReviews via pickNextLesson", () => {
  it("orders by dueAt ascending so the most-overdue item lesson is selected first", () => {
    // NOTE: §9.5 of the curriculum plan mentions re-prioritisation for items overdue >14 days.
    // lib/logic.ts sortReviews() does NOT implement a special 14-day threshold — it sorts
    // by dueAt ascending with failed status as a tiebreaker. A 14-day cutoff would need
    // a dedicated comparator branch if ever required.
    // TODO: Consider adding 14-day re-prioritisation if pedagogical requirements change.
    const lessons = [
      makeLesson("l-oldest", { itemIds: ["item-oldest"] }),
      makeLesson("l-recent", { itemIds: ["item-recent"] }),
    ];
    const oldest: ReviewSchedule = {
      id: "r-old", itemId: "item-oldest", userId: DEMO_USER_ID,
      status: "exposed", intervalDays: 1,
      dueAt: new Date(Date.now() - 20 * 86400000).toISOString(),
      lastResult: "failure", timesSeen: 3, consecutiveSuccesses: 0, lapsesCount: 2,
    };
    const recent: ReviewSchedule = {
      id: "r-new", itemId: "item-recent", userId: DEMO_USER_ID,
      status: "exposed", intervalDays: 1,
      dueAt: new Date(Date.now() - 1000).toISOString(),
      lastResult: "failure", timesSeen: 1, consecutiveSuccesses: 0, lapsesCount: 1,
    };
    const state = makeSequencerState(lessons, ["l-oldest", "l-recent"], [oldest, recent]);
    const result = pickNextLesson(state, DEMO_USER_ID, null);
    expect(result?.isReview).toBe(true);
    expect(result?.lessonId).toBe("l-oldest");
  });
});

// ---------------------------------------------------------------------------
// ADR-015 — item-centric, varied review composition
// ---------------------------------------------------------------------------

function dueSched(itemId: string, overrides: Partial<ReviewSchedule> = {}): ReviewSchedule {
  return makeSchedule({
    id: `r-${itemId}`,
    itemId,
    dueAt: new Date(Date.now() - 1000).toISOString(),
    status: "stable",
    ...overrides,
  });
}

describe("formatBand — desirable-difficulty ladder", () => {
  it("returns the recall band for failed items regardless of stability", () => {
    expect(formatBand({ status: "failed", stability: 100 })).toEqual(["retrieval", "controlled_practice"]);
  });
  it("returns the recall band for low stability", () => {
    expect(formatBand({ status: "stable", stability: 3 })).toEqual(["retrieval", "controlled_practice"]);
  });
  it("returns the mid band for mid stability", () => {
    expect(formatBand({ status: "stable", stability: 15 })).toEqual(["controlled_practice", "production"]);
  });
  it("returns the production/transfer band for high stability", () => {
    expect(formatBand({ status: "stable", stability: 50 })).toEqual(["production", "transfer"]);
  });
  it("treats missing stability as weakest (recall band)", () => {
    expect(formatBand({ status: "stable" })).toEqual(["retrieval", "controlled_practice"]);
  });
  it("every band is a subset of SELF_RATING_STEP_TYPES", () => {
    for (const sched of [
      { status: "failed" as const }, { status: "stable" as const, stability: 3 },
      { status: "stable" as const, stability: 15 }, { status: "stable" as const, stability: 50 },
    ]) {
      for (const st of formatBand(sched)) expect(SELF_RATING_STEP_TYPES.has(st)).toBe(true);
    }
  });
});

describe("composeReviewExercises — item-centric review set", () => {
  it("picks a different authored exercise across successive reviews (anti-repeat rotation)", () => {
    const exA1 = makeStubExercise("ex-a1", "l1", { stepType: "controlled_practice", targetItemIds: ["item-a"] });
    const exA2 = makeStubExercise("ex-a2", "l2", { stepType: "controlled_practice", targetItemIds: ["item-a"] });
    const lessons = [makeStubLesson("l1", { exerciseIds: ["ex-a1"] }), makeStubLesson("l2", { exerciseIds: ["ex-a2"] })];
    const state = makeAdvanceState({ lessons, exercises: [exA1, exA2] });

    state.reviewSchedules = [dueSched("item-a", { timesSeen: 0 })];
    expect(composeReviewExercises(state, DEMO_USER_ID)).toEqual(["ex-a1"]);
    state.reviewSchedules = [dueSched("item-a", { timesSeen: 1 })];
    expect(composeReviewExercises(state, DEMO_USER_ID)).toEqual(["ex-a2"]);
  });

  it("falls back to the sole authored exercise when an item appears in only one", () => {
    const exA1 = makeStubExercise("ex-a1", "l1", { stepType: "controlled_practice", targetItemIds: ["item-a"] });
    const lessons = [makeStubLesson("l1", { exerciseIds: ["ex-a1"] })];
    const state = makeAdvanceState({ lessons, exercises: [exA1] });
    state.reviewSchedules = [dueSched("item-a", { timesSeen: 5 })];
    expect(composeReviewExercises(state, DEMO_USER_ID)).toEqual(["ex-a1"]);
  });

  it("restricts the pool to SELF_RATING_STEP_TYPES (never grades an item off an input step)", () => {
    const exIn = makeStubExercise("ex-in", "l1", { stepType: "input", targetItemIds: ["item-b"] });
    const exCp = makeStubExercise("ex-cp", "l1", { stepType: "controlled_practice", targetItemIds: ["item-b"] });
    const lessons = [makeStubLesson("l1", { exerciseIds: ["ex-in", "ex-cp"] })];
    const state = makeAdvanceState({ lessons, exercises: [exIn, exCp] });
    state.reviewSchedules = [dueSched("item-b")];
    expect(composeReviewExercises(state, DEMO_USER_ID)).toEqual(["ex-cp"]);
  });

  it("skips an item whose only exercises are non-self-rating", () => {
    const exIn = makeStubExercise("ex-in", "l1", { stepType: "input", targetItemIds: ["item-b"] });
    const lessons = [makeStubLesson("l1", { exerciseIds: ["ex-in"] })];
    const state = makeAdvanceState({ lessons, exercises: [exIn] });
    state.reviewSchedules = [dueSched("item-b")];
    expect(composeReviewExercises(state, DEMO_USER_ID)).toEqual([]);
  });

  it("honours the format band: strong items get transfer, weak items get recall", () => {
    const exRet = makeStubExercise("ex-c-ret", "l1", { stepType: "retrieval", targetItemIds: ["item-c"] });
    const exTr = makeStubExercise("ex-c-tr", "l2", { stepType: "transfer", targetItemIds: ["item-c"] });
    const lessons = [makeStubLesson("l1", { exerciseIds: ["ex-c-ret"] }), makeStubLesson("l2", { exerciseIds: ["ex-c-tr"] })];
    const state = makeAdvanceState({ lessons, exercises: [exRet, exTr] });

    state.reviewSchedules = [dueSched("item-c", { status: "stable", stability: 60, timesSeen: 0 })];
    expect(composeReviewExercises(state, DEMO_USER_ID)).toEqual(["ex-c-tr"]);
    state.reviewSchedules = [dueSched("item-c", { status: "stable", stability: 2, timesSeen: 0 })];
    expect(composeReviewExercises(state, DEMO_USER_ID)).toEqual(["ex-c-ret"]);
  });

  it("emits a shared exercise once when it covers two due items", () => {
    const exAB = makeStubExercise("ex-ab", "l1", { stepType: "controlled_practice", targetItemIds: ["item-a", "item-b"] });
    const lessons = [makeStubLesson("l1", { exerciseIds: ["ex-ab"] })];
    const state = makeAdvanceState({ lessons, exercises: [exAB] });
    state.reviewSchedules = [dueSched("item-a"), dueSched("item-b")];
    expect(composeReviewExercises(state, DEMO_USER_ID)).toEqual(["ex-ab"]);
  });

  it("caps the session at REVIEW_SESSION_MAX, one graded exercise per item", () => {
    const exercises: Exercise[] = [];
    const schedules: ReviewSchedule[] = [];
    for (let i = 0; i < 9; i++) {
      exercises.push(makeStubExercise(`ex-${i}`, `l-${i}`, { stepType: "controlled_practice", targetItemIds: [`item-${i}`] }));
      schedules.push(dueSched(`item-${i}`, { dueAt: new Date(Date.now() - (100 - i) * 1000).toISOString() }));
    }
    const lessons = exercises.map((e) => makeStubLesson(e.lessonId, { exerciseIds: [e.id] }));
    const state = makeAdvanceState({ lessons, exercises });
    state.reviewSchedules = schedules;
    const result = composeReviewExercises(state, DEMO_USER_ID);
    expect(result).toHaveLength(REVIEW_SESSION_MAX);
    expect(new Set(result).size).toBe(REVIEW_SESSION_MAX);
  });

  it("interleaves: avoids two consecutive exercises from the same origin lesson", () => {
    // Two items both authored in l1, one in l2. Greedy interleave must not place
    // the two l1 exercises adjacently.
    const exA = makeStubExercise("ex-a", "l1", { stepType: "controlled_practice", targetItemIds: ["item-a"] });
    const exB = makeStubExercise("ex-b", "l1", { stepType: "controlled_practice", targetItemIds: ["item-b"] });
    const exC = makeStubExercise("ex-c", "l2", { stepType: "controlled_practice", targetItemIds: ["item-c"] });
    const lessons = [makeStubLesson("l1", { exerciseIds: ["ex-a", "ex-b"] }), makeStubLesson("l2", { exerciseIds: ["ex-c"] })];
    const state = makeAdvanceState({ lessons, exercises: [exA, exB, exC] });
    state.reviewSchedules = [
      dueSched("item-a", { dueAt: new Date(Date.now() - 3000).toISOString() }),
      dueSched("item-b", { dueAt: new Date(Date.now() - 2000).toISOString() }),
      dueSched("item-c", { dueAt: new Date(Date.now() - 1000).toISOString() }),
    ];
    const result = composeReviewExercises(state, DEMO_USER_ID);
    expect(result).toHaveLength(3);
    const lessonOf = (id: string) => state.exercises.find((e) => e.id === id)!.lessonId;
    for (let i = 1; i < result.length; i++) {
      expect(lessonOf(result[i])).not.toBe(lessonOf(result[i - 1]));
    }
  });

  it("every emitted exercise has a stepType in SELF_RATING_STEP_TYPES (FSRS invariant)", () => {
    const exercises = [
      makeStubExercise("ex-ret", "l1", { stepType: "retrieval", targetItemIds: ["item-a"] }),
      makeStubExercise("ex-in", "l1", { stepType: "input", targetItemIds: ["item-a"] }),
      makeStubExercise("ex-tr", "l2", { stepType: "transfer", targetItemIds: ["item-b"] }),
      makeStubExercise("ex-fb", "l2", { stepType: "feedback", targetItemIds: ["item-b"] }),
    ];
    const lessons = [makeStubLesson("l1", { exerciseIds: ["ex-ret", "ex-in"] }), makeStubLesson("l2", { exerciseIds: ["ex-tr", "ex-fb"] })];
    const state = makeAdvanceState({ lessons, exercises });
    state.reviewSchedules = [dueSched("item-a", { stability: 2 }), dueSched("item-b", { stability: 60 })];
    const result = composeReviewExercises(state, DEMO_USER_ID);
    for (const id of result) {
      const ex = state.exercises.find((e) => e.id === id)!;
      expect(SELF_RATING_STEP_TYPES.has(ex.stepType)).toBe(true);
    }
  });

  it("ignores exercises from unpublished lessons", () => {
    const exPub = makeStubExercise("ex-pub", "l1", { stepType: "controlled_practice", targetItemIds: ["item-a"] });
    const exUnpub = makeStubExercise("ex-unpub", "l2", { stepType: "controlled_practice", targetItemIds: ["item-a"] });
    const lessons = [
      makeStubLesson("l1", { exerciseIds: ["ex-pub"] }),
      makeStubLesson("l2", { exerciseIds: ["ex-unpub"], published: false }),
    ];
    const state = makeAdvanceState({ lessons, exercises: [exPub, exUnpub] });
    // timesSeen would rotate to the second candidate if the unpublished one counted.
    state.reviewSchedules = [dueSched("item-a", { timesSeen: 1 })];
    expect(composeReviewExercises(state, DEMO_USER_ID)).toEqual(["ex-pub"]);
  });

  it("returns [] when no items are due", () => {
    const exA = makeStubExercise("ex-a", "l1", { stepType: "controlled_practice", targetItemIds: ["item-a"] });
    const lessons = [makeStubLesson("l1", { exerciseIds: ["ex-a"] })];
    const state = makeAdvanceState({ lessons, exercises: [exA] });
    state.reviewSchedules = [dueSched("item-a", { status: "stable", dueAt: new Date(Date.now() + 86400000).toISOString() })];
    expect(composeReviewExercises(state, DEMO_USER_ID)).toEqual([]);
  });
});

describe("selectSessionExercises — review vs lesson playback", () => {
  const exL = makeStubExercise("ex-l", "l1", {});
  const exR1 = makeStubExercise("ex-r1", "l2", {});
  const exR2 = makeStubExercise("ex-r2", "l3", {});
  const lessons = [makeStubLesson("l1", { exerciseIds: ["ex-l"] })];
  const state = makeAdvanceState({ lessons, exercises: [exL, exR1, exR2] });

  it("plays the lesson's own steps for a normal session", () => {
    expect(selectSessionExercises(state, { lessonId: "l1" }).map((e) => e.id)).toEqual(["ex-l"]);
  });
  it("plays the composed review set when reviewExerciseIds is present", () => {
    expect(
      selectSessionExercises(state, { lessonId: "l1", reviewExerciseIds: ["ex-r1", "ex-r2"] }).map((e) => e.id)
    ).toEqual(["ex-r1", "ex-r2"]);
  });
  it("filters out review ids that no longer resolve", () => {
    expect(
      selectSessionExercises(state, { lessonId: "l1", reviewExerciseIds: ["ex-r1", "ghost"] }).map((e) => e.id)
    ).toEqual(["ex-r1"]);
  });
  it("falls back to the anchor lesson when the whole composition is stale", () => {
    expect(
      selectSessionExercises(state, { lessonId: "l1", reviewExerciseIds: ["ghost"] }).map((e) => e.id)
    ).toEqual(["ex-l"]);
  });
});

describe("computeAdvance — review session walks the composed set", () => {
  it("advances through reviewExerciseIds, not the (shorter) anchor lesson", () => {
    // Anchor lesson has a single step; the composed review set has two steps
    // drawn from other lessons. Before ADR-015 wired computeAdvance to the
    // composed list, the first advance would wrongly complete at the anchor's
    // length of 1.
    const exAnchor = makeStubExercise("ex-anchor", "l1", { stepType: "controlled_practice" });
    const exR1 = makeStubExercise("ex-r1", "l2", { stepType: "controlled_practice" });
    const exR2 = makeStubExercise("ex-r2", "l3", { stepType: "transfer" });
    const lessons = [
      makeStubLesson("l1", { exerciseIds: ["ex-anchor"] }),
      makeStubLesson("l2", { exerciseIds: ["ex-r1"] }),
      makeStubLesson("l3", { exerciseIds: ["ex-r2"] }),
    ];
    const session = makeStubSession("s1", "l1", {
      currentStepIndex: 0,
      isReview: true,
      reviewExerciseIds: ["ex-r1", "ex-r2"],
    });
    const state = makeAdvanceState({ lessons, exercises: [exAnchor, exR1, exR2], sessions: [session] });

    const first = computeAdvance(state, "s1", DEMO_USER_ID);
    expect(first.completed).toBe(false);
    if (!first.completed) expect(first.nextExerciseId).toBe("ex-r2");
    expect(state.lessonSessions[0].currentStepIndex).toBe(1);

    const second = computeAdvance(state, "s1", DEMO_USER_ID);
    expect(second.completed).toBe(true);
    expect(state.lessonSessions[0].state).toBe("completed");
  });
});

// ---------------------------------------------------------------------------
// Phase 2.3 — Mastery downgrade (design documentation)
// ---------------------------------------------------------------------------

describe("computeDashboard mastery — design documentation", () => {
  it("computeDashboard returns canDoStatements unchanged — mastery updates only happen in computeAdvance", () => {
    // NOTE: computeDashboard does NOT recalculate masteryState from recent attempts.
    // Mastery is only updated by updateCanDoMastery() which is called from computeAdvance()
    // when a session completes. A failed attempt does NOT downgrade masteryState to in_progress.
    // This is by design: mastery tracks lesson completion milestones, not individual attempts.
    // TODO: If recency-sensitive mastery downgrade is needed, implement it in computeAdvance
    // or a separate updateMasteryFromAttempt() helper and add tests at that point.
    const canDo = makeCanDo("cd1", ["sec-1"], "secure");
    const state = makeDashboardState({ canDos: [canDo] });
    const result = computeDashboard(state, DEMO_USER_ID);
    // secure stays secure regardless of recent attempts
    expect(result.canDoStatements[0].masteryState).toBe("secure");
  });
});

// ---------------------------------------------------------------------------
// Phase 2.5 — Error-tag assignment (design documentation)
// ---------------------------------------------------------------------------

describe("scoreVariantAttempt — error tagging design note", () => {
  it("returns correct:false with no targetError field — error tagging is not in scoreVariantAttempt", () => {
    // NOTE: scoreVariantAttempt returns { correct: boolean, reason?: string }.
    // errorType (verb_form, word_order, etc.) is assigned by the private errorTypeForAttempt()
    // and surfaced through evaluateExerciseDeterministically(). scoreVariantAttempt is a
    // lower-level check that does not assign error types.
    // TODO: Export errorTypeForAttempt as a pure helper if per-error-type unit tests are needed.
    const result = scoreVariantAttempt("exercise-not-in-table", "ik koop schoen", ["ik koop schoenen"], []);
    expect(result.correct).toBe(false);
    expect("targetError" in result).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Phase 2.7 — scorePronunciationAttempt
// ---------------------------------------------------------------------------

function makePronunciationResult(accuracy: number, wordAccuracies: number[] = []): PronunciationResult {
  return {
    transcript: "test",
    scores: { accuracy },
    words: wordAccuracies.map((a, i) => ({ word: `word${i}`, accuracy: a })),
  };
}

describe("scorePronunciationAttempt — threshold boundary", () => {
  it("passes when accuracy equals PRONUNCIATION_PASS_THRESHOLD", () => {
    const result = scorePronunciationAttempt(makePronunciationResult(PRONUNCIATION_PASS_THRESHOLD));
    expect(result.passes).toBe(true);
  });

  it("fails when accuracy is one point below PRONUNCIATION_PASS_THRESHOLD", () => {
    const result = scorePronunciationAttempt(makePronunciationResult(PRONUNCIATION_PASS_THRESHOLD - 1));
    expect(result.passes).toBe(false);
  });

  it("passes when accuracy is above threshold", () => {
    const result = scorePronunciationAttempt(makePronunciationResult(95));
    expect(result.passes).toBe(true);
  });

  it("returns at most 3 weak words sorted by accuracy ascending", () => {
    const result = scorePronunciationAttempt(
      makePronunciationResult(60, [20, 90, 10, 30, 5])
    );
    expect(result.passes).toBe(false);
    expect(result.weakWords).toHaveLength(3);
    // sorted ascending: 5, 10, 20 → word4, word2, word0
    expect(result.weakWords[0]).toBe("word4"); // accuracy 5 — lowest
  });

  it("returns empty weakWords array when all words pass threshold", () => {
    const result = scorePronunciationAttempt(
      makePronunciationResult(PRONUNCIATION_PASS_THRESHOLD - 1, [85, 90, 95])
    );
    expect(result.weakWords).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// Phase 3.1 — exerciseStrands
// ---------------------------------------------------------------------------

describe("exerciseStrands — meaning_input group", () => {
  it("input → [meaning_input]", () => {
    expect(exerciseStrands(makeStubExercise("ex1", "l1", { stepType: "input" }))).toEqual(["meaning_input"]);
  });

  it("comprehension_task → [meaning_input]", () => {
    expect(exerciseStrands(makeStubExercise("ex1", "l1", { stepType: "comprehension_task" }))).toEqual(["meaning_input"]);
  });
});

describe("exerciseStrands — meaning_output group", () => {
  it("production → [meaning_output]", () => {
    expect(exerciseStrands(makeStubExercise("ex1", "l1", { stepType: "production" }))).toEqual(["meaning_output"]);
  });

  it("transfer → [meaning_output]", () => {
    expect(exerciseStrands(makeStubExercise("ex1", "l1", { stepType: "transfer" }))).toEqual(["meaning_output"]);
  });
});

describe("exerciseStrands — conversation (double-counts)", () => {
  it("conversation → [meaning_output, fluency]", () => {
    const strands = exerciseStrands(makeStubExercise("ex1", "l1", { stepType: "conversation" }));
    expect(strands).toContain("meaning_output");
    expect(strands).toContain("fluency");
    expect(strands).toHaveLength(2);
  });
});

describe("exerciseStrands — language_focused group", () => {
  it("noticing → [language_focused]", () => {
    expect(exerciseStrands(makeStubExercise("ex1", "l1", { stepType: "noticing" }))).toEqual(["language_focused"]);
  });

  it("focus_on_form → [language_focused]", () => {
    expect(exerciseStrands(makeStubExercise("ex1", "l1", { stepType: "focus_on_form" }))).toEqual(["language_focused"]);
  });

  it("controlled_practice without pronunciationRef → [language_focused]", () => {
    expect(exerciseStrands(makeStubExercise("ex1", "l1", { stepType: "controlled_practice" }))).toEqual(["language_focused"]);
  });

  it("controlled_practice with pronunciationRef → [language_focused, fluency]", () => {
    const strands = exerciseStrands(makeStubExercise("ex1", "l1", { stepType: "controlled_practice", pronunciationRef: "goedemorgen" }));
    expect(strands).toContain("language_focused");
    expect(strands).toContain("fluency");
    expect(strands).toHaveLength(2);
  });
});

describe("exerciseStrands — fluency group", () => {
  it("retrieval → [fluency]", () => {
    expect(exerciseStrands(makeStubExercise("ex1", "l1", { stepType: "retrieval" }))).toEqual(["fluency"]);
  });
});

describe("exerciseStrands — uncounted steps", () => {
  it("feedback → []", () => {
    expect(exerciseStrands(makeStubExercise("ex1", "l1", { stepType: "feedback" }))).toEqual([]);
  });

  it("reflection → []", () => {
    expect(exerciseStrands(makeStubExercise("ex1", "l1", { stepType: "reflection" }))).toEqual([]);
  });
});

describe("exerciseStrands — pronunciationRef adds language_focused", () => {
  it("retrieval + pronunciationRef → [fluency, language_focused]", () => {
    const strands = exerciseStrands(makeStubExercise("ex1", "l1", { stepType: "retrieval", pronunciationRef: "dag" }));
    expect(strands).toContain("fluency");
    expect(strands).toContain("language_focused");
  });

  it("production + pronunciationRef → [meaning_output, language_focused]", () => {
    const strands = exerciseStrands(makeStubExercise("ex1", "l1", { stepType: "production", pronunciationRef: "dag" }));
    expect(strands).toContain("meaning_output");
    expect(strands).toContain("language_focused");
    expect(strands).not.toContain("fluency");
  });
});

// ---------------------------------------------------------------------------
// transcriptSimilarity — edge cases (Task 4)
// ---------------------------------------------------------------------------

describe("transcriptSimilarity — edge cases", () => {
  it("exact match → distance 0, ratio 0", () => {
    const result = transcriptSimilarity("ik ben blij", ["ik ben blij"]);
    expect(result.distance).toBe(0);
    expect(result.ratio).toBe(0);
  });

  it("empty string input vs non-empty target → distance equals target length", () => {
    const target = "hoe gaat het";
    const result = transcriptSimilarity("", [target]);
    // normalize("") === "" and normalize(target) has some length
    const expectedDistance = normalize(target).length;
    expect(result.distance).toBe(expectedDistance);
  });

  it("single-character typo → ratio below 0.3", () => {
    // "hoe gaat het" vs "hoe gaaf het" — one character off
    const result = transcriptSimilarity("hoe gaaf het", ["hoe gaat het"]);
    expect(result.ratio).toBeLessThan(0.3);
  });

  it("completely different strings → ratio near 1.0", () => {
    const result = transcriptSimilarity("xyz", ["abcdefghij"]);
    expect(result.ratio).toBeGreaterThan(0.7);
  });

  it("multiple candidates → returns the closest (lowest ratio) one", () => {
    const result = transcriptSimilarity("ik ben blij", [
      "goedemorgen hoe is het",
      "ik ben blij",
      "tot ziens",
    ]);
    expect(result.target).toBe("ik ben blij");
    expect(result.ratio).toBe(0);
  });

  it("input that contains the target as substring → distance 0 via short-circuit", () => {
    // normalizedInput.includes(normalizedTarget) short-circuit should fire
    const result = transcriptSimilarity("ja ik ben blij vandaag", ["ik ben blij"]);
    expect(result.distance).toBe(0);
    expect(result.ratio).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// firstMismatchSegment — edge cases (Task 5)
// ---------------------------------------------------------------------------

describe("firstMismatchSegment", () => {
  it("identical strings → returns null", () => {
    expect(firstMismatchSegment("ik woon hier", "ik woon hier")).toBeNull();
  });

  it("punctuation differences only (normalized away) → returns null", () => {
    expect(firstMismatchSegment("ik woon hier.", "ik woon hier")).toBeNull();
  });

  it("first word differs → position 1 with correct inputWord and targetWord", () => {
    const result = firstMismatchSegment("jij woon hier", "ik woon hier");
    expect(result).not.toBeNull();
    expect(result!.position).toBe(1);
    expect(result!.inputWord).toBe("jij");
    expect(result!.targetWord).toBe("ik");
  });

  it("middle word differs → correct position reported", () => {
    const result = firstMismatchSegment("ik heb hier", "ik woon hier");
    expect(result).not.toBeNull();
    expect(result!.position).toBe(2);
    expect(result!.inputWord).toBe("heb");
    expect(result!.targetWord).toBe("woon");
  });

  it("input has extra trailing word → returns mismatch with targetWord empty string", () => {
    const result = firstMismatchSegment("ik woon hier echt", "ik woon hier");
    expect(result).not.toBeNull();
    expect(result!.position).toBe(4);
    expect(result!.inputWord).toBe("echt");
    expect(result!.targetWord).toBe("");
  });

  it("target has extra trailing word → inputWord is empty string at that position", () => {
    const result = firstMismatchSegment("ik woon hier", "ik woon hier echt");
    expect(result).not.toBeNull();
    expect(result!.position).toBe(4);
    expect(result!.inputWord).toBe("");
    expect(result!.targetWord).toBe("echt");
  });
});

// ---------------------------------------------------------------------------
// evaluateExerciseDeterministically — tap_sound_match explanation branching
//
// Regression test for the fix that made feedback context-aware: phoneme
// exercises get English sound-focused feedback; semantic noticing exercises
// get Dutch category-focused feedback using the soundCueLabel.
// ---------------------------------------------------------------------------

function makeTapExercise(overrides: Partial<Exercise>): Exercise {
  return {
    id: "ex-tap",
    lessonId: "lesson-test",
    stepType: "noticing",
    interactionMode: "tap_sound_match",
    prompt: "Lees opnieuw. Tik elke uitdrukking aan.",
    expectedOutputs: ["Ik vind dat", "Naar mijn mening"],
    allowedVariants: [],
    scoringMode: "exact",
    targetItemIds: [],
    correctTokens: ["Ik vind dat", "Naar mijn mening"],
    displayTokens: ["Ik vind dat", "Naar mijn mening", "Ik denk dat"],
    soundCueLabel: "opiniefrase",
    ...overrides,
  };
}

describe("evaluateExerciseDeterministically — tap_sound_match explanation", () => {
  it("semantic noticing: perfect answer → Dutch category explanation using soundCueLabel", () => {
    const ex = makeTapExercise({});
    const result = evaluateExerciseDeterministically("Ik vind dat,Naar mijn mening", ex);
    expect(result.explanation).toBe("Goed — je hebt ze allemaal gevonden.");
    expect(result.communicativeSuccess).toBe(true);
  });

  it("semantic noticing: wrong answer → Dutch correction listing correct tokens", () => {
    const ex = makeTapExercise({});
    const result = evaluateExerciseDeterministically("Ik vind dat", ex);
    expect(result.explanation).toContain("De juiste uitdrukkingen");
    expect(result.explanation).toContain("Naar mijn mening");
    expect(result.communicativeSuccess).toBe(false);
  });

  it("phoneme exercise: perfect answer → English sound explanation", () => {
    const ex = makeTapExercise({
      soundCuePhonemeIpa: "ɣ",
      soundCueLabel: "g",
      correctTokens: ["goed", "gaan"],
      displayTokens: ["goed", "gaan", "hoe"],
      expectedOutputs: ["goed", "gaan"],
    });
    const result = evaluateExerciseDeterministically("goed,gaan", ex);
    expect(result.explanation).toBe("All words containing the target sound were selected.");
    expect(result.communicativeSuccess).toBe(true);
  });

  it("phoneme exercise: wrong answer → English target-words correction", () => {
    const ex = makeTapExercise({
      soundCuePhonemeIpa: "ɣ",
      soundCueLabel: "g",
      correctTokens: ["goed", "gaan"],
      displayTokens: ["goed", "gaan", "hoe"],
      expectedOutputs: ["goed", "gaan"],
    });
    const result = evaluateExerciseDeterministically("goed", ex);
    expect(result.explanation).toContain("Target words");
    expect(result.communicativeSuccess).toBe(false);
  });

  it("semantic noticing: falls back gracefully when soundCueLabel is absent", () => {
    const ex = makeTapExercise({ soundCueLabel: undefined });
    const result = evaluateExerciseDeterministically("Ik vind dat,Naar mijn mening", ex);
    expect(result.explanation).toBe("Goed — je hebt ze allemaal gevonden.");
  });
});

// ---------------------------------------------------------------------------
// buildAnnotatedSpans — structured error → span conversion
// ---------------------------------------------------------------------------

import { buildAnnotatedSpans } from "@/lib/logic";

describe("buildAnnotatedSpans", () => {
  it("marks a single error word and leaves surrounding text as ok", () => {
    const result = buildAnnotatedSpans(
      "Ik ben vorzichtig geweest.",
      [{ error: "vorzichtig", correction: "voorzichtig" }],
    );
    expect(result).not.toBeUndefined();
    const spans = result!.spans;
    expect(spans.some((s) => s.status === "issue" && s.text === "vorzichtig")).toBe(true);
    expect(spans.some((s) => s.status === "issue" && s.suggestion === "voorzichtig")).toBe(true);
    expect(spans.filter((s) => s.status === "ok").map((s) => s.text).join("")).toContain("Ik ben");
  });

  it("marks multiple non-overlapping errors", () => {
    const result = buildAnnotatedSpans(
      "Ik ben vorzichtig en freund.",
      [
        { error: "vorzichtig", correction: "voorzichtig" },
        { error: "freund", correction: "vriend" },
      ],
    );
    expect(result).not.toBeUndefined();
    const issues = result!.spans.filter((s) => s.status === "issue");
    expect(issues).toHaveLength(2);
    expect(issues[0].text).toBe("vorzichtig");
    expect(issues[1].text).toBe("freund");
  });

  it("is case-insensitive when locating the error in the original text", () => {
    // The grader may return "Vorzichtig" but the learner typed "vorzichtig"
    const result = buildAnnotatedSpans(
      "Wees vorzichtig alsjeblieft.",
      [{ error: "Vorzichtig", correction: "voorzichtig" }],
    );
    expect(result).not.toBeUndefined();
    const issue = result!.spans.find((s) => s.status === "issue");
    expect(issue?.text).toBe("vorzichtig"); // preserves original casing
    expect(issue?.suggestion).toBe("voorzichtig");
  });

  it("returns undefined when the error word is not found in the original text", () => {
    const result = buildAnnotatedSpans(
      "Ik ben voorzichtig.",
      [{ error: "vorzichtig", correction: "voorzichtig" }],
    );
    expect(result).toBeUndefined();
  });

  it("returns undefined for an empty errors array", () => {
    const result = buildAnnotatedSpans("Ik ben voorzichtig.", []);
    expect(result).toBeUndefined();
  });

  it("stores the original string in the result", () => {
    const original = "Ik ben vorzichtig.";
    const result = buildAnnotatedSpans(original, [{ error: "vorzichtig", correction: "voorzichtig" }]);
    expect(result?.original).toBe(original);
  });

  it("reconstructing spans produces the original text", () => {
    const original = "Ik ben vorzichtig en freund.";
    const result = buildAnnotatedSpans(original, [
      { error: "vorzichtig", correction: "voorzichtig" },
      { error: "freund", correction: "vriend" },
    ]);
    const reconstructed = result!.spans.map((s) => s.text).join("");
    expect(reconstructed).toBe(original);
  });

  it("skips a second error that would overlap with a first", () => {
    // "vorzichtig" and "orzichtig" overlap — only the first should be marked
    const result = buildAnnotatedSpans(
      "Wees vorzichtig.",
      [
        { error: "vorzichtig", correction: "voorzichtig" },
        { error: "orzichtig", correction: "oorzichtig" },
      ],
    );
    const issues = result!.spans.filter((s) => s.status === "issue");
    expect(issues).toHaveLength(1);
    expect(issues[0].text).toBe("vorzichtig");
  });
});

// ---------------------------------------------------------------------------
// migrateState — content fields must not be preserved from stale stored state
// ttsText, transcript, dialogueLines are content (set in data.ts), never written
// at runtime. Preserving them from old stored state causes "Play conversation
// audio" to appear and play wrong text when a lesson's passageType changes.
// ---------------------------------------------------------------------------

describe("migrateState — content fields not preserved from stale stored state", () => {
  it("does not preserve stale ttsText when fallback exercise has no ttsText", () => {
    const targetId = "lesson-b1-identity-input";
    const fallbackEx = initialState.exercises.find((e) => e.id === targetId)!;
    expect(fallbackEx).toBeDefined();
    expect(fallbackEx.ttsText).toBeUndefined();

    const staleEx = { ...fallbackEx, ttsText: "stale audio text from a previous version" };
    const storedState: AppState = {
      ...initialState,
      exercises: initialState.exercises.map((e) => (e.id === targetId ? staleEx : e)),
    };

    const migrated = migrateState(storedState);
    const result = migrated.exercises.find((e) => e.id === targetId)!;
    expect(result.ttsText).toBeUndefined();
  });

  it("does not preserve stale dialogueLines when fallback exercise has no dialogueLines", () => {
    const targetId = "lesson-b1-identity-input";
    const fallbackEx = initialState.exercises.find((e) => e.id === targetId)!;
    expect(fallbackEx.dialogueLines).toBeUndefined();

    const staleEx = { ...fallbackEx, dialogueLines: [{ speaker: "X", text: "stale line", voice: "neutral" as const }] };
    const storedState: AppState = {
      ...initialState,
      exercises: initialState.exercises.map((e) => (e.id === targetId ? staleEx : e)),
    };

    const migrated = migrateState(storedState);
    const result = migrated.exercises.find((e) => e.id === targetId)!;
    expect(result.dialogueLines).toBeUndefined();
  });

  it("preserves ttsText from fallback when stored state does not have it set", () => {
    const chatEx = initialState.exercises.find((e) => e.stepType === "input" && e.ttsText !== undefined);
    if (!chatEx) return; // skip if no such exercise exists
    const storedState: AppState = {
      ...initialState,
      exercises: initialState.exercises.map((e) => (e.id === chatEx.id ? { ...e, ttsText: undefined } : e)),
    };
    const migrated = migrateState(storedState);
    const result = migrated.exercises.find((e) => e.id === chatEx.id)!;
    expect(result.ttsText).toBe(chatEx.ttsText);
  });
});

// ---------------------------------------------------------------------------
// getStepRatingConfig — question/button coherence
// Each mode must have exactly 4 ordered buttons and a question that matches
// the semantic meaning of the answers offered.
// ---------------------------------------------------------------------------

describe("getStepRatingConfig — button coherence", () => {
  it("every mode has exactly 4 buttons covering grades 1-4", () => {
    for (const config of Object.values(STEP_RATING_CONFIGS)) {
      expect(config.buttons).toHaveLength(4);
      expect(config.buttons.map((b) => b.grade)).toEqual([1, 2, 3, 4]);
    }
  });

  it("reading mode question and buttons describe ease of reading, not recall", () => {
    const config = STEP_RATING_CONFIGS.reading;
    expect(config.questionTemplate.toLowerCase()).toContain("read");
    // buttons must NOT use recall vocabulary
    for (const btn of config.buttons) {
      expect(btn.label.toLowerCase()).not.toContain("recall");
      expect(btn.label.toLowerCase()).not.toContain("check");
    }
    // grades 3-4 should indicate ease
    expect(config.buttons[2].label.toLowerCase()).toMatch(/easily|clear|correct/);
    expect(config.buttons[3].label.toLowerCase()).toMatch(/easily|instant/);
  });

  it("recall mode question and buttons describe memory retrieval", () => {
    const config = STEP_RATING_CONFIGS.recall;
    expect(config.questionTemplate.toLowerCase()).toContain("recall");
    // grade 1 must indicate failure to recall
    expect(config.buttons[0].label.toLowerCase()).toMatch(/check|blank|help/);
    // grades 3-4 must indicate successful recall
    expect(config.buttons[2].label.toLowerCase()).toContain("recall");
    expect(config.buttons[3].label.toLowerCase()).toContain("recall");
  });

  it("general mode question and buttons describe task handling", () => {
    const config = STEP_RATING_CONFIGS.general;
    expect(config.questionTemplate.toLowerCase()).toContain("handle");
  });

  it("getStepRatingConfig returns reading mode for input and comprehension_task", () => {
    expect(getStepRatingConfig("input").mode).toBe("reading");
    expect(getStepRatingConfig("comprehension_task").mode).toBe("reading");
  });

  it("getStepRatingConfig returns recall mode for retrieval and controlled_practice", () => {
    for (const stepType of ["retrieval", "controlled_practice"] as LessonStepType[]) {
      expect(getStepRatingConfig(stepType).mode).toBe("recall");
    }
  });

  it("getStepRatingConfig returns freeProduction mode for transfer and production", () => {
    for (const stepType of ["transfer", "production"] as LessonStepType[]) {
      expect(getStepRatingConfig(stepType).mode).toBe("freeProduction");
    }
  });

  it("freeProduction mode question and buttons describe fluency of expression, not recall", () => {
    const config = STEP_RATING_CONFIGS.freeProduction;
    expect(config.questionTemplate.toLowerCase()).toMatch(/express|freely|fluent/);
    for (const btn of config.buttons) {
      expect(btn.label.toLowerCase()).not.toContain("recall");
    }
    expect(config.buttons[2].label.toLowerCase()).toMatch(/fluent|clearly|express/);
    expect(config.buttons[3].label.toLowerCase()).toMatch(/fluent|naturally|confident/);
  });

  it("getStepRatingConfig returns general mode for noticing and focus_on_form", () => {
    expect(getStepRatingConfig("noticing").mode).toBe("general");
    expect(getStepRatingConfig("focus_on_form").mode).toBe("general");
  });

  it("SELF_RATING_STEP_TYPES contains exactly the step types where user self-rating drives SRS", () => {
    // recall and freeProduction modes both represent user effort and should drive SRS
    const selfRatingStepTypes: LessonStepType[] = ["retrieval", "controlled_practice", "production", "transfer"];
    for (const st of selfRatingStepTypes) {
      expect(SELF_RATING_STEP_TYPES.has(st)).toBe(true);
      expect(getStepRatingConfig(st).mode).toMatch(/^(recall|freeProduction)$/);
    }
    // reading and general step types must NOT be in SELF_RATING_STEP_TYPES
    const nonSelfRatingStepTypes: LessonStepType[] = ["input", "comprehension_task", "noticing", "focus_on_form"];
    for (const st of nonSelfRatingStepTypes) {
      expect(SELF_RATING_STEP_TYPES.has(st)).toBe(false);
    }
  });
});

// ---------------------------------------------------------------------------
// computeAdvance — grade routing: user self-rating vs autoGrade per step type
// ---------------------------------------------------------------------------

describe("computeAdvance — grade routing by step type", () => {
  function makeGradeRoutingState(stepType: Exercise["stepType"], userGrade: FSRSGrade, attemptCorrect: boolean) {
    const item = "item-test";
    const ex = makeStubExercise("ex1", "l1", { stepType, targetItemIds: [item] });
    const lesson = makeStubLesson("l1", { exerciseIds: ["ex1", "ex2"], itemIds: [item] });
    const ex2 = makeStubExercise("ex2", "l1");
    const session = makeStubSession("s1", "l1", { currentStepIndex: 0 });
    const attempt: Attempt = {
      ...makeStubAttempt("a1", "ex1"),
      communicativeSuccess: attemptCorrect,
      correctnessScore: attemptCorrect ? 1.0 : 0.0,
    };
    const state: AppState = {
      ...makeAdvanceState({ lessons: [lesson], exercises: [ex, ex2], sessions: [session] }),
      attempts: [attempt],
    };
    computeAdvance(state, "s1", DEMO_USER_ID, userGrade);
    return state.reviewSchedules.find((r) => r.itemId === item);
  }

  it("recall step: user grade 4 (Instantly) is used for SRS even when attempt was borderline", () => {
    const schedule = makeGradeRoutingState("retrieval", 4, true);
    // grade 4 → FSRS should record a strong recall; interval will be longer than grade 3
    const scheduleGrade3 = makeGradeRoutingState("retrieval", 3, true);
    expect(schedule!.intervalDays).toBeGreaterThan(scheduleGrade3!.intervalDays);
  });

  it("recall step: user grade 1 (Had to check) overrides a correct attempt", () => {
    const scheduleHard = makeGradeRoutingState("retrieval", 1, true);
    const scheduleEasy = makeGradeRoutingState("retrieval", 4, true);
    expect(scheduleHard!.intervalDays).toBeLessThan(scheduleEasy!.intervalDays);
  });

  it("reading step: user grade is ignored — autoGrade from attempt correctness is used instead", () => {
    // Both pass grade 4 (Instantly) but one has a wrong attempt.
    // The correct attempt should yield a longer interval than the incorrect one,
    // proving autoGrade (not user grade) drives the SRS update.
    const scheduleCorrect   = makeGradeRoutingState("comprehension_task", 4, true);
    const scheduleIncorrect = makeGradeRoutingState("comprehension_task", 4, false);
    expect(scheduleCorrect!.intervalDays).toBeGreaterThan(scheduleIncorrect!.intervalDays);
  });

  it("a skipped reading step (no attempt in this session) leaves the review schedule alone (review 2026-12-13)", () => {
    const item = "item-test";
    const ex = makeStubExercise("ex1", "l1", { stepType: "comprehension_task", targetItemIds: [item] });
    const lesson = makeStubLesson("l1", { exerciseIds: ["ex1", "ex2"], itemIds: [item] });
    const state: AppState = {
      ...makeAdvanceState({ lessons: [lesson], exercises: [ex, makeStubExercise("ex2", "l1")], sessions: [makeStubSession("s1", "l1", { currentStepIndex: 0 })] }),
      // A correct attempt from an earlier session must not count for this one.
      attempts: [makeStubAttempt("old", "ex1", "s0")],
    };
    computeAdvance(state, "s1", DEMO_USER_ID, undefined);
    expect(state.reviewSchedules.find((r) => r.itemId === item)).toBeUndefined();
  });

  it("comprehension_task: user grade 1 does NOT shrink interval when attempt was correct", () => {
    // User says grade 1 ("Had to check") but answered correctly.
    // For a reading step, autoGrade from the correct attempt should prevail.
    const scheduleUserGrade1 = makeGradeRoutingState("comprehension_task", 1, true);
    const scheduleUserGrade3 = makeGradeRoutingState("comprehension_task", 3, true);
    // Both should yield the same interval because user grade is ignored
    expect(scheduleUserGrade1!.intervalDays).toBe(scheduleUserGrade3!.intervalDays);
  });
});

// ---------------------------------------------------------------------------
// B7 — updateSkillMastery
// ---------------------------------------------------------------------------

describe("B7 — updateSkillMastery", () => {
  it("creates new record at 'unstable' after first correct_first_attempt", () => {
    const result = updateSkillMastery(undefined, "u1", "nl.grammar.articles.de_het", "correct_first_attempt", "2026-01-01T00:00:00Z");
    expect(result.status).toBe("unstable");
    expect(result.mastery).toBeCloseTo(0.08);
    expect(result.evidenceCount).toBe(1);
    expect(result.errorCount).toBe(0);
  });

  it("creates new record at 'unstable' after first error_unrepaired", () => {
    const result = updateSkillMastery(undefined, "u1", "nl.grammar.articles.de_het", "error_unrepaired", "2026-01-01T00:00:00Z");
    expect(result.status).toBe("unstable");
    expect(result.mastery).toBe(0);
    expect(result.errorCount).toBe(1);
  });

  it("advances to 'developing' after enough repairs", () => {
    // Start at 0, then 4 repairs: 0 + 4*0.15 = 0.60, evidenceCount=4 → developing (>=0.4, >=2)
    let p: LearnerSkillProgress | undefined;
    for (let i = 0; i < 4; i++) p = updateSkillMastery(p, "u1", "sk1", "repaired");
    expect(p!.status).toBe("developing");
    expect(p!.mastery).toBeGreaterThanOrEqual(0.4);
    expect(p!.evidenceCount).toBe(4);
  });

  it("advances to 'stable' after sustained correct performance", () => {
    // 9 correct_first_attempt: 9*0.08 = 0.72 >= 0.65, evidenceCount=9 >= 3 → stable
    let p: LearnerSkillProgress | undefined;
    for (let i = 0; i < 9; i++) p = updateSkillMastery(p, "u1", "sk1", "correct_first_attempt");
    expect(p!.status).toBe("stable");
    expect(p!.mastery).toBeGreaterThanOrEqual(0.65);
  });

  it("advances to 'mastered' after many correct first attempts", () => {
    let p: LearnerSkillProgress | undefined;
    for (let i = 0; i < 12; i++) p = updateSkillMastery(p, "u1", "sk1", "correct_first_attempt");
    expect(p!.status).toBe("mastered");
  });

  it("mastery does not exceed 1.0", () => {
    let p: LearnerSkillProgress | undefined;
    for (let i = 0; i < 20; i++) p = updateSkillMastery(p, "u1", "sk1", "correct_first_attempt");
    expect(p!.mastery).toBeLessThanOrEqual(1.0);
  });

  it("mastery does not go below 0.0", () => {
    let p: LearnerSkillProgress | undefined;
    for (let i = 0; i < 10; i++) p = updateSkillMastery(p, "u1", "sk1", "error_unrepaired");
    expect(p!.mastery).toBeGreaterThanOrEqual(0.0);
  });

  it("error after stable pushes mastery down but evidenceCount still increases", () => {
    let p: LearnerSkillProgress | undefined;
    for (let i = 0; i < 5; i++) p = updateSkillMastery(p, "u1", "sk1", "correct_first_attempt");
    const before = p!.mastery;
    p = updateSkillMastery(p, "u1", "sk1", "error_unrepaired");
    expect(p!.mastery).toBeLessThan(before);
    expect(p!.evidenceCount).toBe(6);
  });

  it("preserves userId and skillId on update", () => {
    const p = updateSkillMastery(undefined, "user-99", "nl.grammar.separable_verbs", "repaired");
    expect(p.userId).toBe("user-99");
    expect(p.skillId).toBe("nl.grammar.separable_verbs");
  });
});

describe("B7 — updateChunkProgress", () => {
  it("initialises from zero on first review", () => {
    const p = updateChunkProgress(undefined, "u1", "chunk-1", "recognition", true);
    expect(p.recognition).toBeCloseTo(0.2);
    expect(p.production).toBe(0);
  });

  it("production and recognition are tracked independently", () => {
    let p = updateChunkProgress(undefined, "u1", "chunk-1", "recognition", true);
    p = updateChunkProgress(p, "u1", "chunk-1", "production", false);
    expect(p.recognition).toBeCloseTo(0.2);
    expect(p.production).toBe(0); // floored at 0
  });

  it("production does not go below 0", () => {
    const p = updateChunkProgress(undefined, "u1", "c1", "production", false);
    expect(p.production).toBe(0);
  });

  it("recognition does not exceed 1", () => {
    let p: LearnerChunkProgress | undefined;
    for (let i = 0; i < 10; i++) p = updateChunkProgress(p, "u1", "c1", "recognition", true);
    expect(p!.recognition).toBeLessThanOrEqual(1);
  });
});

// ---------------------------------------------------------------------------
// B8 — getUnlockedVocabTier
// ---------------------------------------------------------------------------

describe("B8 — getUnlockedVocabTier", () => {
  it("returns 1 (Tier 0-1 only) when no chunks have been practised", () => {
    const tier = getUnlockedVocabTier(initialState, "u1", "nl.scenario.huisarts");
    expect(tier).toBe(1);
  });

  it("unlocks Tier 2 when all Tier-1 chunks for the scenario have production >= 0.6", () => {
    // Find all Tier-1 chunks for huisarts and give them high production scores
    const tier1Chunks = initialState.scenarioChunks.filter(
      (c) => c.scenarioId === "nl.scenario.huisarts" && c.vocabTier === 1
    );
    const chunkProgress: LearnerChunkProgress[] = tier1Chunks.map((c) => ({
      id: `lcp-u1-${c.id}`,
      userId: "u1",
      scenarioChunkId: c.id,
      recognition: 0.9,
      production: 0.8,
      lastReviewedAt: "2026-01-01T00:00:00Z",
      dueAt: null,
      updatedAt: "2026-01-01T00:00:00Z",
    }));
    const state = { ...initialState, learnerChunkProgress: chunkProgress };
    const tier = getUnlockedVocabTier(state, "u1", "nl.scenario.huisarts");
    expect(tier).toBeGreaterThanOrEqual(2);
  });
});

// ---------------------------------------------------------------------------
// B8 — chooseNextExercise
// ---------------------------------------------------------------------------

describe("B8 — chooseNextExercise", () => {
  const baseCtx = {
    userId: DEMO_USER_ID,
    recentFocusSkillIds: [],
    hasUndrilledHighSeverityIssue: false,
    cefrBand: "A2 Consolidation",
  };

  it("returns srs_review when chunks are critically overdue", () => {
    const overdueAt = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(); // 2 days ago
    const state = {
      ...initialState,
      learnerChunkProgress: [{
        id: "lcp-1", userId: DEMO_USER_ID,
        scenarioChunkId: "nl.scenario.borrel.chunk.bevalt_me_goed",
        recognition: 0.5, production: 0.5,
        lastReviewedAt: overdueAt, dueAt: overdueAt, updatedAt: overdueAt,
      }],
    };
    const result = chooseNextExercise(state, baseCtx);
    expect(result.kind).toBe("srs_review");
    expect(result.cardIds).toContain("nl.scenario.borrel.chunk.bevalt_me_goed");
  });

  it("returns repair_drill when high-severity issue is undrilled", () => {
    const result = chooseNextExercise(initialState, {
      ...baseCtx,
      hasUndrilledHighSeverityIssue: true,
      recentFocusSkillIds: ["nl.grammar.perfect.zijn_motion"],
    });
    expect(result.kind).toBe("repair_drill");
    expect(result.skillId).toBe("nl.grammar.perfect.zijn_motion");
  });

  it("repair_drill takes priority over scenario_continue", () => {
    const result = chooseNextExercise(initialState, {
      ...baseCtx,
      currentScenarioId: "nl.scenario.huisarts",
      hasUndrilledHighSeverityIssue: true,
      recentFocusSkillIds: ["nl.grammar.perfect.zijn_motion"],
    });
    expect(result.kind).toBe("repair_drill");
  });

  it("returns scenario_continue when current scenario has unlocked unpractised chunks", () => {
    const result = chooseNextExercise(initialState, {
      ...baseCtx,
      currentScenarioId: "nl.scenario.huisarts",
    });
    expect(result.kind).toBe("scenario_continue");
    expect(result.scenarioId).toBe("nl.scenario.huisarts");
  });

  it("returns transfer_task when recent skill has reached stable mastery", () => {
    // nl.lexis.chunks.al_duration appears in borrel, huisarts, and familie_diner requiredSkills,
    // so a transfer scenario will be found. Mark all borrel chunks as practised so
    // scenario_continue doesn't fire first.
    const skillId = "nl.lexis.chunks.al_duration";
    let p: LearnerSkillProgress | undefined;
    for (let i = 0; i < 9; i++) p = updateSkillMastery(p, DEMO_USER_ID, skillId, "correct_first_attempt");
    const borrelChunksDone = initialState.scenarioChunks
      .filter((c) => c.scenarioId === "nl.scenario.borrel")
      .map((c) => ({
        id: `lcp-${c.id}`, userId: DEMO_USER_ID, scenarioChunkId: c.id,
        recognition: 0.9, production: 0.9,
        lastReviewedAt: "2026-01-01T00:00:00Z", dueAt: null, updatedAt: "2026-01-01T00:00:00Z",
      }));
    const state = {
      ...initialState,
      learnerSkillProgress: [p!],
      learnerChunkProgress: borrelChunksDone,
    };
    const result = chooseNextExercise(state, {
      ...baseCtx,
      currentScenarioId: "nl.scenario.borrel",
      recentFocusSkillIds: [skillId],
    });
    expect(result.kind).toBe("transfer_task");
    expect(result.skillId).toBe(skillId);
    expect(result.scenarioId).not.toBe("nl.scenario.borrel"); // transfers to a different scenario
  });

  it("srs_review takes priority over repair_drill", () => {
    const overdueAt = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
    const state = {
      ...initialState,
      learnerChunkProgress: [{
        id: "lcp-1", userId: DEMO_USER_ID,
        scenarioChunkId: "nl.scenario.borrel.chunk.bevalt_me_goed",
        recognition: 0.5, production: 0.5,
        lastReviewedAt: overdueAt, dueAt: overdueAt, updatedAt: overdueAt,
      }],
    };
    const result = chooseNextExercise(state, {
      ...baseCtx,
      hasUndrilledHighSeverityIssue: true,
      recentFocusSkillIds: ["nl.grammar.perfect.zijn_motion"],
    });
    expect(result.kind).toBe("srs_review");
  });

  it("falls back to free_production when no other rule applies", () => {
    // All chunks practised, no overdue, no issues, no matured skills
    const allChunksDone = initialState.scenarioChunks.map((c) => ({
      id: `lcp-${c.id}`,
      userId: DEMO_USER_ID,
      scenarioChunkId: c.id,
      recognition: 0.9,
      production: 0.9,
      lastReviewedAt: "2026-01-01T00:00:00Z",
      dueAt: null,
      updatedAt: "2026-01-01T00:00:00Z",
    }));
    const state = { ...initialState, learnerChunkProgress: allChunksDone };
    const result = chooseNextExercise(state, { ...baseCtx, currentScenarioId: "nl.scenario.huisarts" });
    expect(result.kind).toBe("free_production");
  });

  it("every result includes a non-empty rationale string", () => {
    const result = chooseNextExercise(initialState, baseCtx);
    expect(typeof result.rationale).toBe("string");
    expect(result.rationale.length).toBeGreaterThan(0);
  });

  it("weakest scenario (never attempted) is preferred for free_production", () => {
    // Make huisarts and borrel both attempted with mastery, family_diner untouched
    const state = {
      ...initialState,
      learnerChunkProgress: initialState.scenarioChunks.map((c) => ({
        id: `lcp-${c.id}`, userId: DEMO_USER_ID, scenarioChunkId: c.id,
        recognition: 0.9, production: 0.9,
        lastReviewedAt: "2026-01-01T00:00:00Z", dueAt: null, updatedAt: "2026-01-01T00:00:00Z",
      })),
      learnerScenarioProgress: [
        { id: "1", userId: DEMO_USER_ID, languageId: DEFAULT_LANGUAGE_ID, scenarioId: "nl.scenario.huisarts", attempts: 3, completions: 2, mastery: 0.6, lastPractisedAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z" },
        { id: "2", userId: DEMO_USER_ID, languageId: DEFAULT_LANGUAGE_ID, scenarioId: "nl.scenario.borrel", attempts: 2, completions: 1, mastery: 0.4, lastPractisedAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z" },
      ] as LearnerScenarioProgress[],
    };
    const result = chooseNextExercise(state, baseCtx);
    expect(result.kind).toBe("free_production");
    // familie_diner has mastery -1 (never seen) → should be selected
    expect(result.scenarioId).toBe("nl.scenario.familie_diner");
  });
});

// ---------------------------------------------------------------------------
// B11 — scheduleChunkReview
// ---------------------------------------------------------------------------

function makeChunkProgress(overrides: Partial<LearnerChunkProgress> = {}): LearnerChunkProgress {
  const now = new Date().toISOString();
  return {
    id: "lcp-test-001",
    userId: DEMO_USER_ID,
    scenarioChunkId: "chunk-test-001",
    recognition: 0,
    production: 0,
    dueAt: now,
    lastReviewedAt: null,
    updatedAt: now,
    ...overrides,
  };
}

describe("B11 — scheduleChunkReview", () => {
  it("sets dueAt in the future after a Good grade", () => {
    const progress = makeChunkProgress({ recognition: 0.5 });
    const now = new Date().toISOString();
    const result = scheduleChunkReview(progress, "recognition", 3, now);
    expect(new Date(result.dueAt!).getTime()).toBeGreaterThan(new Date(now).getTime());
  });

  it("sets a future dueAt for Hard grade too", () => {
    const progress = makeChunkProgress({ recognition: 0.5 });
    const now = new Date().toISOString();
    const hardResult = scheduleChunkReview(progress, "recognition", 2, now);
    expect(new Date(hardResult.dueAt!).getTime()).toBeGreaterThan(new Date(now).getTime());
  });

  it("increases production mastery on correct grade", () => {
    const progress = makeChunkProgress({ production: 0.4 });
    const result = scheduleChunkReview(progress, "production", 3, new Date().toISOString());
    expect(result.production).toBeGreaterThan(progress.production);
  });

  it("decreases production mastery on Again grade (grade 1)", () => {
    const progress = makeChunkProgress({ production: 0.5 });
    const result = scheduleChunkReview(progress, "production", 1, new Date().toISOString());
    expect(result.production).toBeLessThan(progress.production);
  });

  it("recognition and production are tracked independently", () => {
    const progress = makeChunkProgress({ recognition: 0.8, production: 0.2 });
    const now = new Date().toISOString();
    const recResult = scheduleChunkReview(progress, "recognition", 3, now);
    const prodResult = scheduleChunkReview(progress, "production", 3, now);
    // Recognition has higher mastery → longer stability → longer interval
    expect(new Date(recResult.dueAt!).getTime()).toBeGreaterThanOrEqual(
      new Date(prodResult.dueAt!).getTime()
    );
  });

  it("mastery is clamped to [0, 1]", () => {
    const atMax = makeChunkProgress({ recognition: 1.0 });
    const atMin = makeChunkProgress({ recognition: 0.05 });
    const overMax = scheduleChunkReview(atMax, "recognition", 4, new Date().toISOString());
    const underMin = scheduleChunkReview(atMin, "recognition", 1, new Date().toISOString());
    expect(overMax.recognition).toBeLessThanOrEqual(1);
    expect(underMin.recognition).toBeGreaterThanOrEqual(0);
  });

  it("preserves other fields on the progress record", () => {
    const progress = makeChunkProgress({ scenarioChunkId: "chunk-abc", production: 0.3 });
    const result = scheduleChunkReview(progress, "production", 3, new Date().toISOString());
    expect(result.scenarioChunkId).toBe("chunk-abc");
    expect(result.id).toBe(progress.id);
    expect(result.userId).toBe(progress.userId);
  });
});

// ---------------------------------------------------------------------------
// pickScenarioVariant — scenario-family selection
// ---------------------------------------------------------------------------

describe("pickScenarioVariant", () => {
  const USER = "test-user-variant";
  const SC = "nl.scenario.test";

  function makeFamilyState(opts: {
    completions?: number;
    productionByChunk?: Record<string, number>;
  }): AppState {
    const lessons: Lesson[] = [
      { id: "lv1", sectionId: "s", title: "v1", cefrBand: "A2 Consolidation", lessonGenre: "scenario_attempt", scenarioId: SC, scenarioVariantOrder: 1, targetSkills: [], prerequisiteTags: [], published: true, chapterLabel: "", itemIds: [], grammarPatternIds: [], exerciseIds: [], stretchPreview: false },
      { id: "lv2", sectionId: "s", title: "v2", cefrBand: "B1 Bridge", lessonGenre: "scenario_attempt", scenarioId: SC, scenarioVariantOrder: 2, targetSkills: [], prerequisiteTags: [], published: true, chapterLabel: "", itemIds: [], grammarPatternIds: [], exerciseIds: [], stretchPreview: false },
      { id: "lv3", sectionId: "s", title: "v3", cefrBand: "B1 Bridge", lessonGenre: "scenario_attempt", scenarioId: SC, scenarioVariantOrder: 3, targetSkills: [], prerequisiteTags: [], published: true, chapterLabel: "", itemIds: [], grammarPatternIds: [], exerciseIds: [], stretchPreview: false },
    ];
    const scenarioChunks = [
      { id: `${SC}.chunk.a`, scenarioId: SC, languageId: DEFAULT_LANGUAGE_ID, type: "phrase_chunk" as const, text: "A", englishGloss: "A", vocabTier: 1 as const, targetModes: { recognition: "A1", production: "A2" }, dependsOn: [], introducedInVariant: 1 },
      { id: `${SC}.chunk.b`, scenarioId: SC, languageId: DEFAULT_LANGUAGE_ID, type: "phrase_chunk" as const, text: "B", englishGloss: "B", vocabTier: 2 as const, targetModes: { recognition: "A2", production: "B1" }, dependsOn: [], introducedInVariant: 2 },
      { id: `${SC}.chunk.c`, scenarioId: SC, languageId: DEFAULT_LANGUAGE_ID, type: "phrase_chunk" as const, text: "C", englishGloss: "C", vocabTier: 3 as const, targetModes: { recognition: "B1", production: "B1" }, dependsOn: [], introducedInVariant: 3 },
    ];
    const learnerChunkProgress = Object.entries(opts.productionByChunk ?? {}).map(
      ([chunkId, production]) => ({
        id: `lcp-${USER}-${chunkId}`,
        userId: USER,
        scenarioChunkId: chunkId,
        recognition: 0,
        production,
        lastReviewedAt: null,
        dueAt: null,
        updatedAt: "2026-01-01T00:00:00Z",
      })
    );
    const learnerScenarioProgress = opts.completions
      ? [{
          id: `lsp-${USER}-${SC}`,
          userId: USER,
          languageId: DEFAULT_LANGUAGE_ID,
          scenarioId: SC,
          attempts: opts.completions,
          completions: opts.completions,
          mastery: 0.1 * opts.completions,
          lastPractisedAt: "2026-01-01T00:00:00Z",
          updatedAt: "2026-01-01T00:00:00Z",
        }]
      : [];
    return { ...initialState, lessons, scenarioChunks, learnerChunkProgress, learnerScenarioProgress };
  }

  it("returns 1 when learner has no progress", () => {
    const state = makeFamilyState({});
    expect(pickScenarioVariant(state, USER, SC)).toBe(1);
  });

  it("returns 1 when learner has CEFR mastery but never completed a variant", () => {
    // Strong production on all chunks but completions === 0 — must still start at v1
    const state = makeFamilyState({
      productionByChunk: { [`${SC}.chunk.a`]: 1, [`${SC}.chunk.b`]: 1, [`${SC}.chunk.c`]: 1 },
    });
    expect(pickScenarioVariant(state, USER, SC)).toBe(1);
  });

  it("returns 2 when learner completed v1 and mastered its chunks", () => {
    const state = makeFamilyState({
      completions: 1,
      productionByChunk: { [`${SC}.chunk.a`]: 0.8 },
    });
    expect(pickScenarioVariant(state, USER, SC)).toBe(2);
  });

  it("stays at v1 when learner completed v1 but did NOT master its chunks", () => {
    const state = makeFamilyState({
      completions: 1,
      productionByChunk: { [`${SC}.chunk.a`]: 0.4 },
    });
    expect(pickScenarioVariant(state, USER, SC)).toBe(1);
  });

  it("returns 3 when learner completed v1+v2 and mastered chunks through v2", () => {
    const state = makeFamilyState({
      completions: 2,
      productionByChunk: { [`${SC}.chunk.a`]: 0.8, [`${SC}.chunk.b`]: 0.8 },
    });
    expect(pickScenarioVariant(state, USER, SC)).toBe(3);
  });

  it("clamps at maxVariant — never returns beyond the authored ladder", () => {
    const state = makeFamilyState({
      completions: 99,
      productionByChunk: { [`${SC}.chunk.a`]: 1, [`${SC}.chunk.b`]: 1, [`${SC}.chunk.c`]: 1 },
    });
    expect(pickScenarioVariant(state, USER, SC)).toBe(3);
  });

  it("returns 1 for a scenario with no authored variants (legacy single-lesson)", () => {
    const legacy: AppState = {
      ...initialState,
      lessons: [
        { id: "legacy", sectionId: "s", title: "legacy", cefrBand: "B1 Bridge", lessonGenre: "scenario_attempt", scenarioId: "nl.scenario.legacy", targetSkills: [], prerequisiteTags: [], published: true, chapterLabel: "", itemIds: [], grammarPatternIds: [], exerciseIds: [], stretchPreview: false },
      ],
      scenarioChunks: [],
      learnerChunkProgress: [],
      learnerScenarioProgress: [],
    };
    expect(pickScenarioVariant(legacy, USER, "nl.scenario.legacy")).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// buildFeedback — passed-but-corrected must not claim a bare "Correct."
// ---------------------------------------------------------------------------

describe("buildFeedback — answer passes but carries a correction", () => {
  // Reproduces the live bug: a production answer good enough to advance
  // (communicativeSuccess + score >= 0.8) but with a flagged word-choice error.
  // The card showed "Correct." next to a struck-through correction — contradictory.
  const exercise = makeStubExercise("ex-vocab", "l1", {
    stepType: "production",
    interactionMode: "read_write",
    scoringMode: "rubric",
    expectedOutputs: ["Het bevalt me goed."],
  });
  const learnerInput = "Ja het gaat goed. Ik ben drie maanden geleden begonnen. Het bevalt me mee.";
  const result = {
    correctnessScore: 0.85,
    communicativeSuccess: true,
    targetError: "vocabulary" as const,
    gradingSource: "anthropic" as const,
    errors: [{ error: "bevalt me mee", correction: "bevalt me goed" }],
    explanation: "You need a more precise target word from the lesson.",
  };

  it("does not request a retry (the answer passes)", () => {
    expect(buildFeedback(exercise, result, learnerInput).retryRequested).toBe(false);
  });

  it("surfaces the correction (annotatedAnswer present)", () => {
    expect(buildFeedback(exercise, result, learnerInput).annotatedAnswer).toBeDefined();
  });

  it("retains structured corrections when the summary grade says no target error", () => {
    const feedback = buildFeedback(exercise, { ...result, targetError: "none" }, learnerInput);
    expect(feedback.annotatedAnswer?.spans).toContainEqual({
      text: "bevalt me mee", status: "issue", suggestion: "bevalt me goed",
    });
  });

  it("keeps the specific next step when part of a response is missing", () => {
    const hint = "Say something about your own neighbourhood.";
    const feedback = buildFeedback(exercise, {
      ...result, targetError: "meaning", communicativeSuccess: false, hint,
    }, learnerInput);
    expect(feedback.retryRequested).toBe(true);
    expect(feedback.hint).toBe(hint);
  });

  it("does not label a corrected answer with a bare 'Correct.'", () => {
    expect(buildFeedback(exercise, result, learnerInput).hint).not.toBe("Correct.");
  });
});

describe("borrel replies", () => {
  it.each(["borrel-production", "borrel-speaking"])("keeps the example out of the grading targets for %s", id => {
    const exercise = initialState.exercises.find(ex => ex.id === id)!;
    expect(exercise.expectedOutputs).toEqual([]);
    expect(exercise.allowedVariants).toEqual([]);
    expect(exercise.tutorNote).toContain("Accept any start time or duration");
    const feedback = buildFeedback(exercise, {
      gradingSource: "anthropic",
      communicativeSuccess: false,
      correctnessScore: 0.6,
      targetError: "meaning",
      hint: "When did you start?",
    }, "Het bevalt me goed.");
    expect(feedback.modelAnswer).toBe("Ik ben hier twee maanden geleden begonnen. Het bevalt me goed.");
    expect(feedback.hint).toBe("When did you start?");
  });
});

describe("buildFeedback — reflection never asks for a retry (live test 2026-12-12)", () => {
  // The reflection step says "any answer counts", but a low rubric score made
  // the card show "Try again" as the main action with "Skip and continue".
  const exercise = makeStubExercise("ex-reflect", "l1", {
    stepType: "reflection",
    interactionMode: "read_write",
    scoringMode: "rubric",
    expectedOutputs: [],
  });
  const learnerInput = "Ik wen aan is the most natural. Although I thought it was reflexive.";
  const lowScore = {
    correctnessScore: 0.6,
    communicativeSuccess: true,
    targetError: "verb_form" as const,
    gradingSource: "anthropic" as const,
    explanation: "wennen aan takes no reflexive.",
  };

  it("does not request a retry even with a low score", () => {
    expect(buildFeedback(exercise, lowScore, learnerInput).retryRequested).toBe(false);
  });

  it("advances", () => {
    expect(buildFeedback(exercise, lowScore, learnerInput).nextAction).toBe("advance");
  });

  it("thanks the learner instead of 'You can move on. Here's what to work on next.'", () => {
    const fb = buildFeedback(exercise, { ...lowScore, correctionNote: "x → y" }, learnerInput);
    expect(fb.hint).toBe("Thanks for reflecting.");
  });

  it("does not request a retry when the grader says meaning was unclear", () => {
    expect(buildFeedback(exercise, { ...lowScore, targetError: "meaning" as const, communicativeSuccess: false }, learnerInput).retryRequested).toBe(false);
  });
});

describe("answer matching is whole-word (sweep 2026-12-12, lesson-a2-perfect)", () => {
  it("does not accept 'hebben' because it contains 'ben'", () => {
    expect(scoreVariantAttempt("x", "hebben", ["ben", "zijn"], ["ben", "zijn"]).correct).toBe(false);
  });
  it("does not accept the misspelling 'gegaant' because it contains 'gegaan'", () => {
    expect(scoreVariantAttempt("x", "gegaant", ["gegaan"], ["gegaan"]).correct).toBe(false);
  });
  it("dictation: 'gegaant' is not an exact match for 'gegaan'", () => {
    expect(transcriptSimilarity("gegaant", ["gegaan"]).ratio).toBeGreaterThan(0);
    expect(transcriptSimilarity("Ik ben gegaan.", ["ik ben gegaan"]).ratio).toBe(0);
  });

  it("still accepts an allowed variant inside a longer answer", () => {
    expect(scoreVariantAttempt("x", "Ik ben gegaan.", ["ik ben gegaan"], ["ben"]).correct).toBe(true);
    expect(scoreVariantAttempt("x", "ja, ik ben gisteren gegaan", [], ["ik ben"]).correct).toBe(true);
  });
  it("noticing step: 'hebben' is wrong in the real lesson", () => {
    const e = initialState.exercises.find((x) => x.id === "lesson-a2-perfect-noticing")!;
    expect(evaluateExerciseDeterministically("hebben", e).communicativeSuccess).toBe(false);
  });
  it("retrieval step: 'gegaant' is not marked fully correct in the real lesson", () => {
    const e = initialState.exercises.find((x) => x.id === "lesson-a2-perfect-retrieval")!;
    expect(evaluateExerciseDeterministically("gegaant", e).correctnessScore).toBeLessThan(1);
  });
  it("focus-on-form: 'heb' is a wrong auxiliary, not a misspelling of 'ben'", () => {
    const e = initialState.exercises.find((x) => x.id === "lesson-a2-perfect-focus_on_form")!;
    const r = evaluateExerciseDeterministically("Ik heb naar de markt gegaan", e);
    expect(r.targetError).not.toBe("spelling");
    expect(r.correctnessScore).toBeLessThan(0.8); // asks for a retry
  });
});

import { shouldAskAiToRecheck } from "@/lib/logic";

describe("shouldAskAiToRecheck — AI re-checks rejected sentence answers (sweep 2026-12-12)", () => {
  const ex = (id: string) => initialState.exercises.find((x) => x.id === id)!;
  const fail = { correctnessScore: 0.35, communicativeSuccess: false, targetError: "vocabulary" as const, gradingSource: "deterministic" as const };
  const pass = { correctnessScore: 1, communicativeSuccess: true, targetError: "none" as const, gradingSource: "deterministic" as const };

  it("re-checks a rejected translation sentence (valid word order 'Gisteren is ze…' was rejected)", () => {
    expect(shouldAskAiToRecheck(ex("lesson-a2-perfect-controlled_practice"), "Gisteren is ze naar school gegaan.", fail)).toBe(true);
  });
  it("does not spend an AI call on an answer that matches an accepted answer", () => {
    expect(shouldAskAiToRecheck(ex("lesson-a2-perfect-controlled_practice"), "Ze is gisteren naar school gegaan.", pass)).toBe(false);
  });
  it("does not re-check single-word answers", () => {
    expect(shouldAskAiToRecheck(ex("lesson-a2-perfect-noticing"), "hebben", fail)).toBe(false);
  });
  it("does not re-check dictation (exact transcription is the point)", () => {
    const dictation = initialState.exercises.find((x) => x.interactionMode === "listen_type" && x.expectedOutputs.some((o) => o.split(" ").length >= 3));
    if (dictation) expect(shouldAskAiToRecheck(dictation, "iets heel anders hier", fail)).toBe(false);
  });
});

import { matchesTerm } from "@/lib/types";

describe("matchesTerm is whole-word (sweep 2026-12-12)", () => {
  it("'is' is not found inside 'gisteren'", () => {
    expect(matchesTerm("is", "Mijn vriend ben gisteren gegaan")).toBe(false);
  });
  it("finds a whole word, any case, next to punctuation", () => {
    expect(matchesTerm("gegaan", "Ik ben naar huis gegaan.")).toBe(true);
    expect(matchesTerm("Is", "mijn vriend is weg")).toBe(true);
  });
  it("keeps '...' gaps for split phrases", () => {
    expect(matchesTerm("ben...gegaan", "ik ben gisteren naar huis gegaan")).toBe(true);
  });
  it("handles accented letters as part of a word", () => {
    expect(matchesTerm("café", "We zijn naar het café gegaan")).toBe(true);
    expect(matchesTerm("caf", "We zijn naar het café gegaan")).toBe(false);
  });
});

import { enforceRequiredTerms } from "@/lib/logic";

describe("enforceRequiredTerms — a missing required word is called out explicitly (sweep 2026-12-12)", () => {
  const exercise = makeStubExercise("ex-req", "l1", { stepType: "transfer", scoringMode: "rubric", requiredTerms: ["is", "gegaan"], expectedOutputs: ["is", "gegaan"] });
  const pass = { correctnessScore: 0.95, communicativeSuccess: true, targetError: "none" as const, gradingSource: "anthropic" as const, explanation: "Correct use of zijn with fietsen." };

  it("asks for a retry and names the missing word when the Dutch is otherwise fine", () => {
    const r = enforceRequiredTerms(pass, exercise, "Mijn vriend is gisteren naar Utrecht gefietst.");
    expect(r.correctnessScore).toBeLessThan(0.8);
    expect(r.hint).toContain("“gegaan”");
    expect(r.hint).toMatch(/asks you to use/);
  });
  it("leaves a result alone when every required word is there", () => {
    expect(enforceRequiredTerms(pass, exercise, "Mijn vriendin is gisteren naar het strand gegaan.")).toEqual(pass);
  });
  it("adds the missing-word note to an answer that already failed for another reason", () => {
    const fail = { ...pass, correctnessScore: 0.4, targetError: "verb_form" as const, hint: "Use is, not ben." };
    const r = enforceRequiredTerms(fail, exercise, "Mijn vriend ben gisteren naar Rotterdam gefietst.");
    expect(r.hint).toContain("“is”");
    expect(r.hint).toContain("Use is, not ben.");
  });
  it("does nothing without required terms", () => {
    const plain = makeStubExercise("ex-plain", "l1", { stepType: "production", scoringMode: "rubric", expectedOutputs: [] });
    expect(enforceRequiredTerms(pass, plain, "whatever")).toEqual(pass);
  });
});

import { revisionExercise } from "@/lib/logic";

describe("revision (feedback) step is graded against the task it revises (sweep 2026-12-12)", () => {
  const ex = (id: string) => initialState.exercises.find((x) => x.id === id)!;
  it("uses the revised step's task and targets, keeping the revision's own id and step type", () => {
    const r = revisionExercise(ex("lesson-a2-perfect-feedback"), ex("lesson-a2-perfect-production"));
    expect(r.id).toBe("lesson-a2-perfect-feedback");
    expect(r.stepType).toBe("feedback");
    expect(r.expectedOutputs).toContain("gegaan");
    expect(r.prompt).toContain("waar je gisteren naartoe bent gegaan");
    expect(r.tutorNote).toMatch(/revision/i);
  });
  it("without AI, gibberish no longer passes the revision step", () => {
    expect(evaluateExerciseDeterministically("asdfghjk", ex("lesson-a2-perfect-feedback")).communicativeSuccess).toBe(false);
  });
  it("without AI, a real sentence still passes", () => {
    expect(evaluateExerciseDeterministically("Gisteren ben ik naar de markt gegaan.", ex("lesson-a2-perfect-feedback")).communicativeSuccess).toBe(true);
  });
  it("the revision step no longer shows the internal 'Revision is mandatory in this tutor' line", () => {
    expect(ex("lesson-a2-perfect-feedback").explanation ?? "").not.toMatch(/mandatory in this tutor/);
  });
});

import { readingPassageFor } from "@/lib/logic";

describe("reading questions judge understanding, not grammar (sweep 2026-12-12)", () => {
  const ex = (id: string) => initialState.exercises.find((x) => x.id === id)!;
  const formSlip = { correctnessScore: 0.6, communicativeSuccess: true, targetError: "verb_form" as const, gradingSource: "anthropic" as const, explanation: "Use heeft gekeken." };

  it("a grammar slip on a correct comprehension answer does not ask for a retry ('Hij keek een film')", () => {
    expect(buildFeedback(ex("lesson-a2-perfect-comprehension_task"), formSlip, "Hij keek een film").retryRequested).toBe(false);
  });
  it("a wrong understanding still asks for a retry", () => {
    const wrong = { ...formSlip, communicativeSuccess: false, targetError: "meaning" as const, correctnessScore: 0.2 };
    expect(buildFeedback(ex("lesson-a2-perfect-input"), wrong, "met de fiets").retryRequested).toBe(true);
  });
  it("finds the passage for a question that has none of its own (from the lesson's input step)", () => {
    const lesson = initialState.lessons.find((l) => l.id === "lesson-a2-perfect")!;
    expect(readingPassageFor(ex("lesson-a2-perfect-comprehension_task"), lesson, initialState.exercises)).toContain("Joris");
  });
  it("returns nothing for non-reading steps", () => {
    const lesson = initialState.lessons.find((l) => l.id === "lesson-a2-perfect")!;
    expect(readingPassageFor(ex("lesson-a2-perfect-production"), lesson, initialState.exercises)).toBeUndefined();
  });
});

describe("near-miss typos are diagnosed as spelling (sweep 2026-12-12)", () => {
  it("'gegaant' for 'gegaan' is a spelling slip, not a vocabulary problem", () => {
    const e = initialState.exercises.find((x) => x.id === "lesson-a2-perfect-retrieval")!;
    expect(evaluateExerciseDeterministically("gegaant", e).targetError).toBe("spelling");
  });
  it("a short wrong word is not called a typo ('heb' vs 'ben')", () => {
    const e = initialState.exercises.find((x) => x.id === "lesson-a2-perfect-noticing")!;
    expect(evaluateExerciseDeterministically("is", e).targetError).not.toBe("spelling");
  });
});

describe("content: exercises accept their own listed answers (sweep 2026-12-12)", () => {
  const ex = (id: string) => initialState.exercises.find((x) => x.id === id)!;
  it("integration noticing: the text labels the first part 'Situatie'", () => {
    expect(evaluateExerciseDeterministically("situatie, mening, actie", ex("lesson-b1-integration-noticing")).communicativeSuccess).toBe(true);
  });
  it("koffie sentence: 'een koffie alsjeblieft' without accents is accepted", () => {
    expect(evaluateExerciseDeterministically("een koffie alsjeblieft", ex("cl-a1-rev-phrases-pron-sentence")).communicativeSuccess).toBe(true);
  });
});

describe("sentences that pass only on key words get an AI check (B1 walk 2026-12-13)", () => {
  const ex = (id: string) => initialState.exercises.find((x) => x.id === id)!;
  const pass = { correctnessScore: 1, communicativeSuccess: true, targetError: "none" as const, gradingSource: "deterministic" as const };
  it("'…maar nu ik woon…' contains the key words but breaks the target word order: ask the AI", () => {
    const e = ex("lesson-b1-identity-controlled_practice");
    expect(evaluateExerciseDeterministically("Eerst ik woonde in Londen, maar nu ik woon in Utrecht.", e).communicativeSuccess).toBe(true);
    expect(shouldAskAiToRecheck(e, "Eerst ik woonde in Londen, maar nu ik woon in Utrecht.", pass)).toBe(true);
  });
  it("a short list answer that passed is not re-checked ('maar, nu, eerst')", () => {
    expect(shouldAskAiToRecheck(ex("lesson-b1-identity-noticing"), "maar, nu, eerst", pass)).toBe(false);
  });
  it("tap and dictation steps are never re-checked", () => {
    const tap = initialState.exercises.find((x) => x.interactionMode === "tap_sound_match")!;
    expect(shouldAskAiToRecheck(tap, "in 2019 daarvoor op dit moment", pass)).toBe(false);
  });
});

describe("content: B1 identity lesson (B1 walk 2026-12-13)", () => {
  const ex = (id: string) => initialState.exercises.find((x) => x.id === id)!;
  const lesson = () => initialState.lessons.find((l) => l.id === "lesson-b1-identity")!;
  it("the reading text models the 'eerst … maar nu' structure the lesson teaches", () => {
    expect(ex("lesson-b1-identity-input").passageText).toMatch(/Eerst .+, maar nu /);
  });
  it("the fill-in needs 'maar nu', not just 'maar'", () => {
    const e = ex("lesson-b1-identity-focus_on_form");
    expect(buildFeedback(e, evaluateExerciseDeterministically("Eerst maar", e), "Eerst maar").retryRequested).toBe(true);
    expect(buildFeedback(e, evaluateExerciseDeterministically("Eerst maar nu", e), "Eerst maar nu").retryRequested).toBe(false);
  });
  it("recall ratings ask about this lesson's language, not A1/A2 placeholders", () => {
    expect(lesson().itemIds).not.toContain("item-gegaan");
    expect(lesson().itemIds).not.toContain("item-ik-woon");
  });
  it("is tagged with its real grammar (inversion), not 'softening opinions'", () => {
    expect(lesson().grammarPatternIds).toContain("gp-inversion");
    expect(lesson().grammarPatternIds).not.toContain("gp-register-opinion");
  });
});

import { withTargetGrammar } from "@/lib/logic";

describe("the grader is told the lesson's target grammar (B1 walk 2026-12-13)", () => {
  const ex = (id: string) => initialState.exercises.find((x) => x.id === id)!;
  const lesson = initialState.lessons.find((l) => l.id === "lesson-b1-identity")!;
  it("production steps carry the lesson's grammar points to the grader", () => {
    const note = withTargetGrammar(ex("lesson-b1-identity-production"), lesson, initialState.grammarPatterns).tutorNote ?? "";
    expect(note).toMatch(/Inversion after time phrase/);
  });
  it("keeps an existing tutor note", () => {
    const e = { ...ex("lesson-b1-identity-production"), tutorNote: "Accept any city." };
    expect(withTargetGrammar(e, lesson, initialState.grammarPatterns).tutorNote).toMatch(/^Accept any city\./);
  });
  it("reading questions are not graded on grammar, so they get no target-grammar note", () => {
    const e = ex("lesson-b1-identity-input");
    expect(withTargetGrammar(e, lesson, initialState.grammarPatterns)).toBe(e);
  });
});

describe("content: Dutch accuracy in B1 chapter 1 (B1 walk 2026-12-13)", () => {
  const allContentText = () => JSON.stringify([initialState.exercises, initialState.lessons]);
  it("afstuderen takes zijn everywhere ('ik ben afgestudeerd', never 'ik heb … afgestudeerd')", () => {
    const wrongAux = /\b(heb|hebt|heeft|hebben)\b(?:\s+(?!en\b|is\b|ben\b|zijn\b)[\p{L}\d-]+){0,5}\s+afgestudeerd\b/iu;
    expect("Ik heb in 2019 afgestudeerd aan de TU Delft").toMatch(wrongAux);
    expect("Waar heeft Mehmet gestudeerd en wanneer is hij afgestudeerd?").not.toMatch(wrongAux);
    expect(allContentText()).not.toMatch(wrongAux);
  });
  it("uses 'het perfectum', not 'de perfectum'", () => {
    expect(allContentText()).not.toMatch(/\bde perfectum\b/i);
  });
  it("the zijn-perfect pattern covers change-of-state verbs like afstuderen and opgroeien", () => {
    const zijn = initialState.grammarPatterns.find((g) => g.id === "gp-perfect-zijn")!;
    expect(zijn.explanation).toMatch(/afstuderen/);
    expect(zijn.explanation).toMatch(/opgroeien/);
  });
  it("recall steps are graded against the lesson's target grammar too", () => {
    const lesson = initialState.lessons.find((l) => l.id === "lesson-b1-professional")!;
    const e = initialState.exercises.find((x) => x.id === "lesson-b1-professional-retrieval")!;
    expect(withTargetGrammar(e, lesson, initialState.grammarPatterns).tutorNote ?? "").toMatch(/zijn/);
  });
});

describe("a typo inside a completed sentence is diagnosed as spelling (B1 walk 2026-12-13)", () => {
  const e = () => initialState.exercises.find((x) => x.id === "lesson-b1-origins-controlled_practice")!;
  it("fill-in 'Haar kinderen zijn opgegroeit in België.' is a d/t spelling slip", () => {
    expect(evaluateExerciseDeterministically("Haar kinderen zijn opgegroeit in België.", e()).targetError).toBe("spelling");
  });
  it("a different word is still not called a typo", () => {
    expect(evaluateExerciseDeterministically("Haar kinderen zijn geboren in België.", e()).targetError).not.toBe("spelling");
  });
});

describe("content: B1 lessons rate and review B1 language (B1 walk 2026-12-13)", () => {
  // Every item a lesson rates must occur in that lesson: the recall question
  // once asked about "Ik woon in Utrecht" in a lesson about a work email.
  it("every item a generated B1 chapter rates appears in that chapter's text", () => {
    const offenders = initialState.lessons
      .filter((l) => l.id.startsWith("lesson-b1-") && l.sectionId?.startsWith("b1-ch-") && l.sectionId !== "b1-ch-1")
      .flatMap((l) => {
        const text = initialState.exercises.filter((e) => e.lessonId === l.id)
          .map((e) => [e.passageText, e.prompt, ...e.expectedOutputs].join(" ")).join(" ");
        return l.itemIds
          .map((id) => initialState.languageItems.find((i) => i.id === id))
          .filter((item) => !item || !matchesTerm(item.text.replace(/[.?!]$/, ""), text))
          .map((item) => `${l.id}: ${item?.text}`);
      });
    expect(offenders).toEqual([]);
  });
  it("each generated B1 chapter rates at least one B1 item", () => {
    const without = initialState.lessons
      .filter((l) => l.id.startsWith("lesson-b1-") && l.sectionId?.startsWith("b1-ch-") && l.sectionId !== "b1-ch-1")
      .filter((l) => !l.itemIds.some((id) => initialState.languageItems.find((i) => i.id === id)?.cefr === "B1"))
      .map((l) => l.id);
    expect(without).toEqual([]);
  });
  it("possessive apostrophes follow Dutch spelling (Nilufars, Yaws; only Nina's/Marta's after a long vowel)", () => {
    const text = JSON.stringify([initialState.exercises, initialState.lessons]);
    expect(text).not.toMatch(/\b(Nilufar|Yaw|Jeroen|Mehmet|Thomas)'s\b/);
  });
  it("the plural of 'thuis' is 'thuizen'", () => {
    expect(JSON.stringify(initialState.exercises)).not.toMatch(/Meerdere thuis\b/);
  });
});

describe("required terms: split verb forms and AI-confirmed use (B1 walk 2026-12-13)", () => {
  const ex = (id: string) => initialState.exercises.find((x) => x.id === id)!;
  const cv = "De heer De Graaf is werkzaam als docent Nederlands bij een taleninstituut in Leiden. Hij heeft Neerlandistiek gestudeerd aan de Universiteit van Amsterdam.";
  it("'heeft Neerlandistiek gestudeerd' uses the required 'heeft … gestudeerd'", () => {
    const e = ex("lesson-b1-mediation-transfer");
    expect((e.requiredTerms ?? []).filter((t) => !matchesTerm(t, cv))).toEqual([]);
  });
  it("a term the AI grader confirmed is not reported missing", () => {
    const e = { ...ex("lesson-b1-mediation-transfer"), requiredTerms: ["woont nu"] };
    const passed = { correctnessScore: 0.95, communicativeSuccess: true, targetError: "none" as const, gradingSource: "anthropic" as const, confirmedTerms: ["woont nu"] };
    expect(enforceRequiredTerms(passed, e, "Nu woont ze in Gent.")).toBe(passed);
  });
});

describe("content: B1 mediation lesson (B1 walk 2026-12-13)", () => {
  const ex = (id: string) => initialState.exercises.find((x) => x.id === id)!;
  it("the recall fill-in has no unfillable '[Naam]' placeholder", () => {
    expect(ex("lesson-b1-mediation-retrieval").prompt).not.toMatch(/\[Naam\]/);
  });
  it("only the two real transitions count as chronological expressions", () => {
    expect([...(ex("lesson-b1-mediation-noticing").correctTokens ?? [])].sort()).toEqual(["na zijn studie", "terug in Nederland"]);
  });
});

import { enforceTargetForm } from "@/lib/logic";

describe("a correction that restores the practised chunk fails the step (B1 walk 2026-12-13)", () => {
  const ex = (id: string) => initialState.exercises.find((x) => x.id === id)!;
  const passedWithFix = {
    correctnessScore: 0.85, communicativeSuccess: true, targetError: "none" as const, gradingSource: "anthropic" as const,
    errors: [{ error: "van Polen", correction: "uit Polen" }],
  };
  it("'komt oorspronkelijk van Polen' → 'uit Polen' is the target chunk: retry", () => {
    const e = ex("lesson-b1-ipa-controlled_practice");
    const r = enforceTargetForm(passedWithFix, e, "Nina komt oorspronkelijk van Polen.");
    expect(buildFeedback(e, r, "Nina komt oorspronkelijk van Polen.").retryRequested).toBe(true);
  });
  it("a correction unrelated to the practised chunk leaves the verdict alone", () => {
    const e = ex("lesson-b1-ipa-controlled_practice");
    const other = { ...passedWithFix, errors: [{ error: "Polan", correction: "Polen" }] };
    expect(enforceTargetForm(other, e, "Nina komt oorspronkelijk uit Polan.")).toBe(other);
  });
});

describe("content: B1 chapter-1 assessment lesson (B1 walk 2026-12-13)", () => {
  const lesson = () => initialState.lessons.find((l) => l.id === "lesson-b1-ipa")!;
  const text = () => JSON.stringify([lesson(), initialState.exercises.filter((e) => e.lessonId === "lesson-b1-ipa")]);
  it("is presented as the chapter's end task, not as phonetics", () => {
    expect(lesson().title).not.toMatch(/^IPA\b/);
    expect(lesson().unitIntro?.overview ?? "").not.toMatch(/pronunciation/i);
  });
  it("prompts carry no teacher jargon or non-Dutch grammar terms", () => {
    expect(text()).not.toMatch(/Interpersoonlijk:|Presentationeel|gerundium/);
  });
});

describe("content: grader notes for chunks the model gets wrong (B1 walk 2026-12-13)", () => {
  it("the 'oorspronkelijk uit' practice tells the grader that origin takes 'uit', not 'van'", () => {
    const e = initialState.exercises.find((x) => x.id === "lesson-b1-ipa-controlled_practice")!;
    expect(e.tutorNote ?? "").toMatch(/\buit\b.*\bvan\b/);
  });
});

describe("content: generated B1 chapters (B1 walk 2026-12-13)", () => {
  const b1 = () => initialState.lessons.filter((l) => l.cefrBand === "B1 Bridge" && l.id.startsWith("lesson-b1-"));
  const ex = (id: string) => initialState.exercises.find((x) => x.id === id)!;
  it("'Softening opinions' is only attached to lessons about opinions or register", () => {
    const wrong = initialState.lessons
      .filter((l) => l.grammarPatternIds.includes("gp-register-opinion"))
      .filter((l) => !/opinion|mening|register|conflict/i.test(l.title))
      .map((l) => l.id);
    expect(wrong).toEqual([]);
  });
  it("recall hints never send the learner to a text they haven't read yet", () => {
    const bad = b1().map((l) => ex(`${l.id}-retrieval`)).filter((e) => /tekst/i.test(e.hint ?? "")).map((e) => e.id);
    expect(bad).toEqual([]);
  });
  it("instructions address the learner as je, not u/uw (quoted Dutch aside)", () => {
    const bare = (v: string) => v.replace(/'[^']*'|“[^”]*”|"[^"]*"|\([^)]*\)/g, "");
    const bad = initialState.exercises
      .filter((e) => e.lessonId.startsWith("lesson-"))
      .flatMap((e) => [e.prompt, e.hint ?? ""].filter((v) => /\b(u|uw)\b/.test(bare(v))).map(() => e.id));
    expect(bad).toEqual([]);
  });
  it("chapter 2 practises its B1 point: vanwege + noun versus omdat + clause", () => {
    expect(ex("lesson-b1-work-controlled_practice").prompt).toMatch(/vanwege/);
    expect(ex("lesson-b1-work-controlled_practice").prompt).toMatch(/omdat/);
    expect(initialState.lessons.find((l) => l.id === "lesson-b1-work")!.grammarPatternIds).toContain("gp-connectors");
  });
});

describe("content: global checks from the B1 walk (2026-12-13)", () => {
  const EN = /\b(the|write|your|recall|use|sentence|describe|which|now|keep|look)\b/i;
  const NL = /\b(de|het|een|je|schrijf|vul|welke|wat|hoe|zin|gebruik|lees)\b/i;
  const isEnglish = (v: string) => EN.test(v) && !NL.test(v.replace(/'[^']*'/g, ""));
  it("A2/B1 lessons (not scenarios) give their instructions in Dutch throughout", () => {
    const bad = initialState.exercises
      .filter((e) => e.lessonId.startsWith("lesson-") && /A2|B1/.test(initialState.lessons.find((l) => l.id === e.lessonId)?.cefrBand ?? ""))
      .flatMap((e) => [e.prompt, e.hint ?? ""].filter(isEnglish).map((v) => `${e.id}: ${v.slice(0, 60)}`));
    expect(bad).toEqual([]);
  });
  it("no fill-in can be answered by copying a sentence from the passage", () => {
    const bad = initialState.exercises.filter((e) => e.stepType === "controlled_practice").flatMap((e) => {
      const passage = (initialState.exercises.find((x) => x.id === `${e.lessonId}-input`)?.passageText ?? "").toLowerCase();
      const m = e.prompt.match(/'([^']*___[^']*)'/);
      if (!m || !passage) return [];
      return e.expectedOutputs.filter((o) => passage.includes(m[1].replace("___", o).replace(/[.!?]$/, "").toLowerCase())).map((o) => `${e.id}: ${o}`);
    });
    expect(bad).toEqual([]);
  });
  it("no blank can be filled by copying its words from the passage, even with one word changed elsewhere (B1 walk chapters 10–13)", () => {
    const words = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}€ ]+/gu, " ").split(/\s+/).filter(Boolean);
    const bad = initialState.exercises
      // Focus steps may point back at the text on purpose ("vul in uit de tekst"); practice must transfer.
      .filter((e) => e.stepType === "controlled_practice" && e.lessonId.startsWith("lesson-b1-"))
      .flatMap((e) => {
        const passage = ` ${words(initialState.exercises.find((x) => x.id === `${e.lessonId}-input`)?.passageText ?? "").join(" ")} `;
        const m = e.prompt.match(/'([^']*___[^']*)'/);
        if (!m || passage.trim() === "") return [];
        const parts = m[1].split("___").map(words);
        return parts.slice(0, -1).flatMap((left, i) => {
          const right = parts[i + 1];
          return e.expectedOutputs.flatMap((o) => {
            // Two words either side: enough to catch a copied clause, short enough to survive one changed word.
            const ctx = [...left.slice(-2), ...words(o), ...right.slice(0, 2)].join(" ");
            return passage.includes(` ${ctx} `) ? [`${e.id}: "${ctx}"`] : [];
          });
        });
      });
    expect(bad).toEqual([]);
  });
  it("no anglicisms: 'ik plan om' (say 'ik ben van plan om') or 'hopen om' (hopen takes te directly)", () => {
    const text = JSON.stringify([initialState.exercises, initialState.lessons]);
    expect(text).not.toMatch(/\bik plan om\b/i);
    expect(text).not.toMatch(/\bhoop(t)? (ooit )?om\b/i);
  });
});

describe("feedback: a wrong word in a short fill-in is named, not described generically (B1 walk 2026-12-13)", () => {
  it("quotes the learner's word instead of 'a more precise target word'", () => {
    const e = initialState.exercises.find((x) => x.id === "lesson-b1-work-controlled_practice")!;
    const f = buildFeedback(e, evaluateExerciseDeterministically("vanwege", e), "vanwege");
    expect(f.explanation).not.toMatch(/more precise target word/);
    expect(f.explanation).toMatch(/vanwege/);
  });
  it("names the word typed in the gap when the blank arrives as the whole sentence (chapter 7 walk)", () => {
    const e = initialState.exercises.find((x) => x.id === "lesson-b1-media-controlled_practice")!;
    const sentence = "Goede journalisten noemt hun bronnen bij naam.";
    const f = buildFeedback(e, evaluateExerciseDeterministically(sentence, e), sentence);
    expect(f.explanation).toMatch(/“noemt”/);
    expect(f.explanation).not.toMatch(/Use the word or phrase the task asks for/);
  });
});

describe("content: practice hints never point back to the text's form (chapter 7 walk 2026-12-13)", () => {
  it("no generated chapter's practice hint tells the learner to copy the text, since every practice changes the text's form", () => {
    const bad = initialState.exercises.filter((e) => e.stepType === "controlled_practice" && /vorm uit de tekst/i.test(e.hint ?? ""));
    expect(bad.map((e) => e.id)).toEqual([]);
  });
  it("chapter 7's plural practice says what the plural needs", () => {
    const e = initialState.exercises.find((x) => x.id === "lesson-b1-media-controlled_practice")!;
    expect(e.hint).toMatch(/meervoud/i);
  });
});

describe("AI recheck: a swapped short word is not a typo (B1 walk 2026-12-13)", () => {
  const e = () => initialState.exercises.find((x) => x.id === "lesson-b1-services-controlled_practice")!;
  const passed = { correctnessScore: 1, communicativeSuccess: true, targetError: "none" } as Parameters<typeof shouldAskAiToRecheck>[2];
  it("'Kunt u je naam…' is checked by the AI, not waved through as a typo of 'Kunt u uw naam…'", () => {
    expect(shouldAskAiToRecheck(e(), "Kunt u je naam hier invullen?", passed)).toBe(true);
  });
  it("a real typo of the accepted answer still skips the AI", () => {
    expect(shouldAskAiToRecheck(e(), "Kunt u uw naam hier invulen?", passed)).toBe(false);
  });
});

describe("migrateState: lesson content always comes from the code (B1 walk 2026-12-13)", () => {
  it("a stored copy of a lesson, item or grammar pattern does not override edited content", () => {
    const stale = structuredClone(initialState) as AppState;
    const lesson = stale.lessons.find((l) => l.id === "lesson-b1-services")!;
    lesson.grammarPatternIds = ["gp-register-opinion"];
    lesson.itemIds = ["item-ik-woon"];
    lesson.title = "Old title";
    stale.languageItems.find((i) => i.id === "item-balie")!.translation = "stale";
    stale.grammarPatterns.find((g) => g.id === "gp-perfect-zijn")!.explanation = "stale";
    const s = migrateState(stale);
    const fresh = initialState.lessons.find((l) => l.id === "lesson-b1-services")!;
    const l = s.lessons.find((x) => x.id === "lesson-b1-services")!;
    expect(l.grammarPatternIds).toEqual(fresh.grammarPatternIds);
    expect(l.itemIds).toEqual(fresh.itemIds);
    expect(l.title).toBe(fresh.title);
    expect(s.languageItems.find((i) => i.id === "item-balie")!.translation).not.toBe("stale");
    expect(s.grammarPatterns.find((g) => g.id === "gp-perfect-zijn")!.explanation).not.toBe("stale");
  });
});

describe("REQUIRED_TERM_GROUPS stay in step with the content (B1 walk 2026-12-13)", () => {
  // The groups live in logic.ts, apart from the lessons: chapter 4's practice
  // changed to "Kunt u … verzetten?" and the stale group still demanded "moet".
  it("every group can be met by its exercise's own listed answers", () => {
    const bad = Object.entries(REQUIRED_TERM_GROUPS).flatMap(([id, groups]) => {
      const e = initialState.exercises.find((x) => x.id === id);
      if (!e) return [`${id}: no such exercise`];
      const answers = [...e.expectedOutputs, ...e.allowedVariants, e.exampleAnswer ?? "", e.prompt].join(" | ");
      return groups.filter((g) => !g.alternatives.some((a) => matchesTerm(a, answers))).map((g) => `${id}: ${g.label}`);
    });
    expect(bad).toEqual([]);
  });
});

describe("AI recheck: a free-written answer that misses the keywords (B1 walk 2026-12-13)", () => {
  const ex = (id: string) => initialState.exercises.find((x) => x.id === id)!;
  const failed = { correctnessScore: 0.3, communicativeSuccess: false, targetError: "vocabulary" } as Parameters<typeof shouldAskAiToRecheck>[2];
  it("a definition in the learner's own words is judged by the AI", () => {
    expect(shouldAskAiToRecheck(ex("lesson-b1-transport-retrieval"), "Je gaat tijdens een reis van de ene trein naar een andere trein.", failed)).toBe(true);
  });
  it("a fill-in stays with the quick check", () => {
    expect(shouldAskAiToRecheck(ex("lesson-b1-transport-controlled_practice"), "inchecken en dan uitchecken", failed)).toBe(false);
  });
});

describe("content: grammar terms take the right article (B1 walk 2026-12-13)", () => {
  it("het passief, het perfectum, het imperfectum", () => {
    const text = JSON.stringify([initialState.exercises, initialState.lessons, initialState.grammarPatterns]);
    expect(text).not.toMatch(/\bde (passief|perfectum|imperfectum)\b/i);
  });
});

import { wordsTypedInGaps } from "@/lib/logic";
describe("wordsTypedInGaps — what the learner put in the gaps (chapter 7 walk 2026-12-13)", () => {
  const twoGaps = "Vul in: 'Ik ___ vorig jaar mijn diploma ___.' (halen)";
  it("pulls both gap words out of a filled-in sentence", () => {
    expect(wordsTypedInGaps(twoGaps, "Ik heb vorig jaar mijn diploma gehaalt.")).toBe("heb … gehaalt");
  });
  it("uses a bare short answer as it is", () => {
    expect(wordsTypedInGaps(twoGaps, "heb gehaald")).toBe("heb gehaald");
  });
  it("names nothing when a long answer does not follow the template", () => {
    expect(wordsTypedInGaps(twoGaps, "Vorig jaar heb ik eindelijk mijn diploma gehaald.")).toBeUndefined();
  });
});

describe("content: every generated B1 chapter names the grammar it practises (B1 walk 2026-12-13)", () => {
  it("has at least one grammar pattern, so the grader can judge the target form", () => {
    const untagged = initialState.lessons
      .filter((l) => /^lesson-b1-/.test(l.id) && l.grammarPatternIds.length === 0)
      .map((l) => l.id);
    expect(untagged).toEqual([]);
  });
});

describe("fill-ins with several blanks: every blank must be right (B1 walk chapters 10–13, 2026-12-13)", () => {
  const ex = (id: string) => initialState.exercises.find((x) => x.id === id)!;
  const grade = (id: string, answer: string) => evaluateExerciseDeterministically(answer, ex(id));
  it("fails the adjective error the step teaches ('een duurzame gebied')", () => {
    expect(grade("lesson-b1-environment-controlled_practice", "Overvecht wordt een duurzame wijk en het centrum een duurzame gebied.").communicativeSuccess).toBe(false);
  });
  it("fails a missing separable particle ('Neem een recente pasfoto.')", () => {
    expect(grade("lesson-b1-institutions-controlled_practice", "Neem een recente pasfoto.").communicativeSuccess).toBe(false);
  });
  it("fails the wrong auxiliary ('Mijn zus heeft … afgestudeerd')", () => {
    expect(grade("lesson-b1-professional-controlled_practice", "Mijn zus heeft in 2021 afgestudeerd aan de Hogeschool.").communicativeSuccess).toBe(false);
  });
  it("fails a wrong word in the second blank ('van planning om')", () => {
    expect(grade("lesson-b1-future-controlled_practice", "Wij zijn van planning om volgend jaar te verhuizen.").communicativeSuccess).toBe(false);
  });
  it("calls a near miss in one blank a spelling slip ('gehaalt')", () => {
    const r = grade("lesson-b1-learning-controlled_practice", "Ik heb vorig jaar mijn rijbewijs gehaalt.");
    expect(r.communicativeSuccess).toBe(false);
    expect(r.targetError).toBe("spelling");
  });
  it("passes every blank right, as the sentence or as the bare words", () => {
    expect(grade("lesson-b1-environment-controlled_practice", "Overvecht wordt een duurzame wijk en het centrum een duurzaam gebied.").communicativeSuccess).toBe(true);
    expect(grade("lesson-b1-institutions-controlled_practice", "Neem een recente pasfoto mee.").communicativeSuccess).toBe(true);
    expect(grade("lesson-b1-learning-controlled_practice", "Ik heb vorig jaar mijn rijbewijs gehaald.").communicativeSuccess).toBe(true);
  });
  it("every multi-blank fill-in whose answers map one per blank fails a half-right answer", () => {
    const leaky = initialState.exercises.filter((e) => e.scoringMode !== "rubric").flatMap((e) => {
      const m = e.prompt.match(/'([^']*___[^']*___[^']*)'/);
      if (!m) return [];
      const parts = m[1].split(/_{2,}/);
      if (parts.length - 1 !== e.expectedOutputs.length) return [];
      // Fill the first blank wrongly, the rest rightly.
      const half = parts.map((p, i) => p + (i < e.expectedOutputs.length ? (i === 0 ? "xyzzy" : e.expectedOutputs[i]) : "")).join("");
      return evaluateExerciseDeterministically(half, e).communicativeSuccess ? [e.id] : [];
    });
    expect(leaky).toEqual([]);
  });
});

describe("fill-in feedback tells an ending error from a spelling slip (chapters 11 and 13 walk 2026-12-13)", () => {
  const ex = (id: string) => initialState.exercises.find((x) => x.id === id)!;
  it("'een duurzame gebied' is the adjective ending the step teaches, not a typo", () => {
    const e = ex("lesson-b1-environment-controlled_practice");
    const answer = "Overvecht wordt een duurzame wijk en het centrum een duurzame gebied.";
    const r = evaluateExerciseDeterministically(answer, e);
    expect(r.targetError).not.toBe("spelling");
    // Only the wrong blank is named, not the right one before it.
    expect(buildFeedback(e, r, answer).explanation).toMatch(/^“duurzame” isn’t/);
  });
  it("'bedraagd' is a spelling slip, and the feedback names it", () => {
    const e = ex("lesson-b1-rights-focus_on_form");
    const answer = "De huur bedraagd € 950 per maand.";
    const r = evaluateExerciseDeterministically(answer, e);
    expect(r.targetError).toBe("spelling");
    expect(buildFeedback(e, r, answer).explanation).toMatch(/“bedraagd”/);
  });
});

describe("multi-blank fill-ins (hotfix 2026-12-13: correct 'mijn broer, mijn moeder, mijn vader' was rejected)", async () => {
  const { extractClozeTemplate } = await import("@/lib/markdown");
  const multi = initialState.exercises
    .map((e) => ({ e, parts: extractClozeTemplate(e.prompt) }))
    .filter(({ parts }) => parts.length >= 3);

  it("finds the multi-blank exercises", () => {
    expect(multi.length).toBeGreaterThanOrEqual(20);
  });

  it.each(multi.map(({ e, parts }) => [e.id, e, parts] as const))("%s declares one answer list per blank", (_id, e, parts) => {
    expect(e.gapAnswers?.length).toBe(parts.length - 1);
  });

  it.each(multi.map(({ e, parts }) => [e.id, e, parts] as const))("%s accepts its correct completion and rejects each wrong blank", (_id, e, parts) => {
    const right = e.gapAnswers!.map((alts) => alts[0]);
    // What a learner would type: the quoted sentence with the blanks filled.
    const sentence = (values: string[]) => parts
      .map((p, i) => (i === 0 ? p.split(/[‘'"*:]\s*/).pop()! : p.replace(/[’'"*]+$/, "")) + (values[i] ?? ""))
      .join("");
    for (const input of [sentence(right), right.join(" ")]) {
      const ev = evaluateExerciseDeterministically(input, e);
      expect(ev.correctnessScore, input).toBe(1);
      expect(buildFeedback(e, ev, input).retryRequested, input).toBe(false);
    }
    right.forEach((_, i) => {
      const wrong = right.map((v, j) => (j === i ? "xyzzy" : v));
      const ev = evaluateExerciseDeterministically(sentence(wrong), e);
      expect(ev.correctnessScore, `blank ${i + 1} wrong`).toBeLessThan(1);
      expect(buildFeedback(e, ev, sentence(wrong)).retryRequested, `blank ${i + 1} wrong`).toBe(true);
    });
  });
});

describe("attempt history order (review 2026-12-13: Supabase loads newest first)", async () => {
  const { latestAttemptFor, recentAttemptsFor, attemptPassed } = await import("@/lib/logic");
  const at = (id: string, minutes: number, extra: Partial<Attempt> = {}): Attempt => ({
    id, sessionId: "s1", exerciseId: "ex1", userId: "u1", inputText: id, correctnessScore: 0.3,
    communicativeSuccess: false, targetError: "none", retryCount: 0, latencyMs: 0,
    createdAt: new Date(Date.UTC(2026, 11, 13, 10, minutes)).toISOString(), ...extra,
  });
  const failed = at("failed", 1);
  const passed = at("passed", 2, { correctnessScore: 1, communicativeSuccess: true });
  const otherSession = at("old-session", 0, { sessionId: "s0", correctnessScore: 1, communicativeSuccess: true });

  it.each([["oldest first", [otherSession, failed, passed]], ["newest first", [passed, failed, otherSession]]])(
    "uses the latest attempt in this session (%s)", (_label, attempts) => {
      expect(latestAttemptFor(attempts as Attempt[], { userId: "u1", sessionId: "s1", exerciseId: "ex1" })?.id).toBe("passed");
    });

  it("ignores attempts from another session or learner", () => {
    expect(latestAttemptFor([otherSession, at("x", 5, { userId: "u2" })], { userId: "u1", sessionId: "s1", exerciseId: "ex1" })).toBeUndefined();
  });

  it.each([["oldest first", false], ["newest first", true]])("shows the five newest attempts, newest first (%s)", (_label, reversed) => {
    const all = Array.from({ length: 8 }, (_, i) => at(`a${i}`, i));
    const ids = recentAttemptsFor(reversed ? [...all].reverse() : all, "u1").map((a) => a.id);
    expect(ids).toEqual(["a7", "a6", "a5", "a4", "a3"]);
  });

  it("one outcome drives the label, colour and tick", () => {
    expect(attemptPassed(failed)).toBe(false);
    expect(attemptPassed(passed)).toBe(true);
    expect(attemptPassed(at("high-but-failed", 3, { correctnessScore: 0.9, communicativeSuccess: false }))).toBe(false);
  });

  it("the store loads attempts oldest first", async () => {
    const fs = await import("node:fs/promises");
    const src = await fs.readFile("lib/store.ts", "utf8");
    const block = src.slice(src.indexOf('.from("step_attempts")'), src.indexOf('.from("step_attempts")') + 300);
    expect(block).toContain('.order("created_at", { ascending: true })');
  });

  it("the dashboard label and pill both use attemptPassed", async () => {
    const fs = await import("node:fs/promises");
    const src = await fs.readFile("app/(app)/dashboard/page.tsx", "utf8");
    expect(src).not.toMatch(/attempt\.targetError === "none" \?/);
  });
});
