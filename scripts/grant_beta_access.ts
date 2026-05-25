#!/usr/bin/env tsx
/**
 * Enrol one or more users into the internal Private Beta cohort.
 * Useful for manually granting early access to specific learners.
 *
 * Usage:
 *   tsx scripts/grant_beta_access.ts --emails alice@example.com,bob@example.com [--dry-run]
 *   echo "alice@example.com" | tsx scripts/grant_beta_access.ts [--dry-run]
 */

import { serviceClient } from "@/lib/supabase";
import { createInterface } from "readline";

const args = process.argv.slice(2);

function arg(flag: string): string | null {
  const i = args.indexOf(flag);
  return i !== -1 && args[i + 1] ? args[i + 1] : null;
}

const emailsArg = arg("--emails");
const dryRun    = args.includes("--dry-run");

async function readStdin(): Promise<string[]> {
  if (process.stdin.isTTY) return [];
  const lines: string[] = [];
  const rl = createInterface({ input: process.stdin });
  for await (const line of rl) {
    const trimmed = line.trim();
    if (trimmed) lines.push(trimmed);
  }
  return lines;
}

const db = serviceClient();

const { data: cohort } = await db
  .from("cohorts")
  .select("id, name")
  .eq("slug", "private-beta")
  .eq("status", "active")
  .maybeSingle();

if (!cohort) {
  console.error('Private Beta cohort (slug="private-beta") not found or not active.');
  console.error("Create it first with: tsx scripts/create_cohort.ts --org-slug <internal-org> --name \"Private Beta\" --slug private-beta --type private_beta");
  process.exit(1);
}

const stdinEmails = await readStdin();
const argEmails   = emailsArg ? emailsArg.split(",").map(e => e.trim()).filter(Boolean) : [];
const emails      = [...new Set([...stdinEmails, ...argEmails])];

if (emails.length === 0) {
  console.error("No email addresses provided. Use --emails or pipe to stdin.");
  process.exit(1);
}

console.log(`Target: ${cohort.name} (id: ${cohort.id})`);
if (dryRun) console.log("DRY RUN — no changes written.\n");

let granted = 0, notFound = 0, errors = 0;

for (const email of emails) {
  const { data: profile } = await db.from("profiles").select("id").eq("email", email).maybeSingle();

  if (!profile) {
    console.log(`  NOT FOUND: ${email}`);
    notFound++;
    continue;
  }

  if (dryRun) {
    console.log(`  WOULD GRANT: ${email}`);
    granted++;
    continue;
  }

  const { error } = await db.from("cohort_enrolments").upsert(
    { cohort_id: cohort.id, user_id: profile.id, role: "learner", status: "active", source: "manual" },
    { onConflict: "cohort_id,user_id" }
  );

  if (error) {
    console.log(`  ERROR: ${email} — ${error.message}`);
    errors++;
  } else {
    console.log(`  ✓ Granted: ${email}`);
    granted++;
  }
}

console.log(`\nDone. Granted: ${granted}, Not found: ${notFound}, Errors: ${errors}`);
