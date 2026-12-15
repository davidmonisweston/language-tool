/**
 * Combines the three judges' verdicts into labels and scores each grader
 * against them. Unanimous cases become the reference; split cases go to the
 * native-speaker queue (tests/eval/review-queue.md) instead of being guessed.
 *
 *   npx tsx scripts/eval/compare.ts
 */
import { readdir, readFile, writeFile } from "node:fs/promises";
import type { Verdict } from "./judge";

type Case = { id: string; exerciseId: string; intent: string; answer: string };
type Grade = { id: string; pass: boolean; score: number; unnamedErrorPassed: boolean; errors: { error: string; correction: string }[] };

const load = async <T>(path: string): Promise<T> => JSON.parse(await readFile(path, "utf8")) as T;

async function main() {
  const { cases } = await load<{ cases: Case[] }>("tests/eval/cases.json");
  const judgeNames = ["claude", "gemini", "gpt"];
  const judges = Object.fromEntries(await Promise.all(judgeNames.map(async (n) =>
    [n, new Map((await load<Verdict[]>(`tests/eval/judgements/${n}.json`)).map((v) => [v.id, v]))] as const)));

  const labels = cases.map((c) => {
    const votes = judgeNames.map((n) => judges[n].get(c.id)?.acceptable);
    const yes = votes.filter((v) => v === true).length;
    const no = votes.filter((v) => v === false).length;
    const unanimous = yes === 3 || no === 3;
    return { ...c, votes: Object.fromEntries(judgeNames.map((n, i) => [n, votes[i]])), acceptable: yes > no, unanimous };
  });
  await writeFile("tests/eval/labels.json", JSON.stringify(labels.map(({ answer: _a, ...l }) => l), null, 1) + "\n");

  const split = labels.filter((l) => !l.unanimous);
  const queue = split.map((l) => {
    const lines = judgeNames.map((n) => {
      const v = judges[n].get(l.id);
      const errs = (v?.errors ?? []).filter((e) => e.required).map((e) => `“${e.quote}” → “${e.correction}” (${e.rule})`);
      return `- **${n}**: ${v?.acceptable ? "acceptable" : "not acceptable"}${errs.length ? `: ${errs.join("; ")}` : ""}`;
    });
    return `### ${l.id} (${l.exerciseId})\n\n> ${l.answer}\n\n${lines.join("\n")}\n\nNative speaker: acceptable? ☐ yes ☐ no  Notes:\n`;
  });
  await writeFile("tests/eval/review-queue.md",
    `# Cases for a native speaker\n\nThe three judges disagreed on these ${split.length} answers. Each line is one judge's verdict and the errors it required.\n\n${queue.join("\n")}`);

  console.log(`Judges unanimous on ${labels.length - split.length}/${labels.length}; ${split.length} to the native speaker.`);
  for (const n of judgeNames) {
    const agree = labels.filter((l) => l.unanimous || l.votes[n] === l.acceptable).length;
    console.log(`  ${n} agrees with the majority on ${agree}/${labels.length}`);
  }

  const reference = labels.filter((l) => l.unanimous);
  for (const file of (await readdir("tests/eval/grades")).filter((f) => f.endsWith(".json"))) {
    const grades = new Map((await load<Grade[]>(`tests/eval/grades/${file}`)).map((g) => [g.id, g]));
    const falsePass = reference.filter((l) => !l.acceptable && grades.get(l.id)?.pass);
    const falseFail = reference.filter((l) => l.acceptable && grades.get(l.id)?.pass === false);
    const ruled = [...grades.values()].filter((g) => g.unnamedErrorPassed);
    const ruledWrong = ruled.filter((g) => reference.find((l) => l.id === g.id && !l.acceptable));
    console.log(`\n${file.replace(".json", "")}: right on ${reference.length - falsePass.length - falseFail.length}/${reference.length} unanimous cases`);
    console.log(`  passed a wrong answer: ${falsePass.length}  ${falsePass.map((l) => l.id).join(" ")}`);
    console.log(`  failed a right answer: ${falseFail.length}  ${falseFail.map((l) => l.id).join(" ")}`);
    console.log(`  no-named-mistake rule fired ${ruled.length}x (${ruled.map((g) => g.id).join(" ")}); on a wrong answer ${ruledWrong.length}x`);
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
