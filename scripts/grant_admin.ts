#!/usr/bin/env tsx
/**
 * Grant organisation owner/admin role to a user by email.
 * Targets the first organisation of type 'internal' by default.
 *
 * Usage:
 *   tsx scripts/grant_admin.ts --email davidaweston@gmail.com [--role owner] [--org-slug <slug>] [--dry-run]
 */

import { serviceClient } from "@/lib/supabase";

const args = process.argv.slice(2);

function arg(flag: string): string | null {
  const i = args.indexOf(flag);
  return i !== -1 && args[i + 1] ? args[i + 1] : null;
}

const email   = arg("--email");
const role    = (arg("--role") ?? "owner") as "owner" | "admin";
const orgSlug = arg("--org-slug");
const dryRun  = args.includes("--dry-run");

if (!email) {
  console.error("Usage: tsx scripts/grant_admin.ts --email <email> [--role owner|admin] [--org-slug <slug>] [--dry-run]");
  process.exit(1);
}

if (!["owner", "admin"].includes(role)) {
  console.error(`Invalid role '${role}'. Must be 'owner' or 'admin'.`);
  process.exit(1);
}

async function main() {
  const db = serviceClient();

  // Resolve organisation
  const orgQuery = db.from("organisations").select("id, name, slug");
  if (orgSlug) orgQuery.eq("slug", orgSlug);
  else         orgQuery.eq("type", "internal").eq("status", "active");

  const { data: orgs } = await orgQuery.limit(1);
  const org = orgs?.[0];

  if (!org) {
    console.error(orgSlug
      ? `Organisation with slug '${orgSlug}' not found.`
      : "No active internal organisation found. Use --org-slug to target a specific org."
    );
    process.exit(1);
  }

  // Resolve user
  const { data: profile } = await db
    .from("profiles")
    .select("id, email")
    .eq("email", email)
    .maybeSingle();

  if (!profile) {
    console.error(`No profile found for ${email}. Has the user signed up?`);
    process.exit(1);
  }

  console.log(`Organisation : ${org.name} (${org.slug})`);
  console.log(`User         : ${profile.email} (${profile.id})`);
  console.log(`Role         : ${role}`);
  if (dryRun) {
    console.log("\nDRY RUN — no changes written.");
    process.exit(0);
  }

  const { error } = await db.from("organisation_memberships").upsert(
    {
      organisation_id: org.id,
      user_id: profile.id,
      role,
      status: "active",
    },
    { onConflict: "organisation_id,user_id" }
  );

  if (error) {
    console.error(`\nFailed: ${error.message}`);
    process.exit(1);
  }

  console.log(`\n✓ ${profile.email} is now ${role} of ${org.name}`);
}

main().catch((err) => { console.error(err); process.exit(1); });
