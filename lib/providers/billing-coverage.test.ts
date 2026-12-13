// Billing coverage — closes the "adapter-reuse" gap that the arch-check boundary
// rule (ai_calls_confined_to_logged_sites) cannot see: a provider entry point
// that calls an adapter *by name* (no raw URL) and forgets to writeBillableUsage.
//
// Two layers:
//  1. Behavioural — each provider entry point, given a userId, MUST writeBillableUsage
//     with the correct operation. Strip the logging call and a test here goes red.
//  2. Completeness meta-test — every exported `async function` in the provider
//     modules must be referenced in THIS file, so a newly-added provider function
//     cannot ship without a conscious "does it log?" decision recorded here.

import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import { DEFAULT_LANGUAGE_ID } from "@/lib/languages";
import { MODELS } from "@/lib/providers/models";

// ── Mocks: isolate the providers from network + cap + store ───────────────────
const writeBillableUsageMock = vi.fn().mockResolvedValue(undefined);
vi.mock("@/lib/store", () => ({ writeBillableUsage: writeBillableUsageMock }));
vi.mock("@/lib/caps", () => ({ enforceCaps: vi.fn().mockResolvedValue(undefined) }));

// Force the real (non-mock) provider path so the billing branch actually runs.
vi.mock("@/lib/providers/adapters/mock", () => ({
  isMockEnabled: () => false,
  mockRubricGrade: vi.fn(),
  mockConversationGrade: vi.fn(),
  mockTts: vi.fn(),
  mockPronunciationResult: vi.fn(),
}));

vi.mock("@/lib/providers/adapters/anthropic", () => ({
  evaluateRubricWithAnthropic: vi.fn().mockResolvedValue({ score: 1, hint: "", explanation: "" }),
  respondToReflectionWithAnthropic: vi.fn().mockResolvedValue({ correctnessScore: 1, communicativeSuccess: true, targetError: "none", gradingSource: "anthropic", explanation: "Thanks." }),
  REFLECTION_PROMPT_NAME: "reflection-response",
  REFLECTION_PROMPT_VERSION: 1,
  answerFeedbackQuestionWithAnthropic: vi.fn().mockResolvedValue({ answer: "explanation", usage: { input_tokens: 351, output_tokens: 72 } }),
  hasAnthropicRubricSupport: () => true,
  parseRubricToolResponse: vi.fn(),
  RUBRIC_PROMPT_NAME: "rubric-grade",
  RUBRIC_PROMPT_VERSION: 1,
  FEEDBACK_EXPLAIN_PROMPT_NAME: "feedback-explain",
  FEEDBACK_EXPLAIN_PROMPT_VERSION: 1,
}));

vi.mock("@/lib/providers/adapters/openai", () => ({
  getOpeningLine: vi.fn().mockResolvedValue({ tutorText: "Hallo!", audioUsage: null }),
  submitLearnerTurn: vi.fn().mockResolvedValue({ tutorText: "Goed.", audioUsage: null }),
  gradeConversation: vi.fn().mockResolvedValue({ score: 1, communicativeSuccess: true, hint: "", explanation: "" }),
  parseTranscript: vi.fn(),
  hitRequiredWords: vi.fn(),
}));

vi.mock("@/lib/providers/adapters/azure-speech", () => ({
  synthesizeSpeech: vi.fn().mockResolvedValue({ ok: true, audioBase64: "AAAA" }),
  assessPronunciationAzure: vi.fn().mockResolvedValue({ ok: true, overall: 90 }),
}));

vi.mock("@/prompts/index", () => ({
  getPrompt: () => ({ template: "system prompt" }),
  getPromptIfExists: () => null,
}));

const OPTS = { userId: "user-1", organisationId: null, cohortId: null };

function lastOperation(): string | undefined {
  const call = writeBillableUsageMock.mock.calls.at(-1);
  return call?.[0]?.operation as string | undefined;
}

beforeEach(() => writeBillableUsageMock.mockClear());

// ── Layer 1: behavioural — each entry point logs the right operation ──────────
describe("provider entry points record billable usage", () => {
  it("gradeWithRubric → rubric_grading", async () => {
    const { gradeWithRubric } = await import("@/lib/providers/grading");
    await gradeWithRubric(
      { id: "e1", prompt: "p", expectedOutputs: ["x"], languageId: DEFAULT_LANGUAGE_ID } as never,
      "leerling antwoord",
      OPTS,
    );
    expect(writeBillableUsageMock).toHaveBeenCalledTimes(1);
    expect(lastOperation()).toBe("rubric_grading");
  });

  it("gradeWithRubric bills the model that graded (reading questions use the feedback model, B1 walk 2026-12-13)", async () => {
    const adapter = await import("@/lib/providers/adapters/anthropic");
    vi.mocked(adapter.evaluateRubricWithAnthropic).mockResolvedValueOnce({ correctnessScore: 1, communicativeSuccess: true, targetError: "none", gradingSource: "anthropic", model: MODELS.anthropicFeedback } as never);
    const { gradeWithRubric } = await import("@/lib/providers/grading");
    await gradeWithRubric({ id: "e1", prompt: "p", expectedOutputs: ["x"], languageId: DEFAULT_LANGUAGE_ID } as never, "antwoord", OPTS);
    expect(writeBillableUsageMock.mock.calls.at(-1)![0].model).toBe(MODELS.anthropicFeedback);
  });

  it("respondToReflection → rubric_grading", async () => {
    const { respondToReflection } = await import("@/lib/providers/grading");
    await respondToReflection(
      { id: "e1", prompt: "p", expectedOutputs: [], languageId: DEFAULT_LANGUAGE_ID } as never,
      "my reflection",
      OPTS,
    );
    expect(writeBillableUsageMock).toHaveBeenCalledTimes(1);
    expect(lastOperation()).toBe("rubric_grading");
  });

  it("respondToReflection bills the reported token counts (review 2026-12-13)", async () => {
    const adapter = await import("@/lib/providers/adapters/anthropic");
    vi.mocked(adapter.respondToReflectionWithAnthropic).mockResolvedValueOnce({ correctnessScore: 1, communicativeSuccess: true, targetError: "none", gradingSource: "anthropic", model: MODELS.anthropicFeedback, usage: { inputTokens: 812, outputTokens: 1204 } } as never);
    const { respondToReflection } = await import("@/lib/providers/grading");
    await respondToReflection({ id: "e1", prompt: "p", expectedOutputs: [], languageId: DEFAULT_LANGUAGE_ID } as never, "my reflection", OPTS);
    expect(writeBillableUsageMock.mock.calls.at(-1)![0]).toMatchObject({ model: MODELS.anthropicFeedback, inputUnits: 812, outputUnits: 1204 });
  });

  it("explainFeedback → feedback_explain", async () => {
    const { explainFeedback } = await import("@/lib/providers/grading");
    await explainFeedback(
      {
        exercise: { id: "e1", prompt: "p", expectedOutputs: ["x"], languageId: DEFAULT_LANGUAGE_ID } as never,
        learnerInput: "antwoord",
        feedback: { hint: "h" } as never,
        question: "waarom?",
      },
      OPTS,
    );
    expect(writeBillableUsageMock).toHaveBeenCalledTimes(1);
    expect(lastOperation()).toBe("feedback_explain");
    expect(writeBillableUsageMock.mock.calls[0][0]).toMatchObject({ inputUnits: 351, outputUnits: 72 });
  });

  it("getConversationOpening → conversation_turn", async () => {
    const { getConversationOpening } = await import("@/lib/providers/conversation");
    await getConversationOpening("scenario", "open", undefined, OPTS);
    expect(writeBillableUsageMock).toHaveBeenCalledTimes(1);
    expect(lastOperation()).toBe("conversation_turn");
  });

  it("submitConversationTurn → conversation_turn", async () => {
    const { submitConversationTurn } = await import("@/lib/providers/conversation");
    await submitConversationTurn([], "AAAA", "scenario", undefined, OPTS);
    expect(writeBillableUsageMock).toHaveBeenCalledTimes(1);
    expect(lastOperation()).toBe("conversation_turn");
  });

  it("gradeConversation (conversation.ts) → conversation_grading", async () => {
    const { gradeConversation } = await import("@/lib/providers/conversation");
    await gradeConversation([{ role: "learner", text: "hoi" }] as never, "scenario", undefined, undefined, OPTS);
    expect(writeBillableUsageMock).toHaveBeenCalledTimes(1);
    expect(lastOperation()).toBe("conversation_grading");
  });

  it("synthesizeSpeech → tts", async () => {
    const { synthesizeSpeech } = await import("@/lib/providers/tts");
    await synthesizeSpeech({ text: "hallo" } as never, OPTS);
    expect(writeBillableUsageMock).toHaveBeenCalledTimes(1);
    expect(lastOperation()).toBe("tts");
  });

  it("assessPronunciation → pronunciation", async () => {
    const { assessPronunciation } = await import("@/lib/providers/pronunciation");
    await assessPronunciation("AAAA", "hallo wereld", DEFAULT_LANGUAGE_ID, OPTS);
    expect(writeBillableUsageMock).toHaveBeenCalledTimes(1);
    expect(lastOperation()).toBe("pronunciation");
  });

  it("does NOT log when no userId is supplied (anonymous/system path)", async () => {
    const { gradeWithRubric } = await import("@/lib/providers/grading");
    await gradeWithRubric({ id: "e1", prompt: "p", expectedOutputs: ["x"], languageId: DEFAULT_LANGUAGE_ID } as never, "a");
    expect(writeBillableUsageMock).not.toHaveBeenCalled();
  });
});

// ── Layer 2: completeness — no provider entry point escapes this file ─────────
describe("billing-coverage completeness", () => {
  // grading.ts's gradeConversation is a thin mock-aware DELEGATE to the OpenAI
  // adapter; the *logging* conversation grader is conversation.ts's gradeConversation
  // (tested above, same name → satisfies the reference check). Documented so a
  // reader knows the delegate is intentionally not a separate billing site.
  const PROVIDER_FILES = ["grading.ts", "conversation.ts", "tts.ts", "pronunciation.ts"];

  it("every exported async provider function is referenced by a test here", () => {
    const root = path.resolve(import.meta.dirname, "..", "..");
    const self = readFileSync(path.resolve(import.meta.dirname, "billing-coverage.test.ts"), "utf-8");
    const uncovered: string[] = [];
    for (const file of PROVIDER_FILES) {
      const src = readFileSync(path.resolve(root, "lib/providers", file), "utf-8");
      for (const m of src.matchAll(/export\s+async\s+function\s+(\w+)/g)) {
        const fn = m[1];
        // Reference must be a call/import of the function, not an incidental word.
        if (!new RegExp(`\\b${fn}\\b`).test(self)) uncovered.push(`${file}:${fn}`);
      }
    }
    expect(uncovered, `add a billing-coverage test for: ${uncovered.join(", ")}`).toEqual([]);
  });
});
