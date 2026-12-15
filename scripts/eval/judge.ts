/**
 * Labels the evaluation cases (tests/eval/cases.json) with three independent
 * judges run from their command-line tools: Claude Opus, Gemini (agy) and
 * GPT (codex). Each judge sees the same instructions and cases and returns a
 * verdict per case. Writes tests/eval/judgements/<judge>.json.
 *
 *   npx tsx scripts/eval/judge.ts [claude|gemini|gpt ...]
 */
import { execFile } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { promisify } from "node:util";
import { initialState } from "@/lib/data";

const run = promisify(execFile);
const BATCH = 25;
const OUT = "tests/eval/judgements";

type Case = { id: string; exerciseId: string; answer: string };
export type Verdict = {
  id: string;
  acceptable: boolean;
  errors: { quote: string; correction: string; rule: string; required: boolean }[];
};

const INSTRUCTIONS = `You are an experienced teacher of Dutch as a second language, marking short written answers by adult English-speaking learners (A1 to B1).

For each case, decide:
- "acceptable": true if the answer does what the task asks AND contains no Dutch error that a careful teacher would require the learner to fix. Accept any natural, correct Dutch phrasing, not only the textbook answer. Style preferences are not errors.
- "errors": every error in the learner's Dutch. For each give
  - "quote": the exact words from the answer, copied character for character, with enough words to be unambiguous;
  - "correction": the corrected words;
  - "rule": a few words naming the rule;
  - "required": true if it is a real error the learner must fix, false if it is only a more natural alternative.
  Missing task requirements (e.g. a word the task says to use) are a "required" error with quote "" and the requirement as correction.

Return ONLY a JSON array, one object per case, in the same order: [{"id": "...", "acceptable": true|false, "errors": [...]}]. No prose.`;

function describeCase(c: Case): string {
  const ex = initialState.exercises.find((e) => e.id === c.exerciseId);
  if (!ex) throw new Error(`Unknown exercise ${c.exerciseId}`);
  const lesson = initialState.lessons.find((l) => l.id === ex.lessonId);
  return [`id: ${c.id}`, `level: ${lesson?.cefrBand ?? "?"}`, `task: ${ex.prompt.replace(/\s+/g, " ")}`, `answer: ${c.answer}`].join("\n");
}

const JUDGES: Record<string, (prompt: string) => Promise<string>> = {
  claude: async (prompt) => (await run("claude", ["-p", "--model", "opus", prompt], { maxBuffer: 1 << 24, timeout: 900_000 })).stdout,
  gemini: async (prompt) => (await run("agy", ["-p", prompt], { maxBuffer: 1 << 24, timeout: 900_000 })).stdout,
  gpt: async (prompt) => {
    const file = `${OUT}/.gpt-last.txt`;
    // codex exec reads extra input from stdin until it closes.
    const child = run("codex", ["exec", "-s", "read-only", "--skip-git-repo-check", "-o", file, prompt], { maxBuffer: 1 << 24, timeout: 900_000 });
    child.child.stdin?.end();
    await child;
    return readFile(file, "utf8");
  },
};

function parseVerdicts(text: string): Verdict[] {
  const start = text.indexOf("[");
  const end = text.lastIndexOf("]");
  if (start < 0 || end < start) throw new Error(`No JSON array in judge output: ${text.slice(0, 200)}`);
  return JSON.parse(text.slice(start, end + 1)) as Verdict[];
}

async function judgeAll(name: string, cases: Case[]): Promise<Verdict[]> {
  const verdicts: Verdict[] = [];
  for (let i = 0; i < cases.length; i += BATCH) {
    const batch = cases.slice(i, i + BATCH);
    const prompt = `${INSTRUCTIONS}\n\nCases:\n\n${batch.map(describeCase).join("\n\n")}`;
    const out = parseVerdicts(await JUDGES[name](prompt));
    const ids = new Set(batch.map((c) => c.id));
    verdicts.push(...out.filter((v) => ids.has(v.id)));
    console.log(`${name}: ${verdicts.length}/${cases.length}`);
  }
  return verdicts;
}

async function main() {
  const { cases } = JSON.parse(await readFile("tests/eval/cases.json", "utf8")) as { cases: Case[] };
  cases.forEach(describeCase); // fail fast on unknown exercises
  await mkdir(OUT, { recursive: true });
  const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(JUDGES);
  await Promise.all(names.map(async (name) => {
    const verdicts = await judgeAll(name, cases);
    await writeFile(`${OUT}/${name}.json`, JSON.stringify(verdicts, null, 1) + "\n");
  }));
}

main().catch((err) => { console.error(err); process.exit(1); });
