// Which model grades which step (B1 walk 2026-12-13). The grading model read
// reading questions too literally ("naar de tandarts" did not count as an
// answer to "waarom thuis?"), so reading questions go to the feedback model
// first, with the grading model as the fallback.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { evaluateRubricWithAnthropic } from "@/lib/providers/adapters/anthropic";
import { MODELS } from "@/lib/providers/models";
import type { Exercise } from "@/lib/types";

const toolReply = (ok: boolean) => ({
  content: [{ type: "tool_use", name: "submit_rubric_grade", input: { communicativeSuccess: ok, correctnessScore: ok ? 0.9 : 0.4, targetError: "none", hint: ok ? "Goed." : "Probeer het nog eens.", explanation: "x" } }],
});

function exercise(partial: Partial<Exercise>): Exercise {
  return { id: "t", lessonId: "t", stepType: "controlled_practice", scoringMode: "rubric", prompt: "Vul in.", expectedOutputs: ["x"], allowedVariants: [], targetItemIds: [], ...partial } as Exercise;
}

let calls: { model: string; tool_choice: { type: string } }[];
let replies: unknown[];

beforeEach(() => {
  vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
  calls = [];
  replies = [];
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: { body: string }) => {
    calls.push(JSON.parse(init.body));
    return new Response(JSON.stringify(replies.shift() ?? toolReply(true)), { status: 200 });
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("rubric routing: reading questions use the feedback model", () => {
  it("a comprehension question with a passage goes to the feedback model, without a forced tool call", async () => {
    await evaluateRubricWithAnthropic(exercise({ stepType: "comprehension_task", passageText: "Ik ga naar de tandarts." }), "naar de tandarts");
    expect(calls).toHaveLength(1);
    expect(calls[0].model).toBe(MODELS.anthropicFeedback);
    expect(calls[0].tool_choice.type).toBe("auto");
  });

  it("reports which model graded, so usage is billed at the right price", async () => {
    const reading = await evaluateRubricWithAnthropic(exercise({ stepType: "comprehension_task", passageText: "Tekst." }), "a");
    const practice = await evaluateRubricWithAnthropic(exercise({ stepType: "controlled_practice" }), "b");
    expect(reading?.model).toBe(MODELS.anthropicFeedback);
    expect(practice?.model).toBe(MODELS.anthropicGrading);
  });

  it("falls back to the grading model when the feedback model returns no tool call", async () => {
    replies = [{ content: [{ type: "text", text: "thinking out loud" }] }, toolReply(true)];
    const r = await evaluateRubricWithAnthropic(exercise({ stepType: "input", passageText: "Tekst." }), "antwoord");
    expect(calls.map((c) => c.model)).toEqual([MODELS.anthropicFeedback, MODELS.anthropicGrading]);
    expect(r?.communicativeSuccess).toBe(true);
  });

  it("other steps stay on the grading model with a forced tool call", async () => {
    await evaluateRubricWithAnthropic(exercise({ stepType: "controlled_practice" }), "Ik ben opgegroeid.");
    expect(calls).toHaveLength(1);
    expect(calls[0].model).toBe(MODELS.anthropicGrading);
    expect(calls[0].tool_choice.type).toBe("tool");
  });
});
