/**
 * Publishes the current lib/data.ts content to the content_bundles registry.
 *
 * Usage:  npx tsx scripts/publish-content-bundle.ts [--dry-run]
 *
 * Each run upserts one content_bundles row and N content_items rows.
 * Idempotent: items with the same (external_id, version, checksum) produce
 * no new rows. Bumping contentVersion on an item produces exactly one new row.
 */

import { createHash, type BinaryLike } from "crypto";
import { execSync } from "child_process";
import { createClient } from "@supabase/supabase-js";
import { initialState } from "@/lib/data";
import { DEFAULT_LANGUAGE_ID } from "@/lib/languages";

const DRY_RUN = process.argv.includes("--dry-run");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
if (!url || !key) {
  console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

function sha256(data: BinaryLike): string {
  return createHash("sha256").update(data).digest("hex");
}

function gitShortSha(): string {
  try {
    return execSync("git rev-parse --short HEAD", { encoding: "utf-8" }).trim();
  } catch {
    return "unknown";
  }
}

type ContentRow = {
  content_type: string;
  external_id: string;
  version: number;
  checksum: string;
  payload: unknown;
};

function collectItems(): ContentRow[] {
  const rows: ContentRow[] = [];

  const { lessons, exercises, languageItems, grammarPatterns, courseSections } = initialState;

  for (const item of lessons) {
    const payload = JSON.parse(JSON.stringify(item));
    rows.push({
      content_type: "lesson",
      external_id: item.id,
      version: item.contentVersion ?? 1,
      checksum: sha256(JSON.stringify(payload)),
      payload,
    });
  }

  for (const item of exercises) {
    const payload = JSON.parse(JSON.stringify(item));
    rows.push({
      content_type: "exercise",
      external_id: item.id,
      version: item.contentVersion ?? 1,
      checksum: sha256(JSON.stringify(payload)),
      payload,
    });
  }

  for (const item of languageItems) {
    const payload = JSON.parse(JSON.stringify(item));
    rows.push({
      content_type: "vocab_item",
      external_id: item.id,
      version: item.contentVersion ?? 1,
      checksum: sha256(JSON.stringify(payload)),
      payload,
    });
  }

  for (const item of grammarPatterns) {
    const payload = JSON.parse(JSON.stringify(item));
    rows.push({
      content_type: "grammar_pattern",
      external_id: item.id,
      version: item.contentVersion ?? 1,
      checksum: sha256(JSON.stringify(payload)),
      payload,
    });
  }

  for (const item of courseSections) {
    const payload = JSON.parse(JSON.stringify(item));
    rows.push({
      content_type: "course_section",
      external_id: item.id,
      version: item.contentVersion ?? 1,
      checksum: sha256(JSON.stringify(payload)),
      payload,
    });
  }

  return rows;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

async function upsertVocabItems() {
  const { languageItems } = initialState;
  const rows = languageItems.map((item) => ({
    id: `nl-vocab-${slugify(item.lemma || item.text)}`,
    language_id: item.languageId ?? DEFAULT_LANGUAGE_ID,
    lemma: item.lemma,
    display_form: item.text,
    part_of_speech: item.pos || null,
    translation_en: item.translation || null,
    audio_url: item.audioUrl || null,
    tags: item.tags.length ? item.tags : null,
  }));

  const BATCH = 100;
  let upserted = 0;
  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH);
    const { error } = await db
      .from("vocab_items")
      .upsert(batch, { onConflict: "id" });
    if (error) {
      console.error("Failed to upsert vocab_items:", error.message);
      process.exit(1);
    }
    upserted += batch.length;
  }
  console.log(`✓ Upserted ${upserted} vocab_items`);
}

async function main() {
  const gitSha = gitShortSha();
  const bundleKey = `nl-core-${gitSha}`;
  const items = collectItems();

  console.log(`Bundle key: ${bundleKey}`);
  console.log(`Items to publish: ${items.length}`);

  if (DRY_RUN) {
    console.log("[dry-run] No changes written.");
    return;
  }

  // Seed vocab_items first (content_items may reference them)
  await upsertVocabItems();

  // Upsert the bundle row
  const { data: bundle, error: bundleErr } = await db
    .from("content_bundles")
    .upsert(
      { bundle_key: bundleKey, language_id: DEFAULT_LANGUAGE_ID, git_sha: gitSha, item_count: items.length },
      { onConflict: "bundle_key" }
    )
    .select("id")
    .single();

  if (bundleErr || !bundle) {
    console.error("Failed to upsert bundle:", bundleErr?.message);
    process.exit(1);
  }

  const bundleId = bundle.id as string;

  // Upsert content items in batches of 100
  const BATCH = 100;
  let inserted = 0;
  for (let i = 0; i < items.length; i += BATCH) {
    const batch = items.slice(i, i + BATCH).map((row) => ({ ...row, bundle_id: bundleId }));
    const { error } = await db
      .from("content_items")
      .upsert(batch, { onConflict: "bundle_id,content_type,external_id,version" });
    if (error) {
      console.error("Failed to upsert items:", error.message);
      process.exit(1);
    }
    inserted += batch.length;
  }

  console.log(`✓ Published ${inserted} content items to bundle ${bundleKey} (id: ${bundleId})`);
}

main();
