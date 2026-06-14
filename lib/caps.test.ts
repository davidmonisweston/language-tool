import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { BILLABLE_OPERATIONS } from "@/lib/billable-operations";
import type { DailyUsage } from "@/lib/limits";

// The cap chokepoint must actually BLOCK over-cap operations (the bug the
// adversarial review caught: paid ops recorded usage but never enforced a cap).

const { getUserDailyUsageMock } = vi.hoisted(() => ({ getUserDailyUsageMock: vi.fn() }));
vi.mock("@/lib/store", () => ({ getUserDailyUsage: getUserDailyUsageMock }));

function usage(over: Partial<DailyUsage> = {}): DailyUsage {
  return {
    gradingCalls: 0,
    pronunciationCalls: 0,
    conversationCalls: 0,
    costGbpToday: 0,
    costGbpThisMonth: 0,
    ...over,
  };
}

describe("enforceCaps", () => {
  beforeEach(() => getUserDailyUsageMock.mockReset());
  afterEach(() => vi.restoreAllMocks());

  it("throws cap_cost_monthly when the monthly cost ceiling is hit", async () => {
    getUserDailyUsageMock.mockResolvedValue(usage({ costGbpThisMonth: 5 }));
    const { enforceCaps } = await import("@/lib/caps");
    await expect(enforceCaps("u1", BILLABLE_OPERATIONS.TRANSCRIPTION)).rejects.toMatchObject({
      name: "CapExceededError",
      errorCode: "cap_cost_monthly",
    });
  });

  it("throws the per-op daily cap (checked before cost) for a daily-capped op", async () => {
    getUserDailyUsageMock.mockResolvedValue(usage({ gradingCalls: 25 }));
    const { enforceCaps } = await import("@/lib/caps");
    await expect(enforceCaps("u1", BILLABLE_OPERATIONS.RUBRIC_GRADING)).rejects.toMatchObject({
      errorCode: "cap_grading_daily",
    });
  });

  it("is a no-op for exempt operations (tts) — never even reads usage", async () => {
    const { enforceCaps } = await import("@/lib/caps");
    await expect(enforceCaps("u1", BILLABLE_OPERATIONS.TTS)).resolves.toBeUndefined();
    expect(getUserDailyUsageMock).not.toHaveBeenCalled();
  });

  it("resolves when under all caps", async () => {
    getUserDailyUsageMock.mockResolvedValue(usage());
    const { enforceCaps } = await import("@/lib/caps");
    await expect(enforceCaps("u1", BILLABLE_OPERATIONS.CONVERSATION_TURN)).resolves.toBeUndefined();
  });
});
