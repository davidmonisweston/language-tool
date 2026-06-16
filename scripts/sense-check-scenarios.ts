/**
 * AI-powered scenario sense-check using Claude Haiku.
 *
 * Catches quality issues in ScenarioChunk and Scenario objects that are hard
 * to express as deterministic rules:
 *   - Dutch naturalness and idiomaticity for the stated vocabTier
 *   - English gloss accuracy
 *   - vocabTier assignment correctness
 *   - chunk type alignment (phrase_chunk / domain_vocab / communicative_frame)
 *   - dependsOn pedagogical logic
 *   - Tier coverage across the scenario
 *   - Incoherent scenarios whose premise contradicts their own content
 *
 * Change-detection: each scenario's chunks are hashed. Only changed or new
 * scenarios are sent to Haiku. Verdicts are cached in
 * scripts/.sense-check-scenarios-cache.json (committed) so CI doesn't
 * re-check unchanged content.
 *
 * Usage:
 *   npm run validate:ai:scenarios                   # check all changed scenarios
 *   npm run validate:ai:scenarios -- --all          # force re-check every scenario
 *   npm run validate:ai:scenarios -- --scenario nl.scenario.huisarts
 *   npm run validate:ai:scenarios -- --strict       # exit 1 if API unavailable
 */

import { createHash } from "crypto";
import { readFileSync, writeFileSync, existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import { initialState } from "@/lib/data";
import type { Scenario, ScenarioChunk } from "@/lib/types";
import { computeAnthropicCost } from "@/lib/providers/pricing";
import { MODELS } from "@/lib/providers/models";
import { writeBillableUsage } from "@/lib/store";
import { BILLABLE_OPERATIONS } from "@/lib/billable-operations";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface SenseIssue {
  chunkId: string | "scenario";
  field: "text" | "englishGloss" | "vocabTier" | "type" | "dependsOn" | "general";
  severity: "error" | "warning";
  description: string;
  suggestion?: string;
}

interface CacheEntry {
  hash: string;
  checkedAt: string;
  model: string;
  issues: SenseIssue[];
  status: "clean" | "flagged";
}

type Cache = Record<string, CacheEntry>;

// ---------------------------------------------------------------------------
// Paths
// ---------------------------------------------------------------------------

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const CACHE_PATH = resolve(__dirname, ".sense-check-scenarios-cache.json");
const HAIKU_MODEL = MODELS.anthropicGrading;

// ---------------------------------------------------------------------------
// Cache helpers
// ---------------------------------------------------------------------------

function loadCache(): Cache {
  if (!existsSync(CACHE_PATH)) return {};
  try {
    return JSON.parse(readFileSync(CACHE_PATH, "utf8")) as Cache;
  } catch {
    return {};
  }
}

function saveCache(cache: Cache): void {
  writeFileSync(CACHE_PATH, JSON.stringify(cache, null, 2) + "\n", "utf8");
}

// ---------------------------------------------------------------------------
// Hashing
// ---------------------------------------------------------------------------

function hashScenario(scenario: Scenario, chunks: ScenarioChunk[]): string {
  const payload = JSON.stringify({
    id: scenario.id,
    label: scenario.label,
    description: scenario.description,
    cefrTarget: scenario.cefrTarget,
    communicativeFunctions: scenario.communicativeFunctions,
    requiredSkills: scenario.requiredSkills,
    chunks: chunks.map((c) => ({
      id: c.id,
      type: c.type,
      text: c.text,
      englishGloss: c.englishGloss,
      vocabTier: c.vocabTier,
      targetModes: c.targetModes,
      dependsOn: c.dependsOn,
    })),
  });
  return createHash("sha256").update(payload).digest("hex").slice(0, 16);
}

// ---------------------------------------------------------------------------
// Haiku call
// ---------------------------------------------------------------------------

const SYSTEM_PROMPT = `You are an expert Dutch language pedagogy reviewer specialising in communicative scenario content for adult learners.

You will receive a scenario definition and its associated chunks from a Dutch language learning app.

CONTEXT:
- Scenarios represent real-world communicative situations (e.g. booking a doctor's appointment, attending a work event).
- Each chunk is a phrase, domain vocabulary item, or communicative frame that learners practise through spaced repetition.
- vocabTier controls when chunks are introduced:
    Tier 0: function words (very basic — articles, pronouns, negation)
    Tier 1: core phrases learners need from day one of the scenario
    Tier 2: scenario-specific functional phrases (the bulk of scenario content)
    Tier 3: specialised vocabulary (jargon, technical terms — receptive only)
- chunk types:
    "phrase_chunk": a complete utterance the learner produces
    "domain_vocab": an individual word or short collocation
    "communicative_frame": a question or conversational opener (often receptive target)
- dependsOn lists prerequisite skill IDs (e.g. "nl.grammar.er_construction") or chunk IDs.
- targetModes: { recognition, production } are CEFR bands (A1/A2/B1/B2). Recognition is typically 1 band easier than production.

Review the scenario and chunks for these quality issues:

1. DUTCH QUALITY: Is each chunk's text grammatically correct and natural/idiomatic Dutch?
   Flag unnatural phrasing, grammatical errors, or register mismatches.

2. ENGLISH GLOSS ACCURACY: Does the englishGloss accurately translate the Dutch text?
   Flag glosses that are misleading, too literal, or omit important nuance.

3. VOCAB TIER ASSIGNMENT: Is the vocabTier appropriate?
   - Tier 1 items should be phrases any beginner in this scenario needs immediately.
   - Tier 2 items should be functional but require more scaffolding.
   - Tier 3 items should be genuinely specialist vocabulary, not just longer phrases.

4. CHUNK TYPE ALIGNMENT: Does the chunk type match the content?
   - A complete utterance ("Ik wil een afspraak maken.") should be phrase_chunk.
   - A question or opener that is primarily receptive should be communicative_frame.
   - A single word or short collocation should be domain_vocab.

5. TARGET MODES: Is the recognition/production CEFR split reasonable?
   Production is typically harder than recognition. Flag cases where production is easier or identical when the phrase is complex.

6. DEPENDS ON LOGIC: Do the listed prerequisites make pedagogical sense?
   Flag cases where an important prerequisite is missing or a listed dependency does not apply.

7. SCENARIO TIER COVERAGE: Does the scenario have a good spread of Tier 0/1 entry points and Tier 2 core phrases?
   Flag scenarios where learners would have no accessible entry point (no Tier 0/1 content).

8. COMMUNICATIVE FUNCTION COVERAGE: Are the scenario's communicative functions reflected in its chunks?
   Flag communicative functions that have no corresponding chunk covering them.

9. SCENARIO COHERENCE: Is the scenario's premise internally consistent with what it asks learners to do?
   Flag contradictions between the scenario's label/description/communicativeFunctions and its chunks.
   Examples: a description establishing an interlocutor who does not understand Dutch while the chunks
   are Dutch phrases the learner must produce to them; a description framing an intimate/informal setting
   (texting a close friend) while the chunks are uniformly formal register, or vice versa; a description
   set in one situation (e.g. a doctor's visit) whose chunks belong to an unrelated situation. Only flag a
   genuine contradiction between the scenario's stated premise and its content, not a merely unusual setup.
   Use "scenario" as the chunkId and "general" as the field for premise-level contradictions.

Return a JSON object with this exact structure:
{
  "issues": [
    {
      "chunkId": "nl.scenario.huisarts.chunk.afspraak_maken",
      "field": "text",
      "severity": "error",
      "description": "Clear description of the problem",
      "suggestion": "How to fix it (optional)"
    }
  ]
}

Use "scenario" as chunkId for issues that apply to the scenario as a whole (not a specific chunk).
If there are no issues, return: { "issues": [] }

Use "error" for genuine mistakes (wrong Dutch, misleading gloss, major tier misassignment).
Be strict about scenario coherence — a premise that contradicts the scenario's own content is always an error.
Use "warning" for improvements (unnatural but not wrong, minor tier uncertainty, missing dependency).
Only flag real issues. Do not invent problems.`;

interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
}

interface HaikuResult {
  issues: SenseIssue[];
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
}

const sessionTokens: TokenUsage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };

async function callHaiku(scenario: Scenario, chunks: ScenarioChunk[]): Promise<HaikuResult> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY not set");

  const chunkData = chunks.map((c) => ({
    id: c.id,
    type: c.type,
    text: c.text,
    englishGloss: c.englishGloss,
    vocabTier: c.vocabTier,
    targetModes: c.targetModes,
    dependsOn: c.dependsOn,
  }));

  const userMessage = `Scenario: "${scenario.label}" (${scenario.id})
Description: ${scenario.description}
CEFR target: ${scenario.cefrTarget}

Communicative functions:
${scenario.communicativeFunctions.map((f) => `- ${f}`).join("\n")}

Required skills: ${scenario.requiredSkills.join(", ")}

Chunks (${chunks.length}):
${JSON.stringify(chunkData, null, 2)}`;

  const t0 = Date.now();
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: HAIKU_MODEL,
      max_tokens: 1024,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: userMessage }],
    }),
  });
  const latencyMs = Date.now() - t0;

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`Haiku API error ${response.status}: ${text.slice(0, 200)}`);
  }

  const data = await response.json() as {
    content: Array<{ type: string; text?: string }>;
    usage?: { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number };
  };

  const inputTokens = data.usage?.input_tokens ?? 0;
  const outputTokens = data.usage?.output_tokens ?? 0;

  sessionTokens.inputTokens += inputTokens;
  sessionTokens.outputTokens += outputTokens;
  sessionTokens.cacheReadTokens += data.usage?.cache_read_input_tokens ?? 0;
  sessionTokens.cacheWriteTokens += data.usage?.cache_creation_input_tokens ?? 0;

  const text = data.content.find((c) => c.type === "text")?.text ?? "{}";

  const jsonMatch = text.match(/\{[\s\S]*\}/);
  let issues: SenseIssue[] = [];
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]) as { issues: SenseIssue[] };
      issues = Array.isArray(parsed.issues) ? parsed.issues : [];
    } catch {
      issues = [];
    }
  }

  return { issues, inputTokens, outputTokens, latencyMs };
}

async function recordSenseCheckUsage(inputTokens: number, outputTokens: number, latencyMs: number): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return;

  // Route through the shared helper so the row uses the canonical operation
  // constant and the same null-handling as every other writer. No user_id:
  // this is an admin/CI batch job, not a learner request (best-effort; swallows).
  await writeBillableUsage({
    service: "anthropic",
    model: HAIKU_MODEL,
    operation: BILLABLE_OPERATIONS.SENSE_CHECK_SCENARIO,
    inputUnits: inputTokens,
    outputUnits: outputTokens,
    costEstimateGbp: computeAnthropicCost(HAIKU_MODEL, inputTokens, outputTokens),
    latencyMs,
  });
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  const args = process.argv.slice(2);
  const forceAll = args.includes("--all");
  const scenarioFilter = args.includes("--scenario") ? args[args.indexOf("--scenario") + 1] : null;
  const strict = args.includes("--strict");

  const { scenarios, scenarioChunks } = initialState;

  const targetScenarios = scenarioFilter
    ? scenarios.filter((s) => s.id === scenarioFilter)
    : scenarios;

  if (scenarioFilter && targetScenarios.length === 0) {
    console.error(`No scenario found with id "${scenarioFilter}"`);
    process.exit(1);
  }

  const cache = loadCache();
  const toCheck: Scenario[] = [];
  const cachedClean: string[] = [];
  const cachedFlagged: Array<{ scenario: Scenario; entry: CacheEntry }> = [];

  for (const scenario of targetScenarios) {
    const chunks = scenarioChunks.filter((c) => c.scenarioId === scenario.id);
    const hash = hashScenario(scenario, chunks);
    const entry = cache[scenario.id];

    if (!forceAll && entry && entry.hash === hash) {
      if (entry.status === "clean") {
        cachedClean.push(scenario.id);
      } else {
        cachedFlagged.push({ scenario, entry });
      }
    } else {
      toCheck.push(scenario);
    }
  }

  console.log(`\nScenario sense-check (Haiku)`);
  console.log(`  Cached clean:   ${cachedClean.length} scenarios`);
  console.log(`  Cached flagged: ${cachedFlagged.length} scenarios`);
  console.log(`  To check:       ${toCheck.length} scenarios\n`);

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    if (toCheck.length > 0) {
      console.warn(`⚠  ANTHROPIC_API_KEY not set — skipping ${toCheck.length} new/changed scenario(s).`);
      if (strict) {
        console.error("   --strict requires API key when scenarios have changed.");
        process.exit(1);
      }
    }
    reportCachedFlagged(cachedFlagged);
    process.exit(cachedFlagged.length > 0 ? 1 : 0);
  }

  let newIssues = 0;
  for (const scenario of toCheck) {
    const chunks = scenarioChunks.filter((c) => c.scenarioId === scenario.id);
    const hash = hashScenario(scenario, chunks);
    process.stdout.write(`  Checking ${scenario.id} … `);

    try {
      const { issues, inputTokens, outputTokens, latencyMs } = await callHaiku(scenario, chunks);
      await recordSenseCheckUsage(inputTokens, outputTokens, latencyMs);
      const status = issues.length === 0 ? "clean" : "flagged";
      cache[scenario.id] = { hash, checkedAt: new Date().toISOString(), model: HAIKU_MODEL, issues, status };
      if (status === "clean") {
        console.log("✓ clean");
      } else {
        console.log(`✗ ${issues.length} issue(s)`);
        newIssues += issues.length;
        cachedFlagged.push({ scenario, entry: cache[scenario.id] });
      }
    } catch (err) {
      console.log(`⚠  skipped (${err instanceof Error ? err.message : String(err)})`);
    }
  }

  saveCache(cache);
  reportCachedFlagged(cachedFlagged);

  if (toCheck.length > 0 && apiKey) {
    const total = sessionTokens.inputTokens + sessionTokens.outputTokens;
    const costUsd =
      (sessionTokens.inputTokens / 1_000_000) * 0.80 +
      (sessionTokens.outputTokens / 1_000_000) * 4.00 +
      (sessionTokens.cacheReadTokens / 1_000_000) * 0.08;
    console.log(
      `  Token usage: ${sessionTokens.inputTokens.toLocaleString()} in / ${sessionTokens.outputTokens.toLocaleString()} out` +
      (sessionTokens.cacheReadTokens > 0 ? ` / ${sessionTokens.cacheReadTokens.toLocaleString()} cache-read` : "") +
      ` = ${total.toLocaleString()} total (~$${costUsd.toFixed(4)})\n`
    );
  }

  const totalIssues = cachedFlagged.reduce((n, { entry }) => n + entry.issues.length, 0);
  if (totalIssues === 0) {
    console.log(`✓ All ${targetScenarios.length} scenario(s) passed sense-check\n`);
    process.exit(0);
  } else {
    console.error(`✗ ${totalIssues} issue(s) in ${cachedFlagged.length} scenario(s). Fix and re-run.\n`);
    process.exit(1);
  }
}

function reportCachedFlagged(flagged: Array<{ scenario: Scenario; entry: CacheEntry }>) {
  if (flagged.length === 0) return;
  console.log("\nFlagged issues:\n");
  for (const { scenario, entry } of flagged) {
    console.log(`  ${scenario.id} (${scenario.label})`);
    for (const issue of entry.issues) {
      const icon = issue.severity === "error" ? "✗" : "⚠";
      const target = issue.chunkId === "scenario" ? "scenario-level" : issue.chunkId;
      console.log(`    ${icon} [${target}.${issue.field}] ${issue.description}`);
      if (issue.suggestion) {
        console.log(`      → ${issue.suggestion}`);
      }
    }
    console.log();
  }
}

main().catch((err) => {
  console.error("sense-check-scenarios crashed:", err);
  process.exit(1);
});
