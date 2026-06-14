// Regression tests for reconcileRealtimeSessionCost — the realtime cost
// reconciliation is a client-trust surface, so the query MUST be (a) monotonic
// upward (only raises cost: anti-cap-evasion / anti-replay) and (b) scoped to the
// caller's own row (anti cross-user tamper). These properties live in the query
// filters, so we assert the filter chain rather than hitting a real DB.

import { describe, it, expect, vi, beforeEach } from "vitest";
import { BILLABLE_OPERATIONS } from "@/lib/billable-operations";

const chainCalls: Record<string, unknown[][]> = {};
function record(name: string, args: unknown[]) {
  (chainCalls[name] ??= []).push(args);
}

const chain: Record<string, (...a: unknown[]) => unknown> = {
  update: (...a) => { record("update", a); return chain; },
  eq: (...a) => { record("eq", a); return chain; },
  lt: (...a) => { record("lt", a); return Promise.resolve({ error: null }); },
};

vi.mock("@/lib/supabase", () => ({
  serviceClient: () => ({ from: (...a: unknown[]) => { record("from", a); return chain; } }),
}));

describe("reconcileRealtimeSessionCost", () => {
  beforeEach(() => { for (const k of Object.keys(chainCalls)) delete chainCalls[k]; });

  async function run() {
    const { reconcileRealtimeSessionCost } = await import("@/lib/store");
    await reconcileRealtimeSessionCost({
      realtimeSessionId: "sess-123",
      userId: "user-1",
      inputUnits: 500,
      outputUnits: 800,
      costEstimateGbp: 0.0123,
    });
  }

  it("only ever RAISES cost — filters on cost_estimate_gbp < new cost (monotonic floor)", async () => {
    await run();
    expect(chainCalls.lt).toBeDefined();
    expect(chainCalls.lt[0]).toEqual(["cost_estimate_gbp", 0.0123]);
  });

  it("is scoped to the caller's own row + operation (anti cross-user tamper)", async () => {
    await run();
    const eqArgs = (chainCalls.eq ?? []).map((a) => `${a[0]}=${String(a[1])}`);
    expect(eqArgs).toContain("user_id=user-1");
    expect(eqArgs).toContain("related_id=sess-123");
    expect(eqArgs).toContain(`operation=${BILLABLE_OPERATIONS.CONVERSATION_REALTIME_SESSION}`);
  });

  it("writes to billable_usage", async () => {
    await run();
    expect(chainCalls.from[0]).toEqual(["billable_usage"]);
  });
});
