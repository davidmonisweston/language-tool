/**
 * Grades the evaluation cases (tests/eval/cases.json) with the app's own
 * rubric grader, as a learner would get them, and writes
 * tests/eval/grades/<model>.json. Pass "grading" (the default) or "feedback"
 * to choose a model from lib/providers/models.ts:
 *
 *   npx tsx --env-file=.env.local scripts/eval/grade.ts feedback
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";

import { MODELS } from "@/lib/providers/models";

const model = process.argv[2] === "feedback" ? MODELS.anthropicFeedback : MODELS.anthropicGrading;

type Case = { id: string; exerciseId: string; answer: string };

async function main() {
  const { initialState } = await import("@/lib/data");
  const { evaluateRubricWithAnthropic } = await import("@/lib/providers/adapters/anthropic");
  const { buildFeedback } = await import("@/lib/logic");
  const { cases } = JSON.parse(await readFile("tests/eval/cases.json", "utf8")) as { cases: Case[] };

  const results: unknown[] = [];
  const queue = [...cases];
  await Promise.all(Array.from({ length: 5 }, async () => {
    for (let c = queue.shift(); c; c = queue.shift()) {
      const exercise = initialState.exercises.find((e) => e.id === c.exerciseId)!;
      const ev = await evaluateRubricWithAnthropic(exercise, c.answer, { model });
      if (!ev) throw new Error("No ANTHROPIC_API_KEY");
      const feedback = buildFeedback(exercise, ev, c.answer);
      results.push({
        id: c.id,
        pass: !feedback.retryRequested,
        score: ev.correctnessScore,
        targetError: ev.targetError,
        unnamedErrorPassed: ev.unnamedErrorPassed ?? false,
        errors: ev.errors ?? [],
      });
    }
  }));
  results.sort((a, b) => ((a as Case).id < (b as Case).id ? -1 : 1));
  await mkdir("tests/eval/grades", { recursive: true });
  await writeFile(`tests/eval/grades/${model}.json`, JSON.stringify(results, null, 1) + "\n");
  console.log(`${model}: graded ${results.length}`);
}

main().catch((err) => { console.error(err); process.exit(1); });
