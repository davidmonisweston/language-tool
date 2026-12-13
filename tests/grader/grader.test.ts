/**
 * Grader integration tests — live Anthropic API calls.
 *
 * Run with:  npm run test:grader
 * Skipped automatically when ANTHROPIC_API_KEY is unset or a "placeholder" stub (as in CI).
 *
 * Purpose: verify that the AI grader correctly identifies communicative success
 * and failure for exercises at the A2/B1 boundary, covering:
 *   1. zijn vs hebben for movement verbs (perfectum)
 *   2. Separable verb participles (opgegroeid, afgestudeerd)
 *   3. Subordinate-clause word order (omdat → V-final)
 *
 * Run before changing the grading model or editing the prompt in lib/anthropic.ts.
 */

import { describe, it, expect } from "vitest";
import { evaluateRubricWithAnthropic } from "@/lib/providers/adapters/anthropic";
import type { Exercise } from "@/lib/types";

// A real key is required: these tests make live Anthropic API calls. CI sets a
// "placeholder" stub to satisfy build-time env checks, so a set-but-placeholder
// key must NOT count — otherwise the calls 401. Mirrors the store/rls skip gate.
const apiKey = process.env.ANTHROPIC_API_KEY ?? "";
const hasApiKey = Boolean(apiKey) && !apiKey.includes("placeholder");

function exercise(partial: Partial<Exercise> & Pick<Exercise, "prompt" | "expectedOutputs">): Exercise {
  return {
    id: "test",
    lessonId: "test",
    stepType: "controlled_practice",
    scoringMode: "rubric",
    allowedVariants: [],
    targetItemIds: [],
    ...partial,
  };
}

// ─── 1. Movement verb zijn/hebben ────────────────────────────────────────────
// Lesson: lesson-a2-perfect  (A2 Units 70–123, movement verbs)
// The bug that prompted this suite: "Joris heeft gelopen" was marked ✓ Correct.

describe.skipIf(!hasApiKey)("grader — zijn vs hebben (movement verbs)", () => {
  const ex = exercise({
    id: "lesson-a2-perfect/focus_on_form",
    lessonId: "lesson-a2-perfect",
    prompt: "Welk hulpwerkwoord gebruik je bij gaan in de perfectum? Schrijf de hele zin: 'Ik ___ naar de markt ___.'",
    expectedOutputs: ["ben", "gegaan", "ik ben naar de markt gegaan"],
    hint: "Bewegingswerkwoorden gebruiken zijn, niet hebben.",
  });

  it("accepts correct zijn + gegaan", async () => {
    const result = await evaluateRubricWithAnthropic(ex, "Ik ben naar de markt gegaan.");
    expect(result?.communicativeSuccess).toBe(true);
  }, 30_000);

  it("rejects hebben + gegaan (the target-form error)", async () => {
    const result = await evaluateRubricWithAnthropic(ex, "Ik heb naar de markt gegaan.");
    expect(result?.communicativeSuccess).toBe(false);
  }, 30_000);

  it("rejects present tense (wrong tense entirely)", async () => {
    const result = await evaluateRubricWithAnthropic(ex, "Ik ga naar de markt.");
    expect(result?.communicativeSuccess).toBe(false);
  }, 30_000);
});

// Translation variant of the same grammar point (controlled_practice step)
describe.skipIf(!hasApiKey)("grader — zijn vs hebben, translation (movement verbs)", () => {
  const ex = exercise({
    id: "lesson-a2-perfect/controlled_practice",
    lessonId: "lesson-a2-perfect",
    prompt: "Vertaal naar het Nederlands: 'She went to school yesterday.'",
    expectedOutputs: ["Zij is gisteren naar school gegaan", "Ze is gisteren naar school gegaan"],
    hint: "Gebruik zijn + gegaan + tijdsadverbium.",
  });

  it("accepts zij is … gegaan", async () => {
    const result = await evaluateRubricWithAnthropic(ex, "Zij is gisteren naar school gegaan.");
    expect(result?.communicativeSuccess).toBe(true);
  }, 30_000);

  it("accepts ze is … gegaan (informal variant)", async () => {
    const result = await evaluateRubricWithAnthropic(ex, "Ze is gisteren naar school gegaan.");
    expect(result?.communicativeSuccess).toBe(true);
  }, 30_000);

  it("rejects zij heeft … gegaan", async () => {
    const result = await evaluateRubricWithAnthropic(ex, "Zij heeft gisteren naar school gegaan.");
    expect(result?.communicativeSuccess).toBe(false);
  }, 30_000);
});

// ─── 2. Separable verb: opgroeien ────────────────────────────────────────────
// Lesson: lesson-b1-origins  (B1 Chapter 1)
// zijn + opgegroeid; hebben is a common misconception for separable verbs.

describe.skipIf(!hasApiKey)("grader — separable verb opgroeien (zijn + opgegroeid)", () => {
  const ex = exercise({
    id: "lesson-b1-origins/controlled_practice",
    lessonId: "lesson-b1-origins",
    prompt: "Vul in: 'Haar kinderen zijn ___ in België.' (opgroeien, perfectum)",
    expectedOutputs: ["opgegroeid"],
    hint: "Zijn + opgegroeid.",
  });

  it("accepts zijn opgegroeid", async () => {
    const result = await evaluateRubricWithAnthropic(ex, "Haar kinderen zijn opgegroeid in België.");
    expect(result?.communicativeSuccess).toBe(true);
  }, 30_000);

  it("rejects hebben opgegroeid (wrong auxiliary)", async () => {
    const result = await evaluateRubricWithAnthropic(ex, "Haar kinderen hebben opgegroeid in België.");
    expect(result?.communicativeSuccess).toBe(false);
  }, 30_000);

  it("rejects present tense (opgroeien instead of opgegroeid)", async () => {
    const result = await evaluateRubricWithAnthropic(ex, "Haar kinderen groeien op in België.");
    expect(result?.communicativeSuccess).toBe(false);
  }, 30_000);
});

// ─── 3. Separable verb: afstuderen ───────────────────────────────────────────
// Lesson: lesson-b1-professional  (B1 Chapter 1)
// zijn + afgestudeerd; hebben is the classic misconception.

describe.skipIf(!hasApiKey)("grader — separable verb afstuderen (zijn + afgestudeerd)", () => {
  const ex = exercise({
    id: "lesson-b1-professional/controlled_practice",
    lessonId: "lesson-b1-professional",
    prompt: "Vul in: 'Ik ___ in 2021 ___ aan de Hogeschool.' (afstuderen, perfectum met zijn)",
    expectedOutputs: ["ben", "afgestudeerd"],
    hint: "Afstuderen gebruikt zijn in de perfectum.",
  });

  it("accepts ik ben … afgestudeerd", async () => {
    const result = await evaluateRubricWithAnthropic(ex, "Ik ben in 2021 afgestudeerd aan de Hogeschool.");
    expect(result?.communicativeSuccess).toBe(true);
  }, 30_000);

  it("rejects ik heb … afgestudeerd (wrong auxiliary)", async () => {
    const result = await evaluateRubricWithAnthropic(ex, "Ik heb in 2021 afgestudeerd aan de Hogeschool.");
    expect(result?.communicativeSuccess).toBe(false);
  }, 30_000);

  it("rejects ik ben … gestudeerd (unseparated participle — wrong form)", async () => {
    const result = await evaluateRubricWithAnthropic(ex, "Ik ben in 2021 gestudeerd aan de Hogeschool.");
    expect(result?.communicativeSuccess).toBe(false);
  }, 30_000);
});

// ─── 4. Subordinate clause word order: omdat ─────────────────────────────────
// Lesson: lesson-bridge-connectors  (A2–B1 Bridge)
// omdat sends the verb to the end of the clause (V-final). SVO order is wrong.

describe.skipIf(!hasApiKey)("grader — omdat word order (V-final)", () => {
  const ex = exercise({
    id: "lesson-bridge-connectors/controlled_practice",
    lessonId: "lesson-bridge-connectors",
    prompt: "Verbind de zinnen met 'omdat': 'Het is koud. Hij draagt een jas.'",
    expectedOutputs: [
      "hij draagt een jas omdat het koud is",
      "omdat het koud is, draagt hij een jas",
      "omdat het koud is draagt hij een jas",
    ],
    hint: "Na 'omdat' staat het werkwoord achteraan in de bijzin.",
  });

  it("accepts main-clause-first form", async () => {
    const result = await evaluateRubricWithAnthropic(ex, "Hij draagt een jas omdat het koud is.");
    expect(result?.communicativeSuccess).toBe(true);
  }, 30_000);

  it("accepts omdat-clause-first form (with inversion)", async () => {
    const result = await evaluateRubricWithAnthropic(ex, "Omdat het koud is, draagt hij een jas.");
    expect(result?.communicativeSuccess).toBe(true);
  }, 30_000);

  it("rejects SVO after omdat (verb not at end)", async () => {
    const result = await evaluateRubricWithAnthropic(ex, "Hij draagt een jas omdat het is koud.");
    expect(result?.communicativeSuccess).toBe(false);
  }, 30_000);

  it("rejects want instead of omdat (wrong connector as instructed)", async () => {
    const result = await evaluateRubricWithAnthropic(ex, "Hij draagt een jas want het is koud.");
    expect(result?.communicativeSuccess).toBe(false);
  }, 30_000);
});

// ─── Reading questions (B1 walk 2026-12-13) ─────────────────────────────────
// Real lesson questions and texts. Reading answers are judged on understanding:
// a right fragment or paraphrase passes, a wrong or half answer does not, and the
// feedback never talks about the grading rules ("short answers are fine here").

import { initialState } from "@/lib/data";

function readingQuestion(id: string): Exercise {
  const ex = initialState.exercises.find((e) => e.id === id)!;
  const passage = initialState.exercises.find((e) => e.lessonId === ex.lessonId && e.stepType === "input")!.passageText;
  return { ...ex, passageText: ex.passageText ?? passage };
}

const META = /short answers?|the (passage|text)'s (own )?words|instructions|quote the/i;

describe.skipIf(!hasApiKey)("grader — reading questions judge understanding", () => {
  const cases: [string, string, boolean, string][] = [
    ["lesson-a2-perfect-input", "Te voet.", true, "a right fragment is a complete answer"],
    ["lesson-a2-perfect-input", "Met de fiets.", false, "contradicts the text ('Nee, ik ben gelopen')"],
    ["lesson-b1-work-input", "Hij moet naar de tandarts.", true, "an inference from 'een afspraak bij de tandarts'"],
    ["lesson-b1-future-input", "Eerst wil ze ervaring opdoen.", false, "half of a two-part question"],
    ["lesson-b1-future-input", "Eerst ervaring opdoen en daarna een winkel openen.", true, "both parts"],
    ["lesson-b1-origins-comprehension_task", "Ze vindt dat je op meer dan één plek thuis kunt zijn.", true, "a paraphrase in the learner's own words"],
    ["lesson-b1-learning-comprehension_task", "Ze moest ook werken.", true, "a paraphrase of 'naast mijn werk'"],
    ["lesson-b1-health-comprehension_task", "Donderdag.", false, "the day being cancelled, not the preferred days"],
  ];

  it.each(cases)("%s: '%s' → %s (%s)", async (id, answer, expected) => {
    const result = await evaluateRubricWithAnthropic(readingQuestion(id), answer);
    expect(result?.communicativeSuccess).toBe(expected);
    expect(`${result?.hint ?? ""} ${result?.explanation ?? ""}`).not.toMatch(META);
  }, 60_000);
});

describe.skipIf(!hasApiKey)("grader — correct free writing is not sent back (persona walk 2026-12-13)", () => {
  const production = initialState.exercises.find((e) => e.lessonId === "lesson-b1-identity" && e.stepType === "production")!;
  const text = "Ik kom uit Engeland. Ik heb 18 jaar in Manchester gewoond. In 2019 ben ik naar Utrecht verhuisd, omdat mijn vriendin Nederlands is.";

  it("passes an inverted perfect ('In 2019 ben ik … verhuisd')", async () => {
    const result = await evaluateRubricWithAnthropic(production, text);
    expect(result?.communicativeSuccess).toBe(true);
    expect(result?.hint ?? "").not.toMatch(/check the auxiliary/i);
  }, 60_000);
});
