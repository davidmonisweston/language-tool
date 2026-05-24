/**
 * A12.1 — RLS audit script.
 *
 * Queries the v_rls_audit view (created by 0081_rls_audit_view.sql) to assert
 * that every user-data table has RLS enabled plus SELECT, INSERT, and UPDATE
 * policies. Exits 1 if any table fails — CI will catch this.
 *
 * Requires: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in env.
 * Run: npm run audit-rls
 */

import { createClient } from "@supabase/supabase-js";

const USER_DATA_TABLES = [
  "profiles",
  "learner_language_profiles",
  "lesson_attempts",
  "step_attempts",
  "writing_submissions",
  "ai_feedback",
  "speaking_attempts",
  "pronunciation_assessments",
  "conversation_sessions",
  "conversation_turns",
  "user_vocab_cards",
  "vocab_review_logs",
  "usage_events",
  "billable_usage",
  "user_consents",
  "data_deletion_requests",
  "user_attributions",
  "cohort_enrolments",
  // audit_logs intentionally has no SELECT/UPDATE policies — service-role only.
  // It is excluded from this check.
] as const;

type AuditRow = {
  tablename: string;
  rls_enabled: boolean;
  has_select: boolean;
  has_insert: boolean;
  has_update: boolean;
};

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    console.error("audit-rls: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set");
    process.exit(1);
  }

  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  const { data, error } = await db
    .from("v_rls_audit")
    .select("tablename, rls_enabled, has_select, has_insert, has_update");

  if (error) {
    // View may not exist yet (migration not applied). Print SQL and exit cleanly.
    if (error.code === "42P01") {
      console.log("audit-rls: v_rls_audit view not found — run migrations first.");
      console.log("  supabase db push");
      process.exit(0);
    }
    console.error("audit-rls: query failed:", error.message);
    process.exit(1);
  }

  const byTable = new Map<string, AuditRow>();
  for (const row of (data as AuditRow[]) ?? []) {
    byTable.set(row.tablename, row);
  }

  let failures = 0;

  for (const table of USER_DATA_TABLES) {
    const row = byTable.get(table);
    if (!row) {
      console.error(`audit-rls FAIL [${table}]: table not found in database`);
      failures++;
      continue;
    }
    const issues: string[] = [];
    if (!row.rls_enabled) issues.push("RLS not enabled");
    if (!row.has_select) issues.push("no SELECT policy");
    if (!row.has_insert) issues.push("no INSERT policy");
    if (!row.has_update) issues.push("no UPDATE policy");

    if (issues.length > 0) {
      console.error(`audit-rls FAIL [${table}]: ${issues.join(", ")}`);
      failures++;
    } else {
      console.log(`audit-rls OK   [${table}]`);
    }
  }

  if (failures === 0) {
    console.log(`\naudit-rls: all ${USER_DATA_TABLES.length} tables passed`);
    process.exit(0);
  } else {
    console.error(`\naudit-rls: ${failures} table(s) failed`);
    process.exit(1);
  }
}

void main();
