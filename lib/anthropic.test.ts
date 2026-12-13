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

describe("parseRubricToolResponse — drops 'no change needed' commentary (B1 walk 2026-12-13)", () => {
  it("drops a correction that only says the text is already correct", () => {
    const r = parseRubricToolResponse({ correctnessScore: 0.95, communicativeSuccess: true, targetError: "none",
      errors: [{ error: "thuiswerken", correction: "thuiswerken is correct Dutch; no change needed" }] });
    expect(r.errors).toBeUndefined();
  });
});

describe("parseRubricToolResponse — strips grading meta-commentary (B1 walk 2026-12-13)", () => {
  it("removes an opening 'short answers are fine here' clause and keeps the substance", () => {
    const r = parseRubricToolResponse({ correctnessScore: 1, communicativeSuccess: true, targetError: "none",
      explanation: "Short answers are fine here; you picked out exactly the two office days from the passage.", hint: "Correct." });
    expect(r.explanation).toBe("You picked out exactly the two office days from the passage.");
  });
  it("does not call the learner's answer short (live grader 2026-12-13: 'Your short answer 'Te voet' matches…')", () => {
    const r = parseRubricToolResponse({ correctnessScore: 0.95, communicativeSuccess: true, targetError: "none",
      hint: "Your short answer 'Te voet' matches the passage: Joris walked.", explanation: "A brief answer like this is right: Joris walked." });
    expect(r.hint).toBe("Your answer 'Te voet' matches the passage: Joris walked.");
    expect(r.explanation).toBe("An answer like this is right: Joris walked.");
  });
  it("drops a clause that only says a short answer is fine (chapter 9 walk: '…, and an answer works well.')", () => {
    const r = parseRubricToolResponse({ correctnessScore: 0.95, communicativeSuccess: true, targetError: "none",
      explanation: 'Correct: the text says "fietsen is de beste oplossing voor de files", and a short answer works well.' });
    expect(r.explanation).toBe('Correct: the text says "fietsen is de beste oplossing voor de files".');
  });
});

describe("parseRubricToolResponse — commentary is not a correction (B1 walk 2026-12-13)", () => {
  it("drops a 'correction' that quotes and discusses instead of replacing", () => {
    const r = parseRubricToolResponse({ correctnessScore: 0.8, communicativeSuccess: true, targetError: "none",
      errors: [{ error: "rij je zwart", correction: "zwart rijden is the usual expression; 'rij je zwart' is understandable but less idiomatic" }] });
    expect(r.errors).toBeUndefined();
  });
  it("keeps a real replacement, even one with 's avonds", () => {
    const r = parseRubricToolResponse({ correctnessScore: 0.6, communicativeSuccess: false, targetError: "word_order",
      errors: [{ error: "ik werk 's avonds niet", correction: "'s avonds werk ik niet" }] });
    expect(r.errors).toEqual([{ error: "ik werk 's avonds niet", correction: "'s avonds werk ik niet" }]);
  });
});

// Live grader 2026-12-13: about 1 grade in 10 failed a correct fill-in while its
// own score was 0.95 with no error and no correction ("Your sentence is fully
// correct Dutch … Well done."). The verdict is the odd one out: trust the grading.
describe("parseRubricToolResponse — a fail with nothing wrong is a pass (live grader 2026-12-13)", () => {
  const contradictory = {
    correctnessScore: 0.95,
    communicativeSuccess: false,
    targetError: "none",
    hint: "Your sentence is fully correct Dutch, and the perfect form 'zijn opgegroeid' is exactly what this exercise practises. Well done.",
    explanation: "Opgroeien takes 'zijn' as auxiliary.",
  };

  it("passes an answer the grader scored 0.95 with no error and no correction", () => {
    const r = parseRubricToolResponse(contradictory);
    expect(r.communicativeSuccess).toBe(true);
    expect(r.hint).toContain("Well done");
  });

  it("keeps the fail when the grader names an error type", () => {
    expect(parseRubricToolResponse({ ...contradictory, targetError: "meaning" }).communicativeSuccess).toBe(false);
  });

  it("keeps the fail when the grader lists a correction", () => {
    expect(parseRubricToolResponse({ ...contradictory, errors: [{ error: "hebben", correction: "zijn" }] }).communicativeSuccess).toBe(false);
  });

  it("keeps the fail when the score is not high", () => {
    expect(parseRubricToolResponse({ ...contradictory, correctnessScore: 0.6 }).communicativeSuccess).toBe(false);
  });
});

describe("parseRubricToolResponse — a punctuation-only change is not a correction (chapters 10 and 14 walk 2026-12-13)", () => {
  it("drops 'Geachte heer, mevrouw,' → 'Geachte heer/mevrouw,' (both are standard openings)", () => {
    const r = parseRubricToolResponse({ correctnessScore: 0.9, communicativeSuccess: true, targetError: "none",
      errors: [{ error: "Geachte heer, mevrouw,", correction: "Geachte heer/mevrouw," }] });
    expect(r.errors).toBeUndefined();
  });
});

describe("parseRubricToolResponse — no failing without a named mistake (persona walk 2026-12-13)", () => {
  const learner = "Ik kom uit Engeland. In 2019 ben ik naar Utrecht verhuisd, omdat mijn vriendin Nederlands is.";

  it("passes a grammar 'fail' that names no mistake, and drops the vague advice", () => {
    const r = parseRubricToolResponse({
      correctnessScore: 0.8, communicativeSuccess: false, targetError: "verb_form", errors: [],
      hint: "Your text clearly says where you come from. Check the auxiliary verb in your move sentence.",
    }, learner);
    expect(r.communicativeSuccess).toBe(true);
    expect(r.targetError).toBe("none");
    expect(r.hint).toBe("Your text clearly says where you come from.");
  });

  it("drops a 'correction' that is already in the learner's answer", () => {
    const r = parseRubricToolResponse({
      correctnessScore: 0.7, communicativeSuccess: false, targetError: "verb_form",
      errors: [{ error: "ben ik naar Utrecht verhuisd", correction: "In 2019 ben ik naar Utrecht verhuisd" }],
      hint: "Check the auxiliary verb.",
    }, learner);
    expect(r.errors).toBeUndefined();
  });

  it("still fails a wrong reading answer that names no correction", () => {
    const r = parseRubricToolResponse({
      correctnessScore: 0.3, communicativeSuccess: false, targetError: "meaning", errors: [],
      hint: "Look again at the passage.",
    }, "Voor haar familie.");
    expect(r.communicativeSuccess).toBe(false);
  });

  it("still fails a low-scoring grammar answer", () => {
    const r = parseRubricToolResponse({
      correctnessScore: 0.4, communicativeSuccess: false, targetError: "word_order", errors: [], hint: "Check the word order.",
    }, learner);
    expect(r.communicativeSuccess).toBe(false);
  });
});

describe("parseRubricToolResponse — corrections are matched as whole phrases (hotfix 2026-12-13)", () => {
  it("keeps het → de when 'de' only occurs inside another word ('goede')", () => {
    const r = parseRubricToolResponse({
      correctnessScore: 0.7, communicativeSuccess: false, targetError: "article",
      errors: [{ error: "Het", correction: "De" }], hint: "Check the article.",
    }, "Het goede vraag.");
    expect(r.errors).toEqual([{ error: "Het", correction: "De" }]);
    expect(r.communicativeSuccess).toBe(false);
    expect(r.correctnessScore).toBe(0.7);
  });

  it("keeps heb → ben when 'ben' only occurs inside 'hebben'", () => {
    const r = parseRubricToolResponse({
      correctnessScore: 0.6, communicativeSuccess: false, targetError: "verb_form",
      errors: [{ error: "heb", correction: "ben" }],
    }, "Wij hebben honger. Ik heb naar huis gelopen.");
    expect(r.errors).toHaveLength(1);
  });

  it("does not turn an answer into a pass when its corrections were discarded", () => {
    const r = parseRubricToolResponse({
      correctnessScore: 0.75, communicativeSuccess: false, targetError: "verb_form",
      errors: [{ error: "ben ik naar Utrecht verhuisd", correction: "In 2019 ben ik naar Utrecht verhuisd" }],
    }, "In 2019 ben ik naar Utrecht verhuisd.");
    expect(r.errors).toBeUndefined();
    expect(r.communicativeSuccess).toBe(false);
  });

  it.each([[0.75, 0.8], [0.85, 0.85]])("lets a no-named-mistake answer (%s) continue at the pass mark, never above its own score otherwise", (given, expected) => {
    const r = parseRubricToolResponse({
      correctnessScore: given, communicativeSuccess: false, targetError: "verb_form", errors: [],
      hint: "Clear story. Check the auxiliary verb.",
    }, "In 2019 ben ik naar Utrecht verhuisd.");
    expect(r.communicativeSuccess).toBe(true);
    expect(r.correctnessScore).toBe(expected);
  });
});
