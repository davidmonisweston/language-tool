import { describe, it, expect } from "vitest";
import { normalize, transcriptSimilarity, scoreVariantAttempt } from "@/lib/logic";

describe("normalize", () => {
  it("strips punctuation and lowercases", () => {
    expect(normalize("Ik HEB, gekocht!")).toBe("ik heb gekocht");
  });
});

describe("scoreVariantAttempt — exact match", () => {
  it("returns correct for exact match", () => {
    const result = scoreVariantAttempt(
      "exercise-not-in-table",
      "ik heb gekocht",
      ["ik heb gekocht"],
      []
    );
    expect(result.correct).toBe(true);
  });
});

describe("scoreVariantAttempt — punctuation/case differences", () => {
  it("returns correct when input differs only in punctuation and case", () => {
    const result = scoreVariantAttempt(
      "exercise-not-in-table",
      "Ik heb gekocht.",
      ["ik heb gekocht"],
      ["ik heb gekocht"]
    );
    expect(result.correct).toBe(true);
  });
});

describe("scoreVariantAttempt — inserted word without REQUIRED_TERM_GROUPS", () => {
  it("returns incorrect for inserted word when exercise not in REQUIRED_TERM_GROUPS", () => {
    // For exercises NOT in REQUIRED_TERM_GROUPS, variant matching uses substring
    // inclusion of the full variant string. "ik heb nieuwe schoenen gekocht" does NOT
    // contain the substring "heb gekocht" (there are extra words between them),
    // so the answer is rejected. This documents the bug shape: learners who include
    // extra words between required tokens get rejected, but REQUIRED_TERM_GROUPS
    // exercises (test below) correctly allow intervening words.
    const result = scoreVariantAttempt(
      "exercise-not-in-table",
      "ik heb nieuwe schoenen gekocht",
      ["ik heb gekocht"],
      ["heb gekocht"]
    );
    expect(result.correct).toBe(false);
  });
});

describe("scoreVariantAttempt — REQUIRED_TERM_GROUPS", () => {
  it("returns correct when all required tokens are present (regression for lesson-a2-hebben-retrieval)", () => {
    const result = scoreVariantAttempt(
      "lesson-a2-hebben-retrieval",
      "ik heb nieuwe schoenen gekocht",
      ["ik heb gekocht"],
      []
    );
    expect(result.correct).toBe(true);
  });

  it("returns incorrect when one required token is missing", () => {
    const result = scoreVariantAttempt(
      "lesson-a2-hebben-retrieval",
      "ik heb schoenen",
      ["ik heb gekocht"],
      []
    );
    expect(result.correct).toBe(false);
    expect(result.reason).toMatch(/gekocht/i);
  });
});

// TODO: Add sequencer/SRS tests (startLesson, getDashboard, advanceLesson) once
// readState/writeState can be injected or mocked without hitting the filesystem.
