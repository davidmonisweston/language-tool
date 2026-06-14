import { describe, it, expect } from "vitest";
import { computeOpenAiTranscriptionCost } from "@/lib/providers/pricing";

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
