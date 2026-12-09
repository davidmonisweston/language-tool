/**
 * Structural architecture checks — pure Node, no external tools.
 *
 * Each check scans matching source files for a pattern that would violate a
 * documented ADR. Add a check here whenever a new structural invariant is
 * decided in docs/adr/.
 *
 * Exit 1 if any violation is found; exit 0 if clean.
 *
 * Implementation note: this used to shell out to ripgrep. Switching to
 * Node-native fs.globSync + RegExp keeps the script working on Windows
 * dev machines that don't have rg installed — otherwise the previous
 * version silently passed by treating "command not found" as "no matches."
 */

import { readFileSync, globSync } from "fs";
import path from "path";

const ROOT = path.resolve(import.meta.dirname, "..");

interface Check {
  id: string;
  description: string;
  /** RegExp source pattern (multiline). */
  pattern: string;
  /** Optional regex flags; defaults to "m". */
  flags?: string;
  /** Globs of files to search (relative to ROOT). Multiple globs accepted. */
  globs: string[];
  /** Files whose match should be ignored (e.g. the canonical definition itself). */
  allowList?: string[];
}

// ── AI-call surface ───────────────────────────────────────────────────────────
// Every call to a paid AI model MUST be recorded in billable_usage. We make that
// a structural property (not a per-author habit) by confining raw AI provider
// endpoints to a tiny, audited set of files:
//   • the adapter layer (pure transport) — its provider-layer consumers in
//     lib/providers/*.ts always writeBillableUsage(), which the cap check then
//     forces to also enforceCaps();
//   • a few sites where the call and the billing write co-locate (realtime
//     session + transcribe routes, and the admin sense-check scripts).
// A raw AI call ANYWHERE else fails arch-check — the author must route it through
// an adapter or consciously add it here, which surfaces the "did you log it?"
// question in review. Endpoints: Anthropic, OpenAI (incl. realtime), Azure Speech.
const AI_ENDPOINT_PATTERN = "api\\.anthropic\\.com|api\\.openai\\.com|speech\\.microsoft\\.com";
const AI_ADAPTER_SITES = [
  "lib/providers/adapters/anthropic.ts",
  "lib/providers/adapters/azure-speech.ts",
  "lib/providers/adapters/openai.ts",
];
// Non-adapter call sites: here the AI call and the billable_usage write live in
// the same file, so they additionally must log (enforced below).
const AI_DIRECT_CALL_SITES = [
  "app/api/conversation/session/route.ts",
  "app/api/transcribe/route.ts",
  "scripts/sense-check-exercises.ts",
  "scripts/sense-check-scenarios.ts",
];

const CHECKS: Check[] = [
  {
    id: "ai_calls_confined_to_logged_sites",
    description:
      "AI provider endpoints (Anthropic/OpenAI/Azure Speech) may only be called from the adapter layer (lib/providers/adapters/**, whose provider consumers log + cap) or an explicitly-listed logged site (realtime-session + transcribe routes, sense-check scripts). A raw AI call anywhere else would bypass billable_usage logging — route it through an adapter or add it to AI_DIRECT_CALL_SITES with a billing write.",
    pattern: AI_ENDPOINT_PATTERN,
    globs: ["lib/**/*.ts", "app/**/*.ts", "app/**/*.tsx", "scripts/**/*.ts", "components/**/*.tsx"],
    allowList: [...AI_ADAPTER_SITES, ...AI_DIRECT_CALL_SITES],
  },
  {
    id: "no_service_client_outside_allowed",
    description:
      "serviceClient() may only be imported in lib/supabase.ts (definition), lib/store.ts, lib/auth/*, lib/languages.ts, lib/email/send.ts, lib/partners.ts, lib/admin/stats.ts, lib/config/*.server.ts — not in app/ routes or components (A12.3)",
    pattern: "serviceClient",
    globs: ["lib/**/*.ts", "app/**/*.ts", "app/**/*.tsx", "components/**/*.tsx"],
    allowList: [
      "lib/supabase.ts",
      "lib/store.ts",
      "lib/auth/profile.ts",
      "lib/auth/deletion.ts",
      "lib/auth/context.ts",
      "lib/auth/consent.ts",
      "lib/languages.ts",
      "lib/config/brand.server.ts",
      "lib/config/features.server.ts",
      "lib/email/send.ts",
      "lib/partners.ts",
      "lib/admin/stats.ts",
      // Cron routes run server-side under a shared secret, not a user session,
      // so they legitimately need the service-role client.
      "app/api/cron/purge-audio/route.ts",
      // Unit tests mock serviceClient to exercise their target functions.
      "lib/admin/stats.test.ts",
      "lib/auth/deletion.test.ts",
      "lib/auth/consent.test.ts",
      "lib/store-reconcile.test.ts",
      "app/api/cron/purge-audio/route.test.ts",
    ],
  },
  {
    id: "no_mutations_in_page_render",
    description:
      "Render components (app/**/{page,layout,template}.tsx) must not call lesson mutation/orchestration functions (startLesson, advanceLesson, saveLessonSession, recordStepAttempt, upsertUserPreferences, submitLessonAttempt). A render (GET) must be an idempotent read — starting/advancing a lesson is a command that belongs in a route handler (app/api/**) or a server action, triggered by user action. Regression source: /lessons/current ran startLesson() on every render, recreating sessions at step 0 and racing read-after-write. Use the POST /api/lessons/start → /lessons/<sessionId> pattern (StartLessonButton). Heuristic: this is a name-only line scan — it can be evaded by aliasing an import and does not inspect server components imported by a render. It is a backstop, not a proof.",
    pattern: "\\b(startLesson|advanceLesson|saveLessonSession|recordStepAttempt|upsertUserPreferences|submitLessonAttempt)\\b",
    globs: ["app/**/page.tsx", "app/**/layout.tsx", "app/**/template.tsx"],
    allowList: [],
  },
  {
    id: "no_hardcoded_nl_nl_locale",
    description:
      "nl-NL locale must be read from lib/languages.ts (server) or lib/voice-defaults.ts (client) — not hardcoded inline (ADR-010). The settings locale-picker is allowed to surface raw BCP-47 tags as values.",
    pattern: "nl-NL",
    globs: ["lib/**/*.ts", "app/**/*.ts", "app/**/*.tsx", "components/**/*.tsx"],
    allowList: [
      "lib/languages.ts",
      "lib/voice-defaults.ts",
      "app/(app)/settings/settings-form.tsx", // locale-picker UI value
    ],
  },
  {
    id: "no_grade_colors_redefinition",
    description: "GRADE_COLORS must only be defined in lib/types.ts (ADR-002)",
    pattern: "GRADE_COLORS\\s*[:=]",
    globs: ["lib/**/*.ts", "components/**/*.tsx", "app/**/*.tsx"],
    allowList: ["lib/types.ts"],
  },
  {
    id: "no_requiredwords_in_conversation_config",
    description:
      "ConversationConfig.requiredWords field has been removed — use Exercise.requiredTerms instead (ADR-001). The check now targets only the type definition: passing requiredWords as a runtime parameter is fine.",
    pattern: "requiredWords\\??:\\s*string\\[\\]",
    globs: ["lib/types.ts"],
    allowList: [],
  },
  {
    id: "no_direct_anthropic_import",
    description:
      "lib/anthropic.ts has been deleted — use lib/providers/grading.ts at call sites (ADR-011)",
    pattern: 'from "@/lib/anthropic"',
    globs: ["lib/**/*.ts", "app/**/*.ts", "app/**/*.tsx", "components/**/*.tsx"],
    allowList: [],
  },
  {
    id: "no_direct_azure_import",
    description:
      "lib/azure/* has been deleted — use lib/providers/tts.ts or lib/providers/pronunciation.ts (ADR-011)",
    pattern: 'from "@/lib/azure/',
    globs: ["lib/**/*.ts", "app/**/*.ts", "app/**/*.tsx", "components/**/*.tsx"],
    allowList: [],
  },
  {
    id: "no_direct_openai_import",
    description:
      "lib/openai/conversation.ts has been deleted — use lib/providers/conversation.ts (ADR-011)",
    pattern: 'from "@/lib/openai/conversation"',
    globs: ["lib/**/*.ts", "app/**/*.ts", "app/**/*.tsx", "components/**/*.tsx"],
    allowList: [],
  },
  {
    id: "no_hardcoded_brand_string",
    description:
      '"Dutch Practice Lab" must only appear in lib/config/brand.ts — use DEFAULT_BRAND.productName or getBrand() everywhere else (A14)',
    pattern: "Dutch Practice Lab",
    globs: ["lib/**/*.ts", "app/**/*.tsx", "components/**/*.tsx", "scripts/**/*.ts"],
    allowList: ["lib/config/brand.ts", "lib/partners.ts"],
  },
  {
    id: "no_matchtarget_outside_types",
    description: "matchesTerm / termToRegex must only be defined in lib/types.ts (ADR-002)",
    pattern: "^function (matchesTerm|termToRegex)\\b",
    globs: ["lib/**/*.ts", "components/**/*.tsx", "app/**/*.ts", "app/**/*.tsx"],
    allowList: ["lib/types.ts"],
  },
  {
    id: "no_hardcoded_model_string",
    description:
      "Literal AI model names (claude-*, gpt-*, whisper-*, gpt-realtime-*) may only appear in lib/providers/models.ts (the registry) or lib/providers/pricing.ts (the price table). Every other call site must import MODELS from @/lib/providers/models.",
    pattern:
      "\\b(claude-(?:haiku|sonnet|opus)-[0-9a-z-]+|gpt-(?:4o|realtime)[a-z0-9-]*|whisper-[0-9])\\b",
    globs: ["lib/**/*.ts", "app/**/*.ts", "app/**/*.tsx", "components/**/*.tsx", "scripts/**/*.ts"],
    allowList: ["lib/providers/models.ts", "lib/providers/pricing.ts"],
  },
  {
    id: "no_hardcoded_language_id_default",
    description:
      'Literal "nl" used as a fallback/default language ID is banned outside lib/types.ts (the union + DEFAULT_LANGUAGE_ID constant) and lib/languages.ts (re-export). Use DEFAULT_LANGUAGE_ID everywhere else. Prompt files declare targetLanguage and live in prompts/.',
    pattern: '(\\?\\?\\s*"nl"|=\\s*"nl"\\b|language_id:\\s*"nl"|languageId:\\s*"nl")',
    globs: ["lib/**/*.ts", "app/**/*.ts", "app/**/*.tsx", "components/**/*.tsx", "scripts/**/*.ts"],
    allowList: ["lib/languages.ts", "lib/types.ts"],
  },
  {
    id: "no_raw_content_text_render",
    description:
      "Authored content and LLM-feedback fields (prompt / hint / explanation / correctionNote) carry inline markup (**bold**, *italic*, ~~error~~, ++correction++). Rendering one raw as a JSX child shows the learner literal asterisks — the lesson-prompt regression of June 2026, and the earlier LLM-feedback one. Route every such render through renderInline/renderMarkdown (components/rich-text.tsx) or stripInlineMarkup (lib/markdown.ts). The lookbehind exempts attribute values like `text={x.prompt}` (e.g. passing to <RichText/>); only a bare JSX-child interpolation `{x.prompt}` is flagged.",
    pattern: "(?<![=\\w])\\{[^{}]*\\.(prompt|hint|explanation|correctionNote)\\}",
    globs: ["components/**/*.tsx", "app/**/*.tsx"],
    allowList: [],
  },
  {
    id: "no_hardcoded_dutch_in_server_code",
    description:
      'Server-side AI prompts referencing "Dutch" as a literal must live in prompts/ (where targetLanguage routes them by language). Inline prompt strings hardcoded for one language in adapters/routes block multi-language support.',
    pattern:
      "(You are a friendly Dutch|Speak ONLY in Dutch|You grade short Dutch learner answers|grading a Dutch language learner)",
    globs: ["lib/providers/**/*.ts", "app/api/**/*.ts"],
    allowList: [],
  },
];

let failures = 0;

// The arch-check script itself describes each forbidden pattern, so it
// will self-trigger every check it defines. Globally skip it.
const GLOBAL_SKIP = new Set<string>([
  path.resolve(ROOT, "scripts/check-architecture.ts"),
]);

function gatherFiles(globs: string[]): string[] {
  const seen = new Set<string>();
  for (const g of globs) {
    // globSync returns paths relative to cwd unless cwd is set — anchor to ROOT.
    const matches = globSync(g, { cwd: ROOT });
    for (const m of matches) {
      const abs = path.resolve(ROOT, m);
      if (GLOBAL_SKIP.has(abs)) continue;
      seen.add(abs);
    }
  }
  return [...seen];
}

for (const check of CHECKS) {
  const allowSet = new Set((check.allowList ?? []).map((f) => path.resolve(ROOT, f)));
  const files = gatherFiles(check.globs);
  const regex = new RegExp(check.pattern, check.flags ?? "m");
  const violations: string[] = [];

  for (const file of files) {
    if (allowSet.has(file)) continue;
    let contents: string;
    try {
      contents = readFileSync(file, "utf-8");
    } catch {
      continue; // file vanished mid-scan
    }
    const lines = contents.split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (regex.test(line)) {
        const rel = path.relative(ROOT, file).replace(/\\/g, "/");
        violations.push(`${rel}:${idx + 1}: ${line.trim()}`);
      }
    });
  }

  if (violations.length > 0) {
    console.error(`\narch-check FAIL [${check.id}]: ${check.description}`);
    for (const v of violations) console.error(`  ${v}`);
    failures++;
  }
}

// ───────────────────────────────────────────────────────────────────────────
// Required-content checks: files must CONTAIN a pattern (the declarative CHECKS
// above only flag presence of a banned pattern; these enforce its absence).
// ───────────────────────────────────────────────────────────────────────────

// Every protected API route must use the withApiAuth wrapper (single auth
// boundary). Routes under a different trust boundary are exempt: cron runs
// under a shared secret, e2e/auth is a test-only secret-gated helper.
const AUTH_EXEMPT = new Set(
  ["app/api/cron/purge-audio/route.ts", "app/api/e2e/auth/route.ts"].map((f) => path.resolve(ROOT, f))
);
{
  // Require the actual wrapping of an exported HTTP handler, not just a mention
  // of the token — an import-only or commented `withApiAuth` must NOT pass.
  const WRAPPED = /export\s+const\s+(?:GET|POST|PUT|PATCH|DELETE)\s*=\s*withApiAuth\b/;
  const missing: string[] = [];
  for (const file of gatherFiles(["app/api/**/route.ts"])) {
    if (AUTH_EXEMPT.has(file)) continue;
    if (!WRAPPED.test(readFileSync(file, "utf-8"))) {
      missing.push(path.relative(ROOT, file).replace(/\\/g, "/"));
    }
  }
  if (missing.length > 0) {
    console.error(`\narch-check FAIL [api_routes_require_withApiAuth]: every app/api/**/route.ts must export its handler as \`export const GET|POST|... = withApiAuth(...)\` (the single auth boundary). Exempt: cron (shared secret), e2e/auth (test secret).`);
    for (const m of missing) console.error(`  ${m}: no HTTP handler wrapped with withApiAuth`);
    failures++;
  }
}

// Any FUNCTION that records billable usage must also call enforceCaps (the cap
// chokepoint) — function-scoped, because a per-file check let one capped
// function mask an uncapped sibling (the conversation-turn / feedback-explain
// bypass, June 2026). writeBillableUsage is defined in lib/store.ts (excluded
// by the glob); the registry/chokepoint live in lib/caps.ts + lib/limits.ts.
{
  const missing: string[] = [];
  const billingFiles = gatherFiles(["lib/providers/**/*.ts", "app/api/**/route.ts"]).filter(
    (f) => !f.endsWith(".test.ts")
  );
  for (const file of billingFiles) {
    const contents = readFileSync(file, "utf-8");
    if (!/\bwriteBillableUsage\b/.test(contents)) continue;
    const rel = path.relative(ROOT, file).replace(/\\/g, "/");
    // Split on function boundaries; route files use arrow handlers (one chunk).
    for (const chunk of contents.split(/\n(?=(?:export\s+)?(?:async\s+)?function\s)/)) {
      if (/\bwriteBillableUsage\b/.test(chunk) && !/\benforceCaps\b/.test(chunk)) {
        missing.push(rel);
        break;
      }
    }
  }
  if (missing.length > 0) {
    console.error(`\narch-check FAIL [billable_writes_require_cap]: every function that records billable usage must also call enforceCaps (the cap chokepoint), so a paid op cannot run uncapped — and one capped function must not mask an uncapped sibling.`);
    for (const m of missing) console.error(`  ${m}: a function records billable usage without enforceCaps`);
    failures++;
  }
}

// The converse of the boundary check above: every NON-adapter AI call site (where
// the call and the billing write co-locate) must actually write billable usage.
// Adapters are exempt — they are pure transport and their provider-layer consumer
// logs. Together with ai_calls_confined_to_logged_sites and billable_writes_require_cap
// this closes the loop: an AI call is logged, and a logged op is capped.
{
  const missing: string[] = [];
  for (const rel of AI_DIRECT_CALL_SITES) {
    const file = path.resolve(ROOT, rel);
    let contents: string;
    try {
      contents = readFileSync(file, "utf-8");
    } catch {
      // A listed site that no longer exists is itself a drift worth flagging.
      missing.push(`${rel} (listed AI call site is missing)`);
      continue;
    }
    if (!/\b(writeBillableUsage|recordSenseCheckUsage)\b/.test(contents)) {
      missing.push(`${rel}: makes an AI call but never records billable usage`);
    }
  }
  if (missing.length > 0) {
    console.error(`\narch-check FAIL [ai_call_sites_must_log]: every non-adapter AI call site must write billable_usage (via writeBillableUsage / recordSenseCheckUsage) in the same file, so no paid AI call goes unlogged.`);
    for (const m of missing) console.error(`  ${m}`);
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
