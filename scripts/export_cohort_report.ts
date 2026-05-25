#!/usr/bin/env tsx
/**
 * Export cohort report from v_cohort_report.
 *
 * Usage:
 *   tsx scripts/export_cohort_report.ts [--cohort-slug acme-spring-2026] [--format json|csv]
 *   Omit --cohort-slug to export all cohorts.
 */

import { serviceClient } from "@/lib/supabase";

const args = process.argv.slice(2);

function arg(flag: string): string | null {
  const i = args.indexOf(flag);
  return i !== -1 && args[i + 1] ? args[i + 1] : null;
}

const cohortSlug = arg("--cohort-slug");
const format     = (arg("--format") ?? "json") as "json" | "csv";

const db = serviceClient();

let query = db.from("v_cohort_report").select("*");
if (cohortSlug) query = query.eq("cohort_slug", cohortSlug);

const { data, error } = await query;

if (error) {
  console.error("Query failed:", error.message);
  process.exit(1);
}

if (!data || data.length === 0) {
  console.error("No cohorts found.");
  process.exit(0);
}

if (format === "csv") {
  const headers = Object.keys(data[0]);
  const escape = (v: unknown) => {
    const s = String(v ?? "");
    return s.includes(",") || s.includes('"') || s.includes("\n") ? `"${s.replace(/"/g, '""')}"` : s;
  };
  console.log(headers.join(","));
  for (const row of data) {
    console.log(headers.map(h => escape(row[h as keyof typeof row])).join(","));
  }
} else {
  console.log(JSON.stringify(data, null, 2));
}
