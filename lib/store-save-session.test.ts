import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { LessonSession } from "@/lib/types";

// Reproduces the live "Lesson session not found" bug: saveLessonSession swallowed
// the Supabase upsert error, so startLesson returned a session id that was never
// persisted, and /lessons/current then threw the misleading downstream error.
// The fix surfaces the write error; these tests pin that it is not swallowed.

const { upsertMock } = vi.hoisted(() => ({ upsertMock: vi.fn() }));
vi.mock("@/lib/supabase", () => ({
  serviceClient: () => ({ from: () => ({ upsert: upsertMock }) }),
}));

function makeSession(): LessonSession {
  return {
    id: "11111111-1111-1111-1111-111111111111",
    userId: "user-1",
    lessonId: "lesson-x",
    currentStepIndex: 0,
    state: "active",
    completedStepIds: [],
    retryCounts: {},
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

describe("saveLessonSession (Supabase store)", () => {
  beforeEach(() => {
    vi.resetModules();
    upsertMock.mockReset();
    vi.stubEnv("USE_SUPABASE_STORE", "true");
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("throws when the upsert returns an error (no silent swallow)", async () => {
    upsertMock.mockResolvedValue({ error: { message: "insert or update violates foreign key constraint" } });
    const { saveLessonSession } = await import("@/lib/store");
    await expect(
      saveLessonSession(makeSession(), { organisationId: null, cohortId: null })
    ).rejects.toThrow(/Failed to save lesson session/);
  });

  it("resolves when the upsert succeeds", async () => {
    upsertMock.mockResolvedValue({ error: null });
    const { saveLessonSession } = await import("@/lib/store");
    await expect(
      saveLessonSession(makeSession(), { organisationId: null, cohortId: null })
    ).resolves.toBeUndefined();
  });
});
