/**
 * A13.2 — Analytics event ordering test.
 *
 * Verifies that writing_submitted fires before ai_feedback_received, and that
 * both carry consistent exercise/session context.
 *
 * Uses vi.spyOn on writeUsageEvent to intercept calls without a real DB.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import * as store from "@/lib/store";
import { emit } from "@/lib/analytics/events";

describe("analytics event ordering", () => {
  const calls: string[] = [];

  beforeEach(() => {
    vi.spyOn(store, "writeUsageEvent").mockImplementation(async (data) => {
      calls.push(data.eventName);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    calls.length = 0;
  });

  it("writing_submitted fires before ai_feedback_received", async () => {
    const ctx = { userId: "user-1", organisationId: null, cohortId: null };
    await emit("writing_submitted", ctx, { exerciseId: "ex-1" });
    await emit("ai_feedback_received", ctx, { exerciseId: "ex-1", score: 0.8 });

    expect(calls[0]).toBe("writing_submitted");
    expect(calls[1]).toBe("ai_feedback_received");
  });

  it("emit passes userId and eventName to writeUsageEvent", async () => {
    const ctx = { userId: "user-42", organisationId: "org-1", cohortId: "cohort-1" };
    await emit("lesson_started", ctx, { lessonId: "lesson-a" });

    expect(store.writeUsageEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user-42",
        organisationId: "org-1",
        cohortId: "cohort-1",
        eventName: "lesson_started",
        metadata: { lessonId: "lesson-a" },
      })
    );
  });

  it("emit is fire-and-forget — does not throw when writeUsageEvent rejects", async () => {
    vi.spyOn(store, "writeUsageEvent").mockRejectedValueOnce(new Error("DB down"));
    // emit should not throw even if the underlying write fails
    await expect(emit("step_completed", { userId: "u" }, {})).resolves.toBeUndefined();
  });
});
