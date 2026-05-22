import { describe, it, expect } from "vitest";
import { normalize, transcriptSimilarity, firstMismatchSegment, scoreVariantAttempt, reviewBand, nextInterval, BAND_INTERVALS, updateReviewForItem, pickNextLesson, computeDashboard, computeAdvance, exerciseStrands, PRONUNCIATION_PASS_THRESHOLD, scorePronunciationAttempt } from "@/lib/logic";
import type { AppState, Attempt, CanDoStatement, CEFRBand, Exercise, Lesson, LessonSession, PronunciationResult, ReviewSchedule, UserProfile } from "@/lib/types";
import { DEMO_USER_ID } from "@/lib/data";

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

function makeStubAttempt(id: string, exerciseId: string): Attempt {
  return {
    id,
    exerciseId,
    userId: DEMO_USER_ID,
    inputText: "test input",
    inputAudioUrl: null,
    correctnessScore: 0.9,
    communicativeSuccess: true,
    targetError: "none",
    retryCount: 0,
    latencyMs: 0,
    createdAt: new Date().toISOString(),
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
} = {}): AppState {
  return {
    users: [makeUserProfile()],
    courseSections: [],
    lessons: overrides.lessons ?? [],
    languageItems: [],
    grammarPatterns: [],
    exercises: [],
    lessonSessions: overrides.sessions ?? [],
    attempts: overrides.attempts ?? [],
    feedbackEvents: [],
    reviewSchedules: overrides.reviews ?? [],
    errorProfiles: [],
    canDoStatements: overrides.canDos ?? [],
    placementTasks: [],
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

describe("computeDashboard — active session", () => {
  it("activeSession is populated when there is an active non-completed session", () => {
    const activeSession = makeStubSession("s-active", "l1", { state: "active" });
    const state = makeDashboardState({ sessions: [activeSession] });
    const result = computeDashboard(state, DEMO_USER_ID);
    expect(result.activeSession).not.toBeNull();
    expect(result.activeSession!.id).toBe("s-active");
  });

  it("activeSession is null when the only session for that lesson is completed", () => {
    // A completed session for l1 means done.has(l1) is true; an active session
    // for l1 is therefore excluded (it covers the same lessonId as a completed one)
    const completedSession = makeStubSession("s-done", "l1", { state: "completed" });
    const activeForSameLesson = makeStubSession("s-active", "l1", { state: "active" });
    const state = makeDashboardState({ sessions: [completedSession, activeForSameLesson] });
    const result = computeDashboard(state, DEMO_USER_ID);
    expect(result.activeSession).toBeNull();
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
    // Should be the last 5 (indices 3–7)
    expect(result.recentAttempts[0].id).toBe("a3");
    expect(result.recentAttempts[4].id).toBe("a7");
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
  };
}

describe("computeAdvance — mid-session", () => {
  it("increments currentStepIndex when not on last exercise", () => {
    const ex1 = makeStubExercise("ex1", "l1");
    const ex2 = makeStubExercise("ex2", "l1");
    const lesson = makeStubLesson("l1", { exerciseIds: ["ex1", "ex2"] });
    const session = makeStubSession("s1", "l1", { currentStepIndex: 0 });
    const state = makeAdvanceState({ lessons: [lesson], exercises: [ex1, ex2], sessions: [session] });

    const result = computeAdvance(state, "s1");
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

    const result = computeAdvance(state, "s1");
    expect(result.completed).toBe(true);
    expect(state.lessonSessions[0].state).toBe("completed");
  });

  it("completed result includes bandAdvanced: null when no band transition", () => {
    const ex1 = makeStubExercise("ex1", "l1");
    const lesson = makeStubLesson("l1", { exerciseIds: ["ex1"] });
    const session = makeStubSession("s1", "l1", { currentStepIndex: 0 });
    const state = makeAdvanceState({ lessons: [lesson], exercises: [ex1], sessions: [session] });

    const result = computeAdvance(state, "s1");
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

    const result = computeAdvance(state, "s1");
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

    computeAdvance(state, "s1");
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

    const result = computeAdvance(state, "s1");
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

    const result = computeAdvance(state, "s1");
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
  it("pushes a new ReviewSchedule on first success", () => {
    const state = makeState();
    updateReviewForItem(state, "item-abc", true);
    expect(state.reviewSchedules).toHaveLength(1);
    const r = state.reviewSchedules[0];
    expect(r.itemId).toBe("item-abc");
    expect(r.lastResult).toBe("success");
    expect(r.consecutiveSuccesses).toBe(1);
    expect(r.lapsesCount).toBe(0);
    expect(new Date(r.dueAt).getTime()).toBeGreaterThan(Date.now());
  });

  it("pushes a new ReviewSchedule on first failure", () => {
    const state = makeState();
    updateReviewForItem(state, "item-abc", false);
    const r = state.reviewSchedules[0];
    expect(r.lastResult).toBe("failure");
    expect(r.consecutiveSuccesses).toBe(0);
    expect(r.lapsesCount).toBe(1);
  });
});

describe("updateReviewForItem — updates existing schedule", () => {
  it("correct answer advances band acquisition → consolidation", () => {
    const existing = makeSchedule({ consecutiveSuccesses: 2, lapsesCount: 0 });
    const state = makeState([existing]);
    updateReviewForItem(state, "item-test", true);
    const r = state.reviewSchedules[0];
    expect(r.consecutiveSuccesses).toBe(3);
    // consolidation band maps to recalled_once status
    expect(r.status).toBe("recalled_once");
    expect(new Date(r.dueAt).getTime()).toBeGreaterThan(Date.now());
  });

  it("correct answer at maintenance stays at maintenance with stable status", () => {
    const existing = makeSchedule({ consecutiveSuccesses: 7, lapsesCount: 0, status: "stable" });
    const state = makeState([existing]);
    updateReviewForItem(state, "item-test", true);
    const r = state.reviewSchedules[0];
    expect(r.consecutiveSuccesses).toBe(8);
    expect(r.status).toBe("stable");
    expect(r.intervalDays).toBeGreaterThanOrEqual(BAND_INTERVALS.maintenance[0]);
  });

  it("wrong answer demotes band and marks status as failed", () => {
    const existing = makeSchedule({ consecutiveSuccesses: 3, lapsesCount: 0 }); // consolidation
    const state = makeState([existing]);
    updateReviewForItem(state, "item-test", false);
    const r = state.reviewSchedules[0];
    expect(r.status).toBe("failed");
    expect(r.lapsesCount).toBe(1);
    expect(r.intervalDays).toBe(BAND_INTERVALS.acquisition[0]);
  });

  it("already at acquisition with wrong answer stays at acquisition floor", () => {
    const existing = makeSchedule({ consecutiveSuccesses: 0, lapsesCount: 2 });
    const state = makeState([existing]);
    updateReviewForItem(state, "item-test", false);
    const r = state.reviewSchedules[0];
    expect(r.status).toBe("failed");
    expect(r.consecutiveSuccesses).toBe(0);
    expect(r.lapsesCount).toBe(3);
  });

  it("correct answer dueAt is further out than wrong answer dueAt from the same state", () => {
    const stateCorrect = makeState([makeSchedule({ consecutiveSuccesses: 1 })]);
    const stateWrong = makeState([makeSchedule({ consecutiveSuccesses: 1 })]);

    const before = Date.now();
    updateReviewForItem(stateCorrect, "item-test", true);
    updateReviewForItem(stateWrong, "item-test", false);

    const correctDue = new Date(stateCorrect.reviewSchedules[0].dueAt).getTime();
    const wrongDue = new Date(stateWrong.reviewSchedules[0].dueAt).getTime();
    expect(correctDue).toBeGreaterThan(wrongDue);
    expect(wrongDue).toBeGreaterThan(before);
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

  it("with 2 completed sessions (index 0 and 1) and due review items → isReview: true on 3rd", () => {
    // completedSessions % 3 === 2 triggers review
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
    const state = makeSequencerState(lessons, ["l1", "l2"], [dueReview]);
    // 2 completed sessions → completedSessions % 3 === 2 → reviewDue = true
    const result = pickNextLesson(state, DEMO_USER_ID, null);
    expect(result).not.toBeNull();
    expect(result!.isReview).toBe(true);
  });

  it("with 3 completed sessions → isReview: false (review only every 3rd)", () => {
    // completedSessions % 3 === 0 → not review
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
    const state = makeSequencerState(lessons, ["l1", "l2", "l3"], [dueReview]);
    // 3 completed sessions → completedSessions % 3 === 0 → no review cadence trigger
    const result = pickNextLesson(state, DEMO_USER_ID, null);
    expect(result).not.toBeNull();
    expect(result!.isReview).toBe(false);
    expect(result!.lessonId).toBe("l4");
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
    // 2 completed sessions → completedSessions % 3 === 2 → reviewDue = true
    const state = makeSequencerState(lessons, ["l-overdue", "l-recent"], [overdueReview, recentReview]);
    const result = pickNextLesson(state, DEMO_USER_ID, null);
    expect(result).not.toBeNull();
    expect(result!.isReview).toBe(true);
    // sortReviews sorts by dueAt ascending (oldest first), so the most-overdue lesson comes first
    expect(result!.lessonId).toBe("l-overdue");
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
    // 2 completed sessions → completedSessions % 3 === 2 → reviewDue = true
    const state = makeSequencerState(lessons, ["l-oldest", "l-recent"], [oldest, recent]);
    const result = pickNextLesson(state, DEMO_USER_ID, null);
    expect(result?.isReview).toBe(true);
    expect(result?.lessonId).toBe("l-oldest");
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
