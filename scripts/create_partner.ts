#!/usr/bin/env tsx
/**
 * Create a new partner organisation and its config.
 *
 * Usage:
 *   tsx scripts/create_partner.ts \
 *     --name "Acme Language School" \
 *     --slug acme \
 *     --type language_school \
 *     --display-name "Acme" \
 *     [--logo-url https://...] \
 *     [--primary-color "#6366f1"] \
 *     [--contact-email partner@acme.com] \
 *     [--dry-run]
 */

import { serviceClient } from "@/lib/supabase";

const args = process.argv.slice(2);

function arg(flag: string): string | null {
  const i = args.indexOf(flag);
  return i !== -1 && args[i + 1] ? args[i + 1] : null;
}

const name        = arg("--name");
const slug        = arg("--slug");
const type        = arg("--type") ?? "language_school";
const displayName = arg("--display-name") ?? name;
const logoUrl     = arg("--logo-url");
const primaryColor = arg("--primary-color");
const contactEmail = arg("--contact-email");
const dryRun      = args.includes("--dry-run");

const VALID_TYPES = ["creator","language_school","employer","university","publisher","expat_platform","internal"];

if (!name || !slug) {
  console.error("Usage: tsx scripts/create_partner.ts --name <name> --slug <slug> [options]");
  console.error("Options: --type, --display-name, --logo-url, --primary-color, --contact-email, --dry-run");
  process.exit(1);
}

if (!VALID_TYPES.includes(type)) {
  console.error(`Invalid type "${type}". Must be one of: ${VALID_TYPES.join(", ")}`);
  process.exit(1);
}

if (dryRun) {
  console.log("DRY RUN — no changes written.");
  console.log("Would create organisation:", { name, slug, type, primaryContactEmail: contactEmail });
  console.log("Would create organisation_config:", { displayName, logoUrl, primaryColor });
  process.exit(0);
}

const db = serviceClient();

// Check for slug conflict.
const { data: existing } = await db.from("organisations").select("id").eq("slug", slug).maybeSingle();
if (existing) {
  console.error(`Organisation with slug "${slug}" already exists (id: ${existing.id}).`);
  process.exit(1);
}

const { data: org, error: orgErr } = await db
  .from("organisations")
  .insert({ name, slug, type, primary_contact_email: contactEmail ?? null, status: "active" })
  .select("id")
  .single();

if (orgErr || !org) {
  console.error("Failed to create organisation:", orgErr?.message);
  process.exit(1);
}

const { error: cfgErr } = await db.from("organisation_configs").insert({
  organisation_id: org.id,
  display_name: displayName!,
  logo_url: logoUrl ?? null,
  primary_color: primaryColor ?? null,
});

if (cfgErr) {
  console.error("Failed to create organisation_config:", cfgErr.message);
  process.exit(1);
}

console.log(`✓ Created organisation "${name}" (slug: ${slug}, id: ${org.id})`);
console.log(`  Dashboard: Supabase → Table Editor → organisations`);
