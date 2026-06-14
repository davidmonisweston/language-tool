import { describe, it, expect } from "vitest";
import {
  checkUserCap,
  CAPS,
  CAP_REGISTRY,
  CapExceededError,
  type DailyUsage,
} from "@/lib/limits";
import { BILLABLE_OPERATIONS } from "@/lib/billable-operations";

const zeroUsage: DailyUsage = {
  gradingCalls: 0,
  pronunciationCalls: 0,
  conversationCalls: 0,
  costGbpToday: 0,
  costGbpThisMonth: 0,
};

describe("CAP_REGISTRY coverage — every paid op is capped unless explicitly exempt", () => {
  // Ops deliberately run WITHOUT a cap, each for a documented reason. Anything
  // NOT in this set MUST carry at least one cap — so a new learner-facing paid
  // op cannot ship with [] and silently run uncapped. Editing this set is a
  // conscious, reviewed decision (this is the safety net caps.ts refers to).
  const UNCAPPED_BY_DESIGN = new Set<string>([
    BILLABLE_OPERATIONS.TTS,                   // routine playback; per-call cost negligible
    BILLABLE_OPERATIONS.SENSE_CHECK,           // admin/CI batch; no user context
    BILLABLE_OPERATIONS.SENSE_CHECK_SCENARIO,  // admin/CI batch; no user context
  ]);

  it("has a CAP_REGISTRY entry for every BILLABLE_OPERATIONS member", () => {
    for (const op of Object.values(BILLABLE_OPERATIONS)) {
      expect(CAP_REGISTRY, `CAP_REGISTRY is missing an entry for "${op}"`).toHaveProperty(op);
    }
  });

  it("every paid op not in the explicit exempt set carries at least one cap", () => {
    const uncapped = Object.values(BILLABLE_OPERATIONS).filter(
      (op) => CAP_REGISTRY[op].length === 0 && !UNCAPPED_BY_DESIGN.has(op)
    );
    expect(uncapped, `uncapped paid ops not in UNCAPPED_BY_DESIGN: ${uncapped.join(", ")}`).toEqual([]);
  });
});

describe("CAPS constants", () => {
  it("grading daily cap is 25", () => expect(CAPS.GRADING_DAILY).toBe(25));
  it("pronunciation daily cap is 50", () => expect(CAPS.PRONUNCIATION_DAILY).toBe(50));
  it("conversation daily cap is 10", () => expect(CAPS.CONVERSATION_DAILY).toBe(10));
  it("monthly cost ceiling is £5", () => expect(CAPS.MONTHLY_COST_GBP).toBe(5.0));
});

describe("checkUserCap — grading_daily", () => {
  it("allows when under limit", () => {
    const result = checkUserCap({ ...zeroUsage, gradingCalls: 24 }, "grading_daily");
    expect(result.allowed).toBe(true);
  });

  it("denies when at the limit", () => {
    const result = checkUserCap({ ...zeroUsage, gradingCalls: 25 }, "grading_daily");
    expect(result.allowed).toBe(false);
  });

  it("denies when over the limit", () => {
    const result = checkUserCap({ ...zeroUsage, gradingCalls: 999 }, "grading_daily");
    expect(result.allowed).toBe(false);
  });

  it("includes resetsAt for daily cap", () => {
    const result = checkUserCap(zeroUsage, "grading_daily");
    expect(result.resetsAt).toBeInstanceOf(Date);
    expect(result.resetsAt!.getTime()).toBeGreaterThan(Date.now());
  });
});

describe("checkUserCap — pronunciation_daily", () => {
  it("allows when under limit", () => {
    const result = checkUserCap({ ...zeroUsage, pronunciationCalls: 49 }, "pronunciation_daily");
    expect(result.allowed).toBe(true);
  });

  it("denies when at the limit", () => {
    const result = checkUserCap({ ...zeroUsage, pronunciationCalls: 50 }, "pronunciation_daily");
    expect(result.allowed).toBe(false);
  });

  it("includes resetsAt for daily cap", () => {
    const result = checkUserCap(zeroUsage, "pronunciation_daily");
    expect(result.resetsAt).toBeInstanceOf(Date);
  });
});

describe("checkUserCap — conversation_daily", () => {
  it("allows when under limit", () => {
    const result = checkUserCap({ ...zeroUsage, conversationCalls: 9 }, "conversation_daily");
    expect(result.allowed).toBe(true);
  });

  it("denies when at the limit", () => {
    const result = checkUserCap({ ...zeroUsage, conversationCalls: 10 }, "conversation_daily");
    expect(result.allowed).toBe(false);
  });
});

describe("checkUserCap — cost_monthly", () => {
  it("allows when under the monthly ceiling", () => {
    const result = checkUserCap({ ...zeroUsage, costGbpThisMonth: 4.99 }, "cost_monthly");
    expect(result.allowed).toBe(true);
  });

  it("denies when at the monthly ceiling", () => {
    const result = checkUserCap({ ...zeroUsage, costGbpThisMonth: 5.0 }, "cost_monthly");
    expect(result.allowed).toBe(false);
  });

  it("does not include resetsAt for monthly cap (no fixed reset time)", () => {
    const result = checkUserCap(zeroUsage, "cost_monthly");
    expect(result.resetsAt).toBeUndefined();
  });
});

describe("CapExceededError", () => {
  it("has the correct name", () => {
    const err = new CapExceededError("cap_grading_daily", "You've hit your limit.", new Date());
    expect(err.name).toBe("CapExceededError");
  });

  it("exposes errorCode and learnerMessage", () => {
    const err = new CapExceededError("cap_cost_monthly", "Monthly ceiling reached.");
    expect(err.errorCode).toBe("cap_cost_monthly");
    expect(err.learnerMessage).toBe("Monthly ceiling reached.");
  });

  it("stores resetsAt when provided", () => {
    const resetDate = new Date("2099-01-01T00:00:00Z");
    const err = new CapExceededError("cap_grading_daily", "msg", resetDate);
    expect(err.resetsAt).toEqual(resetDate);
  });

  it("resetsAt is undefined when not provided", () => {
    const err = new CapExceededError("cap_pronunciation_daily", "msg");
    expect(err.resetsAt).toBeUndefined();
  });

  it("is an instance of Error", () => {
    const err = new CapExceededError("cap_grading_daily", "msg");
    expect(err).toBeInstanceOf(Error);
  });
});
