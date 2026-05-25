#!/usr/bin/env tsx
/**
 * Create a new cohort within an organisation and optionally a referral code.
 *
 * Usage:
 *   tsx scripts/create_cohort.ts \
 *     --org-slug acme \
 *     --name "Spring 2026 Class" \
 *     --slug acme-spring-2026 \
 *     --type class \
 *     [--ref-code ACME2026] \
 *     [--max-learners 30] \
 *     [--dry-run]
 */

import { serviceClient } from "@/lib/supabase";
import { DEFAULT_LANGUAGE_ID } from "@/lib/languages";

const args = process.argv.slice(2);

function arg(flag: string): string | null {
  const i = args.indexOf(flag);
  return i !== -1 && args[i + 1] ? args[i + 1] : null;
}

const orgSlug     = arg("--org-slug");
const name        = arg("--name");
const slug        = arg("--slug");
const type        = arg("--type") ?? "class";
const refCode     = arg("--ref-code");
const maxLearners = arg("--max-learners") ? parseInt(arg("--max-learners")!, 10) : null;
const dryRun      = args.includes("--dry-run");

const VALID_TYPES = ["private_beta","creator_pilot","class","community","employer_group","school_course"];

if (!orgSlug || !name || !slug) {
  console.error("Usage: tsx scripts/create_cohort.ts --org-slug <slug> --name <name> --slug <slug> [options]");
  console.error("Options: --type, --ref-code, --max-learners, --dry-run");
  process.exit(1);
}

if (!VALID_TYPES.includes(type)) {
  console.error(`Invalid type "${type}". Must be one of: ${VALID_TYPES.join(", ")}`);
  process.exit(1);
}

const db = serviceClient();

const { data: org } = await db.from("organisations").select("id, name").eq("slug", orgSlug).maybeSingle();
if (!org) {
  console.error(`Organisation with slug "${orgSlug}" not found.`);
  process.exit(1);
}

if (dryRun) {
  console.log("DRY RUN — no changes written.");
  console.log("Would create cohort:", { name, slug, type, organisationId: org.id, maxLearners });
  if (refCode) console.log("Would create referral_code:", refCode);
  process.exit(0);
}

const { data: cohort, error: cohortErr } = await db
  .from("cohorts")
  .insert({ organisation_id: org.id, name, slug, type, language_id: DEFAULT_LANGUAGE_ID, status: "active", max_learners: maxLearners })
  .select("id")
  .single();

if (cohortErr || !cohort) {
  console.error("Failed to create cohort:", cohortErr?.message);
  process.exit(1);
}

console.log(`✓ Created cohort "${name}" in ${org.name} (slug: ${slug}, id: ${cohort.id})`);
console.log(`  Landing page: /c/${slug}`);

if (refCode) {
  const { error: rcErr } = await db.from("referral_codes").insert({
    code: refCode,
    organisation_id: org.id,
    cohort_id: cohort.id,
  });
  if (rcErr) {
    console.error("Failed to create referral code:", rcErr.message);
  } else {
    console.log(`✓ Referral code created: ${refCode}`);
    console.log(`  Landing URL: /c/${slug}?ref=${refCode}`);
  }
}
