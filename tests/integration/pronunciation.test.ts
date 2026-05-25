import { describe, it, expect, beforeAll } from "vitest";
import { makeWavBase64, makeWavFixture, assertValidWav } from "@/tests/fixtures/wav";
import { assessPronunciation } from "@/lib/providers/pronunciation";
import { mockPronunciationResult } from "@/lib/providers/adapters/mock";

beforeAll(() => {
  process.env.PROVIDER_MOCK = "true";
});

describe("WAV fixture helpers", () => {
  it("makeWavFixture returns a Buffer with correct RIFF header", () => {
    const buf = makeWavFixture();
    assertValidWav(buf);
  });

  it("produced buffer length matches header declaration", () => {
    const buf = makeWavFixture(440, 16_000, 500);
    const numSamples = Math.floor((16_000 * 500) / 1000);
    const dataBytes = numSamples * 2;
    expect(buf.length).toBe(44 + dataBytes);
  });

  it("makeWavBase64 returns a valid base64 string", () => {
    const b64 = makeWavBase64();
    expect(() => Buffer.from(b64, "base64")).not.toThrow();
    const decoded = Buffer.from(b64, "base64");
    assertValidWav(decoded);
  });

  it("supports different frequencies and durations", () => {
    const buf100ms = makeWavFixture(220, 16_000, 100);
    const buf1s = makeWavFixture(880, 44_100, 1000);
    assertValidWav(buf100ms);
    assertValidWav(buf1s);
  });

  it("generates distinct audio at different frequencies", () => {
    const a440 = makeWavFixture(440);
    const a880 = makeWavFixture(880);
    // Buffers should differ in PCM content despite same header layout
    expect(a440.equals(a880)).toBe(false);
  });
});

describe("assessPronunciation — mock mode", () => {
  it("returns ok:true in mock mode", async () => {
    const audio = makeWavBase64();
    const result = await assessPronunciation(audio, "Goedendag");
    expect(result.ok).toBe(true);
  });

  it("returns expected score shape", async () => {
    const audio = makeWavBase64();
    const result = await assessPronunciation(audio, "Goedendag");
    if (!result.ok) throw new Error("Expected ok");
    expect(result.result.scores).toMatchObject({
      accuracy: expect.any(Number),
      fluency: expect.any(Number),
      completeness: expect.any(Number),
      pronunciation: expect.any(Number),
    });
  });

  it("all scores are between 0 and 100", async () => {
    const audio = makeWavBase64();
    const result = await assessPronunciation(audio, "Tot ziens");
    if (!result.ok) throw new Error("Expected ok");
    const { accuracy, fluency, completeness, pronunciation } = result.result.scores;
    for (const score of [accuracy, fluency, completeness, pronunciation]) {
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(100);
    }
  });

  it("transcript matches reference text in mock mode", async () => {
    const referenceText = "Hoe gaat het met u";
    const audio = makeWavBase64();
    const result = await assessPronunciation(audio, referenceText);
    if (!result.ok) throw new Error("Expected ok");
    expect(result.result.transcript).toBe(referenceText);
  });

  it("word-level results are returned for each token", async () => {
    const referenceText = "Goedendag hoe gaat het";
    const audio = makeWavBase64();
    const result = await assessPronunciation(audio, referenceText);
    if (!result.ok) throw new Error("Expected ok");
    expect(result.result.words.length).toBe(4);
    for (const word of result.result.words) {
      expect(word).toHaveProperty("word");
      expect(word).toHaveProperty("accuracy");
      expect(word).toHaveProperty("errorType");
    }
  });

  it("strips punctuation from word tokens", async () => {
    const audio = makeWavBase64();
    const result = await assessPronunciation(audio, "Goedendag!");
    if (!result.ok) throw new Error("Expected ok");
    expect(result.result.words[0].word).toBe("goedendag");
  });
});

describe("mockPronunciationResult — unit checks", () => {
  it("returns ok:true", () => {
    expect(mockPronunciationResult("test").ok).toBe(true);
  });

  it("handles multi-word reference text", () => {
    const result = mockPronunciationResult("een twee drie");
    if (!result.ok) throw new Error("Expected ok");
    expect(result.result.words).toHaveLength(3);
  });

  it("handles single word", () => {
    const result = mockPronunciationResult("dag");
    if (!result.ok) throw new Error("Expected ok");
    expect(result.result.words).toHaveLength(1);
    expect(result.result.words[0].word).toBe("dag");
  });

  it("all word error types are 'None'", () => {
    const result = mockPronunciationResult("hallo wereld");
    if (!result.ok) throw new Error("Expected ok");
    for (const w of result.result.words) {
      expect(w.errorType).toBe("None");
    }
  });
});
