import { describe, it, expect, vi, beforeEach } from "vitest";

// Consent must be ENFORCED, not just recorded: audio only goes to a third party
// when the user currently grants speech_processing (and hasn't revoked it).

const { row, calls, upsertError } = vi.hoisted(() => ({
  row: { data: null as { granted: boolean; revoked_at: string | null } | null },
  calls: [] as { table: string; op: string; row: Record<string, unknown> }[],
  upsertError: { value: null as null | { message: string } },
}));
vi.mock("@/lib/supabase", () => ({
  serviceClient: () => ({
    from: (table: string) => ({
      select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve(row) }) }) }),
      upsert: (r: Record<string, unknown>) => {
        calls.push({ table, op: "upsert", row: r });
        return Promise.resolve({ error: upsertError.value });
      },
      insert: (r: Record<string, unknown>) => {
        calls.push({ table, op: "insert", row: r });
        return Promise.resolve({ error: null });
      },
    }),
  }),
}));

import { hasConsent, setConsent, isRevocableConsent } from "@/lib/auth/consent";

describe("hasConsent", () => {
  beforeEach(() => {
    row.data = null;
  });

  it("false when no consent row exists", async () => {
    expect(await hasConsent("u1", "speech_processing")).toBe(false);
  });

  it("true only when granted and not revoked", async () => {
    row.data = { granted: true, revoked_at: null };
    expect(await hasConsent("u1", "speech_processing")).toBe(true);
  });

  it("false when granted but later revoked", async () => {
    row.data = { granted: true, revoked_at: "2026-06-01T00:00:00Z" };
    expect(await hasConsent("u1", "speech_processing")).toBe(false);
  });

  it("false when explicitly declined", async () => {
    row.data = { granted: false, revoked_at: null };
    expect(await hasConsent("u1", "speech_processing")).toBe(false);
  });
});

// setConsent: Settings can grant or withdraw speech consent. Withdrawal must
// stamp revoked_at (so hasConsent fails closed); re-granting must clear it.

describe("setConsent", () => {
  beforeEach(() => {
    calls.length = 0;
    upsertError.value = null;
  });

  it("granting writes granted=true and clears revoked_at", async () => {
    expect(await setConsent("u1", "speech_processing", true)).toBe(true);
    const row = calls.find((c) => c.table === "user_consents")!.row;
    expect(row).toMatchObject({ user_id: "u1", consent_type: "speech_processing", granted: true, revoked_at: null });
  });

  it("withdrawing writes granted=false and stamps revoked_at", async () => {
    expect(await setConsent("u1", "speech_processing", false)).toBe(true);
    const row = calls.find((c) => c.table === "user_consents")!.row;
    expect(row.granted).toBe(false);
    expect(typeof row.revoked_at).toBe("string");
    expect(row).not.toHaveProperty("granted_at"); // keep the original grant time
  });

  it("records an audit log entry", async () => {
    await setConsent("u1", "speech_processing", false);
    expect(calls.find((c) => c.table === "audit_logs")?.row).toMatchObject({ action: "consent_revoked", actor_id: "u1" });
  });

  it("returns false and skips the audit entry when the write fails", async () => {
    upsertError.value = { message: "boom" };
    expect(await setConsent("u1", "speech_processing", true)).toBe(false);
    expect(calls.some((c) => c.table === "audit_logs")).toBe(false);
  });

  it("only speech_processing is revocable from Settings", () => {
    expect(isRevocableConsent("speech_processing")).toBe(true);
    expect(isRevocableConsent("terms")).toBe(false);
    expect(isRevocableConsent("anything")).toBe(false);
  });
});
