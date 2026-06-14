import { describe, it, expect, vi, beforeEach } from "vitest";

// Consent must be ENFORCED, not just recorded: audio only goes to a third party
// when the user currently grants speech_processing (and hasn't revoked it).

const { row } = vi.hoisted(() => ({
  row: { data: null as { granted: boolean; revoked_at: string | null } | null },
}));
vi.mock("@/lib/supabase", () => ({
  serviceClient: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve(row) }) }) }),
    }),
  }),
}));

import { hasConsent } from "@/lib/auth/consent";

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
