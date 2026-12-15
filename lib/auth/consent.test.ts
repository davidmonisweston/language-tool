import { describe, it, expect, vi, beforeEach } from "vitest";

// Consent must be ENFORCED, not just recorded: audio only goes to a third party
// when the user currently grants speech_processing (and hasn't revoked it).

const { row, calls, upsertError } = vi.hoisted(() => ({
  row: { data: null as { granted: boolean; revoked_at: string | null; version?: number } | null },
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

import { hasConsent, setConsent, isRevocableConsent, CONSENT_VERSIONS, speechAudioIfConsented } from "@/lib/auth/consent";

describe("hasConsent", () => {
  beforeEach(() => {
    row.data = null;
  });

  it("false when no consent row exists", async () => {
    expect(await hasConsent("u1", "speech_processing")).toBe(false);
  });

  it("true only when granted and not revoked", async () => {
    row.data = { granted: true, revoked_at: null, version: CONSENT_VERSIONS.speech_processing };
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

describe("consent versions (review 2026-12-13)", () => {
  beforeEach(() => { row.data = null; });

  it("a grant of older wording no longer counts once the version is raised", async () => {
    row.data = { granted: true, revoked_at: null, version: CONSENT_VERSIONS.speech_processing - 1 };
    expect(await hasConsent("u1", "speech_processing")).toBe(false);
  });

  it("a grant of the current wording counts", async () => {
    row.data = { granted: true, revoked_at: null, version: CONSENT_VERSIONS.speech_processing };
    expect(await hasConsent("u1", "speech_processing")).toBe(true);
  });
});

describe("speechAudioIfConsented: pronunciation audio needs speech consent (review 2026-12-13)", () => {
  beforeEach(() => { row.data = null; });

  it("drops the audio when there is no consent row", async () => {
    expect(await speechAudioIfConsented("u1", "AAAA")).toEqual({ audioBase64: null, consentRequired: true });
  });

  it("drops the audio when consent was withdrawn", async () => {
    row.data = { granted: true, revoked_at: "2026-12-01T00:00:00Z", version: CONSENT_VERSIONS.speech_processing };
    expect(await speechAudioIfConsented("u1", "AAAA")).toEqual({ audioBase64: null, consentRequired: true });
  });

  it("keeps the audio with current consent", async () => {
    row.data = { granted: true, revoked_at: null, version: CONSENT_VERSIONS.speech_processing };
    expect(await speechAudioIfConsented("u1", "AAAA")).toEqual({ audioBase64: "AAAA", consentRequired: false });
  });

  it("does not look up consent for a written answer", async () => {
    expect(await speechAudioIfConsented("u1", null)).toEqual({ audioBase64: null, consentRequired: false });
  });
});

describe("lesson attempt route gates pronunciation audio", () => {
  it("passes the audio through speechAudioIfConsented before grading", async () => {
    const fs = await import("node:fs/promises");
    const src = await fs.readFile("app/api/lessons/[sessionId]/attempt/route.ts", "utf8");
    const gate = src.indexOf("speechAudioIfConsented(");
    expect(gate).toBeGreaterThan(-1);
    expect(gate).toBeLessThan(src.indexOf("submitLessonAttempt("));
    expect(src).toContain("audioBase64: speech.audioBase64");
  });
});

describe("speech consent wording names what it covers (review 2026-12-13)", () => {
  it("onboarding and Settings both name conversation, transcription and both providers", async () => {
    const { onboarding } = await import("@/messages/en-GB/onboarding");
    const { settings } = await import("@/messages/en-GB/settings");
    for (const text of [onboarding.speechProcessingLabel, settings.speechConsentHelp]) {
      expect(text).toMatch(/conversation/i);
      expect(text).toMatch(/transcri/i);
      expect(text).toMatch(/OpenAI/);
      expect(text).toMatch(/Azure/);
    }
  });
});

describe("conversation player checks consent before the microphone (review 2026-12-13)", () => {
  it("asks /api/consent/speech before calling getUserMedia", async () => {
    const fs = await import("node:fs/promises");
    const src = await fs.readFile("components/conversation-player.tsx", "utf8");
    const check = src.indexOf('fetch("/api/consent/speech")');
    expect(check).toBeGreaterThan(-1);
    expect(check).toBeLessThan(src.indexOf("getUserMedia({"));
  });
});

// Onboarding must not report completion when the consent choices failed to save
// (review 2026-12-13: writeUserConsents swallowed every error).
describe("writeUserConsents", () => {
  const rows = [{ type: "terms" as const, version: 1, granted: true }];
  beforeEach(() => { upsertError.value = null; });

  it("reports success when the rows save", async () => {
    const { writeUserConsents } = await import("@/lib/store");
    expect(await writeUserConsents("u1", rows)).toBe(true);
  });

  it("reports failure when the database returns an error", async () => {
    const { writeUserConsents } = await import("@/lib/store");
    upsertError.value = { message: "boom" };
    expect(await writeUserConsents("u1", rows)).toBe(false);
  });

  it("onboarding stops before recording completion when the save fails", async () => {
    const fs = await import("node:fs/promises");
    const src = await fs.readFile("app/(app)/onboarding/actions.ts", "utf8");
    const save = src.indexOf("await writeUserConsents(");
    const done = src.indexOf("onboarding_complete");
    expect(save).toBeGreaterThan(-1);
    expect(src.slice(save, done)).toMatch(/if \(!saved\) \{\s*return \{ error:/);
  });
});
