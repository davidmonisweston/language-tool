import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { initialState } from "@/lib/data";
import type { LessonSession } from "@/lib/types";

// Reproduces the live "Lesson session not found" bug: /lessons/current created a
// session, then getSessionView re-read DB state to find it — but the read lags
// behind the just-committed write (read-after-write), so the session was absent
// and it 500'd. The fix lets getSessionView accept the known session directly.

const { getAppStateForUserMock } = vi.hoisted(() => ({ getAppStateForUserMock: vi.fn() }));
vi.mock("@/lib/store", () => ({
  getAppStateForUser: getAppStateForUserMock,
  saveLessonSession: vi.fn(),
  recordStepAttempt: vi.fn(),
  upsertUserPreferences: vi.fn(),
}));

const lesson = initialState.lessons.find((l) => l.exerciseIds.length > 0)!;

function knownSession(): LessonSession {
  return {
    id: "session-not-yet-readable",
    userId: "user-1",
    lessonId: lesson.id,
    currentStepIndex: 0,
    state: "active",
    completedStepIds: [],
    retryCounts: {},
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

describe("getSessionView", () => {
  beforeEach(() => {
    getAppStateForUserMock.mockReset();
    // Simulate the lag: the freshly-created session is NOT in the DB read yet.
    getAppStateForUserMock.mockResolvedValue({ ...initialState, lessonSessions: [] });
  });
  afterEach(() => vi.restoreAllMocks());

  it("renders from the known session even when the read does not contain it", async () => {
    const { getSessionView } = await import("@/lib/logic");
    const view = await getSessionView("session-not-yet-readable", "user-1", knownSession());
    expect(view.session.id).toBe("session-not-yet-readable");
    expect(view.lesson.id).toBe(lesson.id);
  });

  it("still throws when no known session is passed and the read lacks it", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { getSessionView } = await import("@/lib/logic");
    await expect(getSessionView("session-not-yet-readable", "user-1")).rejects.toThrow(
      /Lesson session not found/
    );
  });
});
