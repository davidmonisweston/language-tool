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
// Heuristic, by design. It catches two common cases:
//   • JSX text nodes: `>Text</` (text that begins with a letter, immediately
//     followed by a closing tag — avoids matching comparisons/generics/arrows).
//   • User-facing attribute string literals: placeholder/aria-label/alt/title.
// It intentionally errs toward false-negatives — it won't catch text that
// precedes a nested element, string literals inside {…} expressions, or
// thrown/toast messages. Catching those reliably needs an AST (ts-morph /
// eslint-plugin-i18next); see docs/i18n. This is a backstop, not a proof.

const ROOT = process.cwd();
const I18N_IMPORT = /from\s+["']@\/lib\/i18n\/t["']/;
const HARDCODED_JSX_TEXT = />([A-Za-z][^<>{}]*?)<\//g;
const HARDCODED_ATTR = /\b(?:placeholder|aria-label|alt|title)\s*=\s*"([^"]*[A-Za-z]{2,}[^"]*)"/g;
const HAS_WORD = /[A-Za-z]{2,}/;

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

  it.each(files)("%s has no hardcoded user-facing JSX text or attributes", (rel) => {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    const textHits = [...content.matchAll(HARDCODED_JSX_TEXT)].map((m) => m[1].trim());
    const attrHits = [...content.matchAll(HARDCODED_ATTR)].map((m) => m[1].trim());
    const hits = [...textHits, ...attrHits].filter((text) => HAS_WORD.test(text));
    expect(
      hits,
      `${rel} imports t() but has hardcoded user-facing strings — route these through t(): ${JSON.stringify(hits)}`
    ).toEqual([]);
  });
});
