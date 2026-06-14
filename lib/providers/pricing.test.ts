import { describe, it, expect } from "vitest";
import { computeOpenAiTranscriptionCost, computeOpenAiRealtimeCost } from "@/lib/providers/pricing";
import { MODELS } from "@/lib/providers/models";

describe("computeOpenAiTranscriptionCost", () => {
  it("is zero for zero or negative seconds (clamped), positive otherwise", () => {
    expect(computeOpenAiTranscriptionCost(0)).toBe(0);
    expect(computeOpenAiTranscriptionCost(-30)).toBe(0);
    expect(computeOpenAiTranscriptionCost(60)).toBeGreaterThan(0);
  });

  it("scales monotonically with audio duration", () => {
    expect(computeOpenAiTranscriptionCost(120)).toBeGreaterThan(computeOpenAiTranscriptionCost(60));
  });
});

describe("computeOpenAiRealtimeCost (reconciliation)", () => {
  const M = MODELS.openaiRealtime;
  const ZERO = { inputTextTokens: 0, inputAudioTokens: 0, outputTextTokens: 0, outputAudioTokens: 0 };
  const usage = { inputTextTokens: 1000, inputAudioTokens: 2000, outputTextTokens: 500, outputAudioTokens: 4000 };

  it("sums input and output token counts across modalities", () => {
    const r = computeOpenAiRealtimeCost(usage, M);
    expect(r.inputTokens).toBe(3000);
    expect(r.outputTokens).toBe(4500);
  });

  it("is zero for zero usage and positive otherwise", () => {
    expect(computeOpenAiRealtimeCost(ZERO, M).costEstimateGbp).toBe(0);
    expect(computeOpenAiRealtimeCost(usage, M).costEstimateGbp).toBeGreaterThan(0);
  });

  it("cost rises with each modality's token count (no modality is free)", () => {
    for (const k of ["inputTextTokens", "inputAudioTokens", "outputTextTokens", "outputAudioTokens"] as const) {
      const cost = computeOpenAiRealtimeCost({ ...ZERO, [k]: 1000 }, M).costEstimateGbp;
      expect(cost, `${k} should be billed`).toBeGreaterThan(0);
    }
  });

  it("unknown model falls back to default pricing rather than zero", () => {
    expect(computeOpenAiRealtimeCost(usage, "no-such-realtime-model").costEstimateGbp).toBeGreaterThan(0);
  });
});
