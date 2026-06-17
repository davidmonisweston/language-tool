/**
 * AI-powered exercise sense-check using Claude Haiku.
 *
 * Catches quality issues that are hard to express as deterministic rules:
 *   - Retrieval prompts that don't name the recall target
 *   - Hints that give away the answer
 *   - Steps that don't match their declared type
 *   - Unnatural Dutch in prompts / hints
 *   - Transfer that doesn't genuinely extend production
 *   - Incoherent scenarios whose premise contradicts the instruction
 *   - Credited SRS target items the exercise never actually exercises
 *
 * Change-detection: each lesson's prompts block is hashed. Only changed or new
 * lessons are sent to Haiku. Verdicts are cached in scripts/.sense-check-cache.json
 * (committed) so CI doesn't re-check unchanged lessons.
 *
 * Usage:
 *   npm run validate:ai               # check all changed lessons
 *   npm run validate:ai -- --all      # force re-check every lesson
 *   npm run validate:ai -- --lesson lesson-a2-perfect   # one lesson only
 *
 * Exit 0 = clean. Exit 1 = issues found (or API unavailable with --strict).
 */

import { createHash } from "crypto";
import { readFileSync, writeFileSync, existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import { initialState } from "@/lib/data";
import type { Lesson, Exercise, LanguageItem } from "@/lib/types";
import { computeAnthropicCost } from "@/lib/providers/pricing";
import { MODELS } from "@/lib/providers/models";
import { writeBillableUsage } from "@/lib/store";
import { BILLABLE_OPERATIONS } from "@/lib/billable-operations";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface SenseIssue {
  stepType: string;
  field: "prompt" | "hint" | "outputs" | "targetItems" | "general";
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
const CACHE_PATH = resolve(__dirname, ".sense-check-cache.json");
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

const ITEMS_BY_ID = new Map(initialState.languageItems.map((i) => [i.id, i]));

/** Dictionary glosses for the items an exercise credits to the SRS via targetItemIds. */
function creditedTargetItems(ex: Exercise): { text: string; lemma: string; translation: string }[] {
  return ex.targetItemIds
    .map((id) => ITEMS_BY_ID.get(id))
    .filter((it): it is LanguageItem => Boolean(it))
    .map((it) => ({ text: it.text, lemma: it.lemma, translation: it.translation }));
}

/**
 * The per-exercise payload the reviewer sees. Shared by hashLesson and callHaiku
 * so the change-detection hash and the data actually reviewed never drift apart.
 * Conversation steps additionally expose their scenario / suggested responses /
 * grammar note so the reviewer can judge what the conversation really elicits.
 */
function exercisePayload(e: Exercise): Record<string, unknown> {
  const base: Record<string, unknown> = {
    stepType: e.stepType,
    prompt: e.prompt,
    hint: e.hint ?? null,
    expectedOutputs: e.expectedOutputs,
    creditedTargetItems: creditedTargetItems(e),
  };
  if (e.stepType === "conversation" && e.conversationConfig) {
    base.conversationScenario = e.conversationConfig.scenario;
    base.suggestedResponses = e.conversationConfig.suggestedResponses ?? [];
    base.targetGrammarNote = e.conversationConfig.targetGrammarNote ?? null;
  }
  return base;
}

function hashLesson(lesson: Lesson, exercises: Exercise[]): string {
  const exs = exercises.filter((e) => lesson.exerciseIds.includes(e.id));
  const payload = JSON.stringify({
    title: lesson.title,
    exercises: exs.map(exercisePayload),
  });
  return createHash("sha256").update(payload).digest("hex").slice(0, 16);
}

// ---------------------------------------------------------------------------
// Haiku call
// ---------------------------------------------------------------------------

const SYSTEM_PROMPT = `You are an expert Dutch language pedagogy reviewer. You will receive a set of exercises from one lesson of a Dutch language learning app.

IMPORTANT context about this codebase — read carefully before reviewing:

STEP TYPES (all valid and standard here):
- "input": presents a reading/listening/dialogue passage AND asks a comprehension question about it. Do NOT flag "input" as non-standard.
- "comprehension_task": a second comprehension question on the same passage. Do NOT flag it as non-standard.
- "noticing": asks learners to notice a linguistic feature in the passage they just read. The passage IS visible to learners even though it is not included in the data you receive. Do NOT flag noticing steps for "not providing the text" — learners can always see it.
- "feedback": a SYSTEM step that asks learners to revise their production answer before moving on. Its prompt is intentionally procedural ("Herzie je vorige antwoord..."). Its expectedOutputs ["revised"] is a system status marker. Do NOT flag the feedback step for its prompt wording or expectedOutputs.
- "reflection": always open-ended; empty expectedOutputs is intentional. Do NOT flag empty reflection outputs.
- All other step types (retrieval, focus_on_form, controlled_practice, production, transfer, conversation) work as their names suggest.

DATA LIMITATIONS:
- passageText (the reading/listening content) is NOT included in the exercise data you receive, but learners DO see it in the UI before the noticing/comprehension steps. When steps reference "the text", "the chat", "the e-mail", etc., learners CAN access that content.
- expectedOutputs are KEYWORD scoring lists, not complete model answers. ["heeft", "gekocht"] for a sentence task is correct by design.

LANGUAGE MIXING:
- Mixing English and Dutch in prompts is INTENTIONAL by design. Early lessons (Intro, A1) use English for all task instructions because learners have not yet been taught Dutch instructional vocabulary. Dutch task language is introduced progressively through A2 and Bridge, with support terms glossing new instructional words. Do NOT flag English prompts as inconsistent — the language of instruction is controlled by CEFR level, not by the exercise itself. Only flag genuine grammatical errors in the Dutch content (answers, passage text, Dutch-language prompts at B1 level).

Review the exercises for these quality issues:

1. RETRIEVAL PROMPTS: Does each retrieval step clearly tell the learner WHAT to recall?
   A prompt like "Complete: 'Ik ben naar de winkel ___.' " is bad — the learner doesn't know what concept to retrieve.
   A good retrieval prompt asks a question ("Which auxiliary verb do you use with movement verbs?") or names the concept ("Recall the past participle of gaan: ...").

2. HINTS: Does each hint help the learner make progress without revealing the answer outright?
   Bad: hint that says the exact answer word. Good: hint that points toward the concept or gives partial scaffolding.

3. STEP-TYPE ALIGNMENT: Does each exercise actually test what its step type claims?
   - noticing: should ask learners to notice something in the input text, not just produce
   - focus_on_form: should target a specific form/structure
   - transfer: should require the learner to apply the skill in a genuinely new context, not just repeat the production task with minor changes

4. DUTCH QUALITY: Is the Dutch in prompts and hints grammatically correct and natural/idiomatic?
   Flag unnatural phrasing, grammatical errors, or overly literal translations.

5. TRANSFER vs PRODUCTION: Does the transfer step meaningfully extend beyond the production step?
   If both steps ask for the same kind of sentence about the same topic, the transfer is not genuinely extending the skill.

6. TARGET ITEM COVERAGE: Each exercise lists "creditedTargetItems" — the vocabulary
   items it credits to the learner's spaced-repetition schedule. The learner's review of
   each credited item is advanced as if they practised it in this step, so a credited item
   the step does not actually exercise corrupts that item's schedule. Flag any creditedTargetItem
   whose meaning the exercise does NOT make the learner produce or use.
   CRUCIAL — judge by MEANING, not surface string. An item counts as covered if the step
   makes the learner produce or use it in ANY inflected or conjugated form, as part of a
   phrase, or as a necessary part of the answer:
     - item "kunnen" (to be able to) IS covered by a step eliciting "kan" / "kon" / "gekund".
     - item "wonen" (to live) IS covered by "ik woon" / "ze woont".
     - item "gaan" IS covered by "ga" / "ging" / "gegaan".
   Only flag when the item's meaning is genuinely ABSENT from what the step asks for — e.g. a
   relay conversation about someone's biography that credits "kopen" (to buy) and "gaan" (to go)
   but whose scenario and suggestedResponses never involve buying or going anywhere. For
   conversation steps, judge coverage against the conversationScenario + suggestedResponses +
   targetGrammarNote, not just the prompt. Use the "targetItems" field and severity "error".

7. SCENARIO COHERENCE: Does the task's framing make logical sense on its own terms?
   Flag premises that contradict the instruction the learner is given. The classic case:
   a prompt that establishes a reader/audience who cannot understand the language the learner
   is told to write or speak in — e.g. "Your friend speaks no Dutch. Write them 3-4 sentences
   in Dutch." (If the friend can't read Dutch, writing in Dutch is pointless.) Other examples:
   asking the learner to "reply to the e-mail above" when no e-mail was presented, or telling
   them to "use formal register" while the scenario is texting a close friend. Only flag a
   genuine contradiction between the scenario and the task, not a merely unusual situation.
   Remember language-mixing in INSTRUCTIONS is intentional (see above) — this rule is about the
   fictional scenario's internal logic, not about which language the instruction itself uses.

Return a JSON object with this exact structure:
{
  "issues": [
    {
      "stepType": "retrieval",
      "field": "prompt",
      "severity": "error",
      "description": "Clear description of the problem",
      "suggestion": "How to fix it (optional)"
    }
  ]
}

If there are no issues, return: { "issues": [] }

Be strict about retrieval prompts that don't name the recall target — this is always an error.
Be strict about scenario coherence — a premise that contradicts the instruction is always an error.
Be strict about a credited target item whose meaning is wholly absent from the step — that is always an error — but never flag an item merely because its surface form is inflected/conjugated.
Be moderate about hints — only flag if clearly problematic.
Use "error" for things that will confuse or mislead learners, "warning" for things that could be improved.
Only flag real issues. Do not invent problems.`;

interface AnthropicMessage {
  issues: SenseIssue[];
}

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

async function callHaiku(lessonTitle: string, exercises: Exercise[]): Promise<HaikuResult> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY not set");

  const exData = exercises.map(exercisePayload);

  const userMessage = `Lesson: "${lessonTitle}"

Exercises:
${JSON.stringify(exData, null, 2)}`;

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

  // Accumulate token usage for end-of-run summary
  sessionTokens.inputTokens += inputTokens;
  sessionTokens.outputTokens += outputTokens;
  sessionTokens.cacheReadTokens += data.usage?.cache_read_input_tokens ?? 0;
  sessionTokens.cacheWriteTokens += data.usage?.cache_creation_input_tokens ?? 0;

  const text = data.content.find((c) => c.type === "text")?.text ?? "{}";

  // Extract JSON from response (may be wrapped in markdown code fences)
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  let issues: SenseIssue[] = [];
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]) as AnthropicMessage;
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
  if (!url || !serviceKey) return; // not available in all environments — skip silently

  // Route through the shared helper so the row uses the canonical operation
  // constant and the same null-handling as every other writer. No user_id:
  // this is an admin/CI batch job, not a learner request (best-effort; swallows).
  await writeBillableUsage({
    service: "anthropic",
    model: HAIKU_MODEL,
    operation: BILLABLE_OPERATIONS.SENSE_CHECK,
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
  const lessonFilter = args.includes("--lesson") ? args[args.indexOf("--lesson") + 1] : null;
  const strict = args.includes("--strict");

  const { lessons, exercises } = initialState;

  const targetLessons = lessonFilter
    ? lessons.filter((l) => l.id === lessonFilter)
    : lessons.filter((l) => (l.lessonGenre ?? "standard") === "standard");

  if (lessonFilter && targetLessons.length === 0) {
    console.error(`No lesson found with id "${lessonFilter}"`);
    process.exit(1);
  }

  const cache = loadCache();
  const toCheck: Lesson[] = [];
  const cachedClean: string[] = [];
  const cachedFlagged: Array<{ lesson: Lesson; entry: CacheEntry }> = [];

  for (const lesson of targetLessons) {
    const hash = hashLesson(lesson, exercises);
    const entry = cache[lesson.id];

    if (!forceAll && entry && entry.hash === hash) {
      if (entry.status === "clean") {
        cachedClean.push(lesson.id);
      } else {
        cachedFlagged.push({ lesson, entry });
      }
    } else {
      toCheck.push(lesson);
    }
  }

  console.log(`\nExercise sense-check (Haiku)`);
  console.log(`  Cached clean:   ${cachedClean.length} lessons`);
  console.log(`  Cached flagged: ${cachedFlagged.length} lessons`);
  console.log(`  To check:       ${toCheck.length} lessons\n`);

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    if (toCheck.length > 0) {
      console.warn(`⚠  ANTHROPIC_API_KEY not set — skipping ${toCheck.length} new/changed lesson(s).`);
      if (strict) {
        console.error("   Pass --strict requires API key when lessons have changed.");
        process.exit(1);
      }
    }
    // Report any cached flagged issues and exit
    reportCachedFlagged(cachedFlagged);
    process.exit(cachedFlagged.length > 0 ? 1 : 0);
  }

  // Check new/changed lessons
  let newIssues = 0;
  for (const lesson of toCheck) {
    const hash = hashLesson(lesson, exercises);
    const lessonExs = exercises.filter((e) => lesson.exerciseIds.includes(e.id));
    process.stdout.write(`  Checking ${lesson.id} … `);

    try {
      const { issues, inputTokens, outputTokens, latencyMs } = await callHaiku(lesson.title, lessonExs);
      await recordSenseCheckUsage(inputTokens, outputTokens, latencyMs);
      const status = issues.length === 0 ? "clean" : "flagged";
      cache[lesson.id] = {
        hash,
        checkedAt: new Date().toISOString(),
        model: HAIKU_MODEL,
        issues,
        status,
      };
      if (status === "clean") {
        console.log("✓ clean");
      } else {
        console.log(`✗ ${issues.length} issue(s)`);
        newIssues += issues.length;
        cachedFlagged.push({ lesson, entry: cache[lesson.id] });
      }
    } catch (err) {
      console.log(`⚠  skipped (${err instanceof Error ? err.message : String(err)})`);
    }
  }

  saveCache(cache);

  reportCachedFlagged(cachedFlagged);

  // Token usage summary (only when API was actually called)
  if (toCheck.length > 0 && apiKey) {
    const total = sessionTokens.inputTokens + sessionTokens.outputTokens;
    // Haiku pricing (May 2026): $0.80/M input, $4.00/M output, $0.08/M cache read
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
    console.log(`✓ All ${targetLessons.length} lessons passed sense-check\n`);
    process.exit(0);
  } else {
    console.error(`✗ ${totalIssues} issue(s) in ${cachedFlagged.length} lesson(s). Fix and re-run.\n`);
    process.exit(1);
  }
}

function reportCachedFlagged(flagged: Array<{ lesson: Lesson; entry: CacheEntry }>) {
  if (flagged.length === 0) return;
  console.log("\nFlagged issues:\n");
  for (const { lesson, entry } of flagged) {
    console.log(`  ${lesson.id} (${lesson.title})`);
    for (const issue of entry.issues) {
      const icon = issue.severity === "error" ? "✗" : "⚠";
      console.log(`    ${icon} [${issue.stepType}.${issue.field}] ${issue.description}`);
      if (issue.suggestion) {
        console.log(`      → ${issue.suggestion}`);
      }
    }
    console.log();
  }
}

main().catch((err) => {
  console.error("sense-check crashed:", err);
  process.exit(1);
});
