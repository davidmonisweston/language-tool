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
