/**
 * Structural architecture checks — grep-based anti-pattern detection.
 *
 * Each check scans source files for a pattern that would violate a documented
 * ADR. Add a check here whenever a new structural invariant is decided in docs/adr/.
 *
 * Exit 1 if any violation is found; exit 0 if clean.
 */

import { execSync } from "child_process";
import path from "path";

const ROOT = path.resolve(import.meta.dirname, "..");

interface Check {
  id: string;
  description: string;
  /** rg pattern to search for */
  pattern: string;
  /** Glob of files to search (relative to ROOT) */
  glob: string;
  /** Files whose match should be ignored (e.g. the canonical definition itself) */
  allowList?: string[];
}

const CHECKS: Check[] = [
  {
    id: "no_service_client_outside_allowed",
    description: "serviceClient() may only be imported in lib/supabase.ts (definition), lib/store.ts, lib/auth/*, lib/languages.ts, and scripts/ — not in app/ routes or components (A12.3)",
    pattern: "serviceClient",
    glob: "{lib,app,components}/**/*.{ts,tsx}",
    allowList: ["lib/supabase.ts", "lib/store.ts", "lib/auth/profile.ts", "lib/auth/deletion.ts", "lib/auth/context.ts", "lib/languages.ts", "lib/config/brand.server.ts", "lib/config/features.server.ts", "lib/email/send.ts", "lib/partners.ts", "lib/admin/stats.ts"],
  },
  {
    id: "no_hardcoded_nl_nl_locale",
    description: "nl-NL locale must be read from lib/languages.ts, not hardcoded (ADR-010)",
    pattern: "nl-NL",
    glob: "{lib,app,components}/**/*.{ts,tsx}",
    allowList: ["lib/languages.ts"],
  },
  {
    id: "no_grade_colors_redefinition",
    description: "GRADE_COLORS must only be defined in lib/types.ts (ADR-002)",
    pattern: "GRADE_COLORS\\s*[:=]",
    glob: "{lib,components,app}/**/*.{ts,tsx}",
    allowList: ["lib/types.ts"],
  },
  {
    id: "no_requiredwords_in_conversation_config",
    description: "ConversationConfig.requiredWords has been removed — use Exercise.requiredTerms instead (ADR-001)",
    pattern: "requiredWords",
    glob: "{lib,components,app,scripts}/**/*.{ts,tsx}",
    allowList: [],
  },
  {
    id: "no_inline_chip_rendering",
    description: "Chip rendering must use <TermChips> — inline chip-style spans outside components/term-chips.tsx (ADR-001)",
    pattern: "borderRadius.*12.*border.*var\\(--border\\)|fontSize.*0\\.85rem.*padding.*11px",
    glob: "components/**/*.{ts,tsx}",
    allowList: ["components/term-chips.tsx"],
  },
  {
    id: "no_direct_anthropic_import",
    description: "lib/anthropic.ts may only be imported from lib/providers/adapters/ — use lib/providers/grading.ts at call sites (ADR-011)",
    pattern: "from \"@/lib/anthropic\"",
    glob: "{lib,app,components}/**/*.{ts,tsx}",
    allowList: ["lib/providers/adapters/anthropic.ts"],
  },
  {
    id: "no_direct_azure_import",
    description: "lib/azure/* may only be imported from lib/providers/adapters/ — use lib/providers/tts.ts or lib/providers/pronunciation.ts (ADR-011)",
    pattern: "from \"@/lib/azure/",
    glob: "{lib,app,components}/**/*.{ts,tsx}",
    allowList: ["lib/providers/adapters/azure-speech.ts"],
  },
  {
    id: "no_direct_openai_import",
    description: "lib/openai/conversation.ts may only be imported from lib/providers/adapters/ — use lib/providers/conversation.ts (ADR-011)",
    pattern: "from \"@/lib/openai/conversation\"",
    glob: "{lib,app,components}/**/*.{ts,tsx}",
    allowList: ["lib/providers/adapters/openai.ts"],
  },
  {
    id: "no_hardcoded_brand_string",
    description: "\"Dutch Practice Lab\" must only appear in lib/config/brand.ts — use DEFAULT_BRAND.productName or getBrand() everywhere else (A14)",
    pattern: "Dutch Practice Lab",
    glob: "{lib,app,components,scripts}/**/*.{ts,tsx}",
    allowList: ["lib/config/brand.ts"],
  },
  {
    id: "no_matchtarget_outside_types",
    description: "matchesTerm / termToRegex must only be defined in lib/types.ts (ADR-002)",
    pattern: "^function (matchesTerm|termToRegex)\\b",
    glob: "{lib,components,app}/**/*.{ts,tsx}",
    allowList: ["lib/types.ts"],
  },
];

let failures = 0;

for (const check of CHECKS) {
  const allowSet = new Set((check.allowList ?? []).map((f) => path.join(ROOT, f)));

  let rawOutput: string;
  try {
    rawOutput = execSync(
      `rg --with-filename --line-number --glob "${check.glob}" -- "${check.pattern}"`,
      { cwd: ROOT, encoding: "utf-8", stdio: ["pipe", "pipe", "pipe"] }
    );
  } catch (err: unknown) {
    // rg exits 1 when no matches found — that is the success case
    const exitCode = (err as { status?: number }).status;
    if (exitCode === 1) continue;
    // exit 2 = rg error
    console.error(`arch-check: rg error running check ${check.id}:`, (err as Error).message);
    failures++;
    continue;
  }

  // rg found matches — filter out allowList entries
  const lines = rawOutput.trim().split("\n").filter(Boolean);
  const violations = lines.filter((line) => {
    const filePart = line.split(":")[0];
    const absPath = path.resolve(ROOT, filePart);
    return !allowSet.has(absPath);
  });

  if (violations.length > 0) {
    console.error(`\narch-check FAIL [${check.id}]: ${check.description}`);
    violations.forEach((v) => console.error(`  ${v}`));
    failures++;
  }
}

if (failures === 0) {
  console.log("arch-check: all structural checks passed");
  process.exit(0);
} else {
  console.error(`\narch-check: ${failures} check(s) failed`);
  process.exit(1);
}
