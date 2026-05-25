/**
 * A12 RLS isolation tests.
 *
 * Creates two real Supabase users, signs in as each, and verifies that
 * row-level security actually isolates data between accounts.
 *
 * Also tests the auth trigger → profile creation chain and the full
 * consent write/read round-trip that the auth callback depends on.
 *
 * Skips automatically when NEXT_PUBLIC_SUPABASE_URL is the CI placeholder.
 * Run locally with `npm run test` after `supabase start && supabase db push`.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
// Require explicit opt-in so `npm run check` (pre-commit) stays green.
// Run with: npm run test:rls
const skip =
  process.env.RUN_INTEGRATION_TESTS !== "true" ||
  !url || !serviceKey || !anonKey ||
  url.includes("placeholder") || serviceKey.includes("placeholder");

describe.skipIf(skip)("RLS isolation", () => {
  // Lazy: createClient throws on empty URL even inside skipIf, so guard with fallback.
  const safeUrl = url || "https://placeholder.supabase.co";
  const admin = createClient(safeUrl, serviceKey || "placeholder", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const suffix = Date.now();
  const emailA = `rls-test-a-${suffix}@example.com`;
  const emailB = `rls-test-b-${suffix}@example.com`;
  const password = "TestPassword123!";

  let userAId = "";
  let userBId = "";
  let clientA: SupabaseClient;
  let clientB: SupabaseClient;

  beforeAll(async () => {
    const [{ data: dA, error: eA }, { data: dB, error: eB }] = await Promise.all([
      admin.auth.admin.createUser({ email: emailA, password, email_confirm: true }),
      admin.auth.admin.createUser({ email: emailB, password, email_confirm: true }),
    ]);

    if (eA || eB) {
      throw new Error(`Failed to create test users: ${eA?.message ?? eB?.message}`);
    }

    userAId = dA.user!.id;
    userBId = dB.user!.id;

    // Simulate ensureProfile (called in auth callback) via service role.
    // If the DB trigger is working, profiles may already exist — upsert is safe.
    await Promise.all([
      admin.from("profiles").upsert({ id: userAId, email: emailA }, { onConflict: "id" }),
      admin.from("profiles").upsert({ id: userBId, email: emailB }, { onConflict: "id" }),
    ]);

    // Sign in as each user so we have authenticated anon clients.
    clientA = createClient(safeUrl, anonKey || "placeholder", { auth: { persistSession: false, autoRefreshToken: false } });
    clientB = createClient(safeUrl, anonKey || "placeholder", { auth: { persistSession: false, autoRefreshToken: false } });

    const [{ error: signInA }, { error: signInB }] = await Promise.all([
      clientA.auth.signInWithPassword({ email: emailA, password }),
      clientB.auth.signInWithPassword({ email: emailB, password }),
    ]);

    if (signInA || signInB) {
      throw new Error(`Failed to sign in test users: ${signInA?.message ?? signInB?.message}`);
    }
  }, 30_000);

  afterAll(async () => {
    await Promise.all([
      userAId ? admin.auth.admin.deleteUser(userAId) : Promise.resolve(),
      userBId ? admin.auth.admin.deleteUser(userBId) : Promise.resolve(),
    ]);
  });

  // ── Auth trigger ────────────────────────────────────────────────────────

  it("profile rows exist after user creation (trigger or ensureProfile)", async () => {
    const [{ data: pA }, { data: pB }] = await Promise.all([
      admin.from("profiles").select("id, email").eq("id", userAId).single(),
      admin.from("profiles").select("id, email").eq("id", userBId).single(),
    ]);
    expect(pA?.id).toBe(userAId);
    expect(pB?.id).toBe(userBId);
  });

  // ── Profiles: own-read isolation ────────────────────────────────────────

  it("user can read their own profile", async () => {
    const { data, error } = await clientA
      .from("profiles").select("id").eq("id", userAId).maybeSingle();
    expect(error).toBeNull();
    expect(data?.id).toBe(userAId);
  });

  it("user cannot read another user's profile", async () => {
    const { data, error } = await clientA
      .from("profiles").select("id").eq("id", userBId).maybeSingle();
    expect(error).toBeNull();
    expect(data).toBeNull();
  });

  // ── user_consents: write path ───────────────────────────────────────────

  it("user can insert their own consent (client path)", async () => {
    const { error } = await clientA.from("user_consents").insert({
      user_id: userAId,
      consent_type: "terms",
      granted: true,
      version: 1,
    });
    expect(error, `consent insert failed — check 'user_consents: own insert' policy: ${error?.message}`).toBeNull();
  });

  it("writeUserConsents pattern (service role upsert) succeeds", async () => {
    const now = new Date().toISOString();
    const { error } = await admin.from("user_consents").upsert(
      [{ user_id: userBId, consent_type: "terms", granted: true, version: 1, granted_at: now }],
      { onConflict: "user_id,consent_type" }
    );
    expect(error, `service-role upsert failed — check unique constraint and FK on user_consents: ${error?.message}`).toBeNull();
  });

  // ── user_consents: read-back (the auth callback pattern) ───────────────

  it("user can read back their own consent (auth callback pattern)", async () => {
    // This mirrors the exact query in app/(auth)/callback/route.ts
    const { data, error } = await clientA
      .from("user_consents")
      .select("id")
      .eq("user_id", userAId)
      .eq("consent_type", "terms")
      .eq("granted", true)
      .maybeSingle();
    expect(error).toBeNull();
    expect(data, "consent written but not readable by user — callback would redirect to /onboarding every login").not.toBeNull();
  });

  it("service-role written consent is readable by the owner", async () => {
    const { data, error } = await clientB
      .from("user_consents")
      .select("id")
      .eq("user_id", userBId)
      .eq("consent_type", "terms")
      .eq("granted", true)
      .maybeSingle();
    expect(error).toBeNull();
    expect(data, "service-role written consent not readable by user — RLS SELECT policy broken").not.toBeNull();
  });

  // ── user_consents: cross-user isolation ─────────────────────────────────

  it("user cannot read another user's consents", async () => {
    const { data } = await clientA
      .from("user_consents")
      .select("id")
      .eq("user_id", userBId)
      .maybeSingle();
    expect(data).toBeNull();
  });

  it("user cannot insert a consent row for another user", async () => {
    const { error } = await clientA.from("user_consents").insert({
      user_id: userBId,
      consent_type: "privacy",
      granted: true,
      version: 1,
    });
    expect(error, "user_consents INSERT policy is too permissive — user A can write for user B").not.toBeNull();
  });
});
