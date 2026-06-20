import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { initialState } from "@/lib/data";
import type { AppState, LessonSession } from "@/lib/types";

// Reproduces the live "Done never advances" bug on spaced review: /lessons/current
// re-runs startLesson on every refresh. A review session's lessonId is a lesson
// the user already completed, so the old resume guard (!done.has(lessonId))
// refused to resume it — startLesson completed it and created a fresh session at
// step 0 each refresh, so the lesson never progressed (and orphaned sessions
// piled up). startLesson must resume the in-progress session when no specific
// lesson is requested.

const { getAppStateForUserMock, saveLessonSessionMock } = vi.hoisted(() => ({
  getAppStateForUserMock: vi.fn(),
  saveLessonSessionMock: vi.fn(),
}));
vi.mock("@/lib/store", () => ({
  getAppStateForUser: getAppStateForUserMock,
  saveLessonSession: saveLessonSessionMock,
  recordStepAttempt: vi.fn(),
  upsertUserPreferences: vi.fn(),
}));

const reviewLessonId = initialState.lessons[0].id;

const userProfile = {
  id: "user-1",
  email: "u@example.com",
  currentBand: "A2 Consolidation",
  goal: "",
  selfRatedCefr: "",
  duolingoStatus: "",
  lessonLength: "medium",
  skillFocus: ["reading"],
  overrideB1: false,
} as AppState["users"][number];

function session(overrides: Partial<LessonSession> & Pick<LessonSession, "id">): LessonSession {
  return {
    userId: "user-1",
    lessonId: reviewLessonId,
    currentStepIndex: 0,
    state: "active",
    completedStepIds: [],
    retryCounts: {},
    createdAt: "2026-01-02T00:00:00.000Z",
    updatedAt: "2026-01-02T00:00:00.000Z",
    ...overrides,
  };
}

function stateWith(sessions: LessonSession[]): AppState {
  return {
    ...initialState,
    users: [userProfile],
    reviewSchedules: [],
    lessonSessions: sessions,
  } as AppState;
}

function stateWithActiveReview(): AppState {
  return stateWith([
    // In-progress review session for a lesson the user already completed.
    session({ id: "active-review", currentStepIndex: 1, isReview: true }),
    // A prior completed session for that same lesson (so it counts as "done").
    session({ id: "old-complete", currentStepIndex: 5, state: "completed", createdAt: "2026-01-01T00:00:00.000Z" }),
  ]);
}

describe("startLesson", () => {
  beforeEach(() => {
    getAppStateForUserMock.mockReset();
    saveLessonSessionMock.mockReset();
    getAppStateForUserMock.mockResolvedValue(stateWithActiveReview());
  });
  afterEach(() => vi.restoreAllMocks());

  it("resumes the active session even when its lesson was already completed", async () => {
    const { startLesson } = await import("@/lib/logic");
    const result = await startLesson("user-1", null);
    expect(result.resumed).toBe(true);
    expect(result.sessionId).toBe("active-review");
    // Must not complete the active session and spin up a replacement.
    expect(saveLessonSessionMock).not.toHaveBeenCalled();
  });

  it("with multiple active sessions, resumes the most-progressed and completes the orphans", async () => {
    getAppStateForUserMock.mockResolvedValue(
      stateWith([
        session({ id: "orphan-new", currentStepIndex: 0, createdAt: "2026-01-03T00:00:00.000Z" }),
        session({ id: "real-progress", currentStepIndex: 4, createdAt: "2026-01-02T00:00:00.000Z" }),
        session({ id: "orphan-old", currentStepIndex: 0, createdAt: "2026-01-01T00:00:00.000Z" }),
      ])
    );
    const { startLesson } = await import("@/lib/logic");
    const result = await startLesson("user-1", null);
    // Resume the most-progressed session, not the newest-started orphan.
    expect(result.sessionId).toBe("real-progress");
    // The two orphans are completed (deduped); the resumed one is not re-saved.
    const completedIds = saveLessonSessionMock.mock.calls.map((c) => c[0].id).sort();
    expect(completedIds).toEqual(["orphan-new", "orphan-old"]);
    for (const call of saveLessonSessionMock.mock.calls) {
      expect(call[0].state).toBe("completed");
    }
  });
});

describe("adminStartLessonAtStep — admin jump to any lesson/step", () => {
  let state: AppState;
  beforeEach(() => {
    getAppStateForUserMock.mockReset();
    saveLessonSessionMock.mockReset();
    state = stateWith([]); // no active session
    getAppStateForUserMock.mockImplementation(async () => state);
    // Reflect saves back into the mocked state so the helper's second read sees
    // the freshly-created pinned session.
    saveLessonSessionMock.mockImplementation(async (s: LessonSession) => {
      const idx = state.lessonSessions.findIndex((x) => x.id === s.id);
      if (idx >= 0) state.lessonSessions[idx] = s;
      else state.lessonSessions.push(s);
    });
  });
  afterEach(() => vi.restoreAllMocks());

  it("starts an out-of-band lesson at the requested step, bypassing gating", async () => {
    // A lesson NOT in the learner's current band — normal sequencing would gate
    // it, but an admin pin must start it anyway.
    const lesson =
      initialState.lessons.find((l) => l.cefrBand !== userProfile.currentBand && l.exerciseIds.length >= 3) ??
      initialState.lessons.find((l) => l.exerciseIds.length >= 3)!;
    const { adminStartLessonAtStep } = await import("@/lib/logic");

    const result = await adminStartLessonAtStep("user-1", lesson.id, 2);
    expect(result.lessonId).toBe(lesson.id);
    expect(result.stepIndex).toBe(2);
    const saved = state.lessonSessions.find((s) => s.id === result.sessionId);
    expect(saved?.currentStepIndex).toBe(2);
    expect(saved?.lessonId).toBe(lesson.id);
  });

  it("clamps an out-of-range step to the last playable step", async () => {
    const lesson = initialState.lessons.find((l) => l.exerciseIds.length >= 2)!;
    const { adminStartLessonAtStep } = await import("@/lib/logic");
    const result = await adminStartLessonAtStep("user-1", lesson.id, 999);
    expect(result.stepIndex).toBe(lesson.exerciseIds.length - 1);
  });
});

describe("computeDashboard / startLesson agree on the active session", () => {
  it("both pick the same session, and the dashboard reports where you left off", async () => {
    getAppStateForUserMock.mockReset();
    const state = stateWith([
      session({ id: "active-review", currentStepIndex: 1, isReview: true }),
      session({ id: "old-complete", currentStepIndex: 5, state: "completed", createdAt: "2026-01-01T00:00:00.000Z" }),
    ]);
    getAppStateForUserMock.mockResolvedValue(state);
    const { startLesson, computeDashboard } = await import("@/lib/logic");

    const dash = computeDashboard(state, "user-1");
    const started = await startLesson("user-1", null);

    // The single source of truth: dashboard "active" === the session startLesson resumes.
    expect(dash.activeSession?.id).toBe("active-review");
    expect(started.sessionId).toBe(dash.activeSession?.id);
    // Plain-language "where you left off": real lesson title + step progress.
    expect(dash.activeLesson?.title).toBe(initialState.lessons[0].title);
    expect(dash.activeLesson?.currentStep).toBe(2); // currentStepIndex 1 → step 2
    expect(dash.activeLesson?.totalSteps).toBe(initialState.lessons[0].exerciseIds.length);
  });
});
