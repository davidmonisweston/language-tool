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

function stateWithActiveReview(): AppState {
  return {
    ...initialState,
    lessonSessions: [
      // In-progress review session for a lesson the user already completed.
      session({ id: "active-review", currentStepIndex: 1, isReview: true }),
      // A prior completed session for that same lesson (so it counts as "done").
      session({ id: "old-complete", currentStepIndex: 5, state: "completed", createdAt: "2026-01-01T00:00:00.000Z" }),
    ],
  } as AppState;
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
});
