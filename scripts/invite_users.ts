#!/usr/bin/env tsx
/**
 * Bulk-enrol existing users into a cohort.
 * Accepts a newline-separated list of email addresses from stdin or --emails flag.
 *
 * Usage:
 *   echo "alice@example.com\nbob@example.com" | tsx scripts/invite_users.ts --cohort-slug acme-spring-2026
 *   tsx scripts/invite_users.ts --cohort-slug acme-spring-2026 --emails alice@example.com,bob@example.com
 *   [--dry-run]
 */

import { serviceClient } from "@/lib/supabase";
import { createInterface } from "readline";

const args = process.argv.slice(2);

function arg(flag: string): string | null {
  const i = args.indexOf(flag);
  return i !== -1 && args[i + 1] ? args[i + 1] : null;
}

const cohortSlug = arg("--cohort-slug");
const emailsArg  = arg("--emails");
const dryRun     = args.includes("--dry-run");

if (!cohortSlug) {
  console.error("Usage: tsx scripts/invite_users.ts --cohort-slug <slug> [--emails a@b.com,c@d.com] [--dry-run]");
  process.exit(1);
}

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
  .select("id, name, organisation_id")
  .eq("slug", cohortSlug)
  .maybeSingle();

if (!cohort) {
  console.error(`Cohort with slug "${cohortSlug}" not found.`);
  process.exit(1);
}

const stdinEmails = await readStdin();
const argEmails   = emailsArg ? emailsArg.split(",").map(e => e.trim()).filter(Boolean) : [];
const emails      = [...new Set([...stdinEmails, ...argEmails])];

if (emails.length === 0) {
  console.error("No email addresses provided. Use --emails or pipe to stdin.");
  process.exit(1);
}

console.log(`Target cohort: ${cohort.name} (${cohortSlug})`);
console.log(`Emails to process: ${emails.length}`);
if (dryRun) console.log("DRY RUN — no changes written.\n");

let enrolled = 0, notFound = 0, skipped = 0;

for (const email of emails) {
  const { data: profile } = await db.from("profiles").select("id").eq("email", email).maybeSingle();

  if (!profile) {
    console.log(`  NOT FOUND: ${email}`);
    notFound++;
    continue;
  }

  if (dryRun) {
    console.log(`  WOULD ENROL: ${email} → ${profile.id}`);
    enrolled++;
    continue;
  }

  const { error } = await db.from("cohort_enrolments").upsert(
    { cohort_id: cohort.id, user_id: profile.id, role: "learner", status: "active", source: "invite_link" },
    { onConflict: "cohort_id,user_id" }
  );

  if (error) {
    console.log(`  ERROR: ${email} — ${error.message}`);
    skipped++;
  } else {
    console.log(`  ✓ Enrolled: ${email}`);
    enrolled++;
  }
}

console.log(`\nDone. Enrolled: ${enrolled}, Not found: ${notFound}, Errors: ${skipped}`);
