/**
 * Tests for parseRubricToolResponse — the function that converts a raw
 * Anthropic tool_use input block into a typed RubricEvaluation.
 *
 * These tests act as a contract: if the model (Haiku or any other) starts
 * returning the field in an unexpected shape, the parser should degrade
 * gracefully rather than crashing or silently producing wrong annotations.
 */

import { describe, it, expect } from "vitest";
import { parseRubricToolResponse } from "@/lib/providers/adapters/anthropic";

// ---------------------------------------------------------------------------
// Positive-hint guard — communicativeSuccess=false must not surface a
// positive hint (the bug seen in production: hint="Correct." but grade=false)
// ---------------------------------------------------------------------------

describe("parseRubricToolResponse — positive hint suppression", () => {
  const falseSuccessCases = ["Correct.", "Correct", "Good job!", "Well done", "Perfect answer", "Great!", "Nice work", "Excellent"];
  for (const hint of falseSuccessCases) {
    it(`suppresses hint "${hint}" when communicativeSuccess=false`, () => {
      const result = parseRubricToolResponse({
        correctnessScore: 0.5,
        communicativeSuccess: false,
        targetError: "verb_form",
        hint,
        explanation: "Used heeft instead of is for a movement verb.",
      });
      expect(result.hint).toBeUndefined();
      expect(result.communicativeSuccess).toBe(false);
    });
  }

  it("preserves a positive hint when communicativeSuccess=true", () => {
    const result = parseRubricToolResponse({
      correctnessScore: 1,
      communicativeSuccess: true,
      targetError: "none",
      hint: "Correct use of zijn.",
      explanation: "Perfect.",
    });
    expect(result.hint).toBe("Correct use of zijn.");
  });

  it("preserves a corrective hint when communicativeSuccess=false", () => {
    const result = parseRubricToolResponse({
      correctnessScore: 0.3,
      communicativeSuccess: false,
      targetError: "verb_form",
      hint: "Use zijn, not hebben.",
      explanation: "Movement verbs require zijn.",
    });
    expect(result.hint).toBe("Use zijn, not hebben.");
  });
});

// ---------------------------------------------------------------------------
// Baseline — well-formed response with errors
// ---------------------------------------------------------------------------

describe("parseRubricToolResponse — errors field", () => {
  it("returns structured errors when the model provides them", () => {
    const result = parseRubricToolResponse({
      correctnessScore: 0.85,
      communicativeSuccess: true,
      targetError: "spelling",
      hint: "Small spelling slip.",
      explanation: "Good use of opinion phrase, but 'vorzichtig' should be 'voorzichtig'.",
      errors: [{ error: "vorzichtig", correction: "voorzichtig" }],
    });

    expect(result.errors).toEqual([{ error: "vorzichtig", correction: "voorzichtig" }]);
    expect(result.correctnessScore).toBe(0.85);
    expect(result.communicativeSuccess).toBe(true);
    expect(result.targetError).toBe("spelling");
  });

  it("returns multiple errors when the model provides several", () => {
    const result = parseRubricToolResponse({
      correctnessScore: 0.6,
      communicativeSuccess: false,
      targetError: "spelling",
      hint: "Two spelling errors.",
      explanation: "Two errors found.",
      errors: [
        { error: "vorzichtig", correction: "voorzichtig" },
        { error: "freund", correction: "vriend" },
      ],
    });

    expect(result.errors).toHaveLength(2);
    expect(result.errors?.[0]).toEqual({ error: "vorzichtig", correction: "voorzichtig" });
    expect(result.errors?.[1]).toEqual({ error: "freund", correction: "vriend" });
  });

  it("preserves errors even when communicativeSuccess is true (minor errors annotated without penalising)", () => {
    // The grader is instructed to flag spelling errors in errors[] even when
    // it does not penalise them — annotation and scoring are independent.
    const result = parseRubricToolResponse({
      correctnessScore: 0.95,
      communicativeSuccess: true,
      targetError: "spelling",
      hint: "Nearly perfect.",
      explanation: "Good overall but 'vorzichtig' should be 'voorzichtig'.",
      errors: [{ error: "vorzichtig", correction: "voorzichtig" }],
    });

    expect(result.communicativeSuccess).toBe(true);
    expect(result.errors).toEqual([{ error: "vorzichtig", correction: "voorzichtig" }]);
  });

  it("trims whitespace from error and correction strings", () => {
    const result = parseRubricToolResponse({
      correctnessScore: 0.9,
      communicativeSuccess: true,
      targetError: "spelling",
      hint: "Trim test.",
      explanation: "Trim test.",
      errors: [{ error: "  vorzichtig  ", correction: "  voorzichtig  " }],
    });

    expect(result.errors?.[0]).toEqual({ error: "vorzichtig", correction: "voorzichtig" });
  });

  // ---------------------------------------------------------------------------
  // Graceful degradation — the model omits or mangles the errors field
  // ---------------------------------------------------------------------------

  it("returns undefined errors when the model omits the field (older Haiku behaviour)", () => {
    const result = parseRubricToolResponse({
      correctnessScore: 0.9,
      communicativeSuccess: true,
      targetError: "spelling",
      hint: "Minor error.",
      explanation: "'vorzichtig' should be 'voorzichtig'.",
      // no errors field
    });

    expect(result.errors).toBeUndefined();
  });

  it("returns undefined errors when the model returns an empty array", () => {
    const result = parseRubricToolResponse({
      correctnessScore: 1,
      communicativeSuccess: true,
      targetError: "none",
      hint: "Perfect.",
      explanation: "All correct.",
      errors: [],
    });

    expect(result.errors).toBeUndefined();
  });

  it("returns undefined errors when the model returns null instead of an array", () => {
    const result = parseRubricToolResponse({
      correctnessScore: 0.9,
      communicativeSuccess: true,
      targetError: "spelling",
      hint: "Error.",
      explanation: "Error.",
      errors: null,
    });

    expect(result.errors).toBeUndefined();
  });

  it("skips malformed entries (missing correction key) without throwing", () => {
    const result = parseRubricToolResponse({
      correctnessScore: 0.8,
      communicativeSuccess: true,
      targetError: "spelling",
      hint: "Partial.",
      explanation: "Partial.",
      errors: [
        { error: "vorzichtig" },           // missing correction
        { error: "freund", correction: "vriend" }, // valid
      ],
    });

    expect(result.errors).toHaveLength(1);
    expect(result.errors?.[0]).toEqual({ error: "freund", correction: "vriend" });
  });

  it("skips entries where error and correction are identical (hallucinated non-error)", () => {
    const result = parseRubricToolResponse({
      correctnessScore: 0.9,
      communicativeSuccess: true,
      targetError: "spelling",
      hint: "Watch spelling.",
      explanation: "Minor issues.",
      errors: [
        { error: "Goededag", correction: "Goededag" },
        { error: "koorts", correction: "koorts" },
        { error: "helaas", correction: "helaas " }, // trailing space — should also be caught after trim
      ],
    });
    expect(result.errors).toBeUndefined();
  });

  it("skips entries with empty strings after trimming", () => {
    const result = parseRubricToolResponse({
      correctnessScore: 0.8,
      communicativeSuccess: true,
      targetError: "spelling",
      hint: "Empty test.",
      explanation: "Empty test.",
      errors: [
        { error: "   ", correction: "voorzichtig" }, // empty after trim
        { error: "freund", correction: "vriend" },
      ],
    });

    expect(result.errors).toHaveLength(1);
    expect(result.errors?.[0].error).toBe("freund");
  });

  // ---------------------------------------------------------------------------
  // Other fields — ensure existing behaviour is preserved
  // ---------------------------------------------------------------------------

  it("clamps correctnessScore to [0, 1]", () => {
    expect(parseRubricToolResponse({ correctnessScore: 1.5, communicativeSuccess: true, targetError: "none", hint: "h", explanation: "e" }).correctnessScore).toBe(1);
    expect(parseRubricToolResponse({ correctnessScore: -0.2, communicativeSuccess: true, targetError: "none", hint: "h", explanation: "e" }).correctnessScore).toBe(0);
  });

  it("falls back to 'meaning' for an unrecognised targetError value", () => {
    const result = parseRubricToolResponse({
      correctnessScore: 0.5,
      communicativeSuccess: false,
      targetError: "unknown_future_error_type",
      hint: "h",
      explanation: "e",
    });
    expect(result.targetError).toBe("meaning");
  });

  it("returns gradingSource as 'anthropic' always", () => {
    const result = parseRubricToolResponse({ correctnessScore: 1, communicativeSuccess: true, targetError: "none", hint: "h", explanation: "e" });
    expect(result.gradingSource).toBe("anthropic");
  });

  it("strips trailing XML tag artifact from explanation", () => {
    const result = parseRubricToolResponse({
      correctnessScore: 0.9,
      communicativeSuccess: true,
      targetError: "spelling",
      hint: "Watch your spelling.",
      explanation: 'Good attempt despite this minor spelling error.">"',
    });
    expect(result.explanation).toBe("Good attempt despite this minor spelling error.");
  });
});

it("distinguishes an explicit rejection of all terms from an unreported assessment", () => {
  const grade = { correctnessScore: 0, communicativeSuccess: false, targetError: "meaning" };
  expect(parseRubricToolResponse({ ...grade, confirmedTerms: [] }).confirmedTerms).toEqual([]);
  expect(parseRubricToolResponse(grade).confirmedTerms).toBeUndefined();
});

describe("parseRubricToolResponse — drops non-corrections (sweep 2026-12-12)", () => {
  const base = { correctnessScore: 0.9, communicativeSuccess: true, targetError: "none" };
  it("drops a 'correction' that only adds punctuation", () => {
    const r = parseRubricToolResponse({ ...base, errors: [{ error: "Hij heeft een film gekeken", correction: "Hij heeft een film gekeken." }] });
    expect(r.errors).toBeUndefined();
  });
  it("drops a correction that carries commentary or alternatives instead of plain Dutch", () => {
    const r = parseRubricToolResponse({ ...base, errors: [
      { error: "Te voet.", correction: "Gelopen. / Hij is gelopen. (Te voet is correct but the passage uses 'gelopen'.)" },
      { error: "He walked", correction: "Hij is gelopen. (Or: Hij liep / Hij is gelopen.)" },
    ] });
    expect(r.errors).toBeUndefined();
  });
  it("keeps a real correction", () => {
    const r = parseRubricToolResponse({ ...base, errors: [{ error: "heb", correction: "ben" }] });
    expect(r.errors).toEqual([{ error: "heb", correction: "ben" }]);
  });
});
