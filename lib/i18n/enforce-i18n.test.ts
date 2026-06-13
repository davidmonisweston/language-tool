import { describe, it, expect } from "vitest";
import { readFileSync, globSync } from "fs";
import path from "path";

// i18n adoption ratchet.
//
// Today most of the app hardcodes English; a blanket "no hardcoded strings"
// rule can't pass until everything is migrated. Instead we enforce per-file:
// the moment a component imports t() (i.e. opts into i18n), it must contain NO
// hardcoded user-facing JSX text. This:
//   • prevents a migrated file from backsliding, and
//   • auto-covers every new file that adopts t() — no manual allowlist.
// Same spirit as the Dutch/locale struct-check rules: pin the invariant so a
// future regression fails CI on every Vercel deploy.
//
// Heuristic, by design: it matches `>Text</` (a JSX text node that begins with
// a letter and is immediately followed by a closing tag), which avoids matching
// comparisons/generics/arrows. It intentionally errs toward false-negatives
// (it won't catch text that precedes a nested element, or hardcoded attribute
// strings) so it never blocks a legitimate change. It is a backstop, not a proof.

const ROOT = process.cwd();
const I18N_IMPORT = /from\s+["']@\/lib\/i18n\/t["']/;
const HARDCODED_JSX_TEXT = />([A-Za-z][^<>{}]*?)<\//g;

function adoptedFiles(): string[] {
  return [
    ...globSync("app/**/*.tsx", { cwd: ROOT }),
    ...globSync("components/**/*.tsx", { cwd: ROOT }),
  ].filter((rel) => I18N_IMPORT.test(readFileSync(path.join(ROOT, rel), "utf8")));
}

describe("i18n adoption ratchet", () => {
  const files = adoptedFiles();

  it("finds the files that have adopted t() (sanity)", () => {
    // If this is ever 0, the glob/import detection broke and the ratchet is a no-op.
    expect(files.length).toBeGreaterThan(0);
  });

  it.each(files)("%s has no hardcoded user-facing JSX text", (rel) => {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    const hits = [...content.matchAll(HARDCODED_JSX_TEXT)]
      .map((m) => m[1].trim())
      .filter((text) => /[A-Za-z]{2,}/.test(text));
    expect(
      hits,
      `${rel} imports t() but has hardcoded JSX text — route these through t(): ${JSON.stringify(hits)}`
    ).toEqual([]);
  });
});
