#!/usr/bin/env tsx
/**
 * Delete test-account users left behind by interrupted integration/E2E test runs.
 * Matches email patterns created by: store.test.ts, isolation.test.ts, auth.setup.ts.
 *
 * Deleting an auth.users row cascades to profiles and all user-data tables.
 *
 * Usage:
 *   tsx --env-file=.env.local scripts/cleanup_test_users.ts [--dry-run]
 */

import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const dryRun = process.argv.includes("--dry-run");

if (!url || !serviceKey) {
  console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.");
  process.exit(1);
}

const TEST_PATTERNS = [
  /^store-test-\d+@example\.com$/,
  /^rls-test-[ab]-\d+@example\.com$/,
  /^rls-isolation-[ab]-\d+@example\.com$/,
  /.*@playwright\.local$/,
];

function isTestEmail(email: string): boolean {
  return TEST_PATTERNS.some((re) => re.test(email));
}

async function main() {
  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: { users }, error } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (error) { console.error("listUsers failed:", error.message); process.exit(1); }

  const targets = users.filter((u) => u.email && isTestEmail(u.email));

  if (targets.length === 0) {
    console.log("No test accounts found — nothing to clean up.");
    return;
  }

  console.log(`Found ${targets.length} test account(s):${dryRun ? " (DRY RUN)" : ""}`);
  targets.forEach((u) => console.log(`  ${u.email}  (${u.id})`));

  if (dryRun) return;

  let deleted = 0;
  for (const user of targets) {
    const { error: delErr } = await admin.auth.admin.deleteUser(user.id);
    if (delErr) {
      console.error(`  FAILED to delete ${user.email}: ${delErr.message}`);
    } else {
      console.log(`  ✓ deleted ${user.email}`);
      deleted++;
    }
  }

  console.log(`\nDone. Deleted ${deleted} / ${targets.length}.`);
}

main().catch((err) => { console.error(err); process.exit(1); });
