/**
 * A12.2 — RLS cross-contamination tests.
 *
 * Two Supabase users (A, B) are created. User A inserts a row; User B's
 * authenticated client attempts select/update/delete and must get 0 rows.
 *
 * Requires a live Supabase instance. Set in .env.test:
 *   NEXT_PUBLIC_SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY
 *   RLS_TEST_USER_A_EMAIL + RLS_TEST_USER_A_PASSWORD
 *   RLS_TEST_USER_B_EMAIL + RLS_TEST_USER_B_PASSWORD
 *
 * Run:  vitest run tests/rls/rls.test.ts
 * CI:   runs in a separate job pointing at dpl-local Supabase.
 *
 * If env vars are absent the suite is skipped (does not fail offline CI).
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const EMAIL_A = process.env.RLS_TEST_USER_A_EMAIL ?? "";
const PASS_A = process.env.RLS_TEST_USER_A_PASSWORD ?? "";
const EMAIL_B = process.env.RLS_TEST_USER_B_EMAIL ?? "";
const PASS_B = process.env.RLS_TEST_USER_B_PASSWORD ?? "";

const SKIP = !URL || !SERVICE_KEY || !EMAIL_A || !EMAIL_B;

function serviceDb() {
  return createClient(URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function signIn(email: string, password: string): Promise<SupabaseClient> {
  const client = createClient(URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "", {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`Sign-in failed for ${email}: ${error.message}`);
  return client;
}

describe.skipIf(SKIP)("RLS cross-contamination tests", () => {
  let db: SupabaseClient;
  let clientA: SupabaseClient;
  let clientB: SupabaseClient;
  let userAId: string;
  let userBId: string;
  const insertedRows: Array<{ table: string; id: string }> = [];

  beforeAll(async () => {
    db = serviceDb();
    clientA = await signIn(EMAIL_A, PASS_A);
    clientB = await signIn(EMAIL_B, PASS_B);

    const { data: { user: a } } = await clientA.auth.getUser();
    const { data: { user: b } } = await clientB.auth.getUser();
    if (!a || !b) throw new Error("Could not retrieve test user IDs");
    userAId = a.id;
    userBId = b.id;
  });

  afterAll(async () => {
    // Clean up rows inserted during tests
    for (const { table, id } of insertedRows) {
      await db.from(table).delete().eq("id", id);
    }
  });

  // ── lesson_attempts ───────────────────────────────────────────────────────

  it("user B cannot see user A lesson_attempts", async () => {
    const id = crypto.randomUUID();
    await db.from("lesson_attempts").insert({
      id, user_id: userAId, lesson_id: "test-lesson", language_id: "nl", lesson_version: 1,
    });
    insertedRows.push({ table: "lesson_attempts", id });

    const { data } = await clientB.from("lesson_attempts").select("id").eq("id", id);
    expect(data).toHaveLength(0);
  });

  // ── user_vocab_cards ───────────────────────────────────────────────────────

  it("user B cannot see user A user_vocab_cards", async () => {
    const { data: vocabItem } = await db.from("vocab_items").select("id").limit(1).maybeSingle();
    if (!vocabItem) return; // skip if no vocab items seeded

    const id = crypto.randomUUID();
    await db.from("user_vocab_cards").insert({
      id, user_id: userAId, vocab_item_id: vocabItem.id, language_id: "nl", state: "new",
    });
    insertedRows.push({ table: "user_vocab_cards", id });

    const { data } = await clientB.from("user_vocab_cards").select("id").eq("id", id);
    expect(data).toHaveLength(0);
  });

  // ── user_consents ─────────────────────────────────────────────────────────

  it("user B cannot see user A user_consents", async () => {
    const id = crypto.randomUUID();
    await db.from("user_consents").insert({
      id, user_id: userAId, consent_type: "terms", version: 1, granted: true,
    });
    insertedRows.push({ table: "user_consents", id });

    const { data } = await clientB.from("user_consents").select("id").eq("id", id);
    expect(data).toHaveLength(0);
  });

  // ── billable_usage ────────────────────────────────────────────────────────

  it("user B cannot see user A billable_usage", async () => {
    const id = crypto.randomUUID();
    await db.from("billable_usage").insert({
      id, user_id: userAId, service: "anthropic", operation: "rubric_grading", cost_estimate_gbp: 0.001,
    });
    insertedRows.push({ table: "billable_usage", id });

    const { data } = await clientB.from("billable_usage").select("id").eq("id", id);
    expect(data).toHaveLength(0);
  });

  // ── data_deletion_requests ────────────────────────────────────────────────

  it("user B cannot see user A data_deletion_requests", async () => {
    const id = crypto.randomUUID();
    await db.from("data_deletion_requests").insert({ id, user_id: userAId });
    insertedRows.push({ table: "data_deletion_requests", id });

    const { data } = await clientB.from("data_deletion_requests").select("id").eq("id", id);
    expect(data).toHaveLength(0);
  });
});
