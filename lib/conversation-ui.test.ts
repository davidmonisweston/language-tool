import { describe, it, expect } from "vitest";
import { learnerStatusKey } from "./conversation-ui";

describe("learnerStatusKey", () => {
  it("shows nothing for the learner while the tutor is speaking (was 'Your turn' and 'Tutor speaking' at once)", () => {
    expect(learnerStatusKey({ tutorSpeaking: true, learnerSpeaking: false })).toBeNull();
  });
  it("shows 'listening' while the learner speaks", () => {
    expect(learnerStatusKey({ tutorSpeaking: false, learnerSpeaking: true })).toBe("listening");
  });
  it("shows 'your turn' when nobody is speaking", () => {
    expect(learnerStatusKey({ tutorSpeaking: false, learnerSpeaking: false })).toBe("yourTurn");
  });
});

import { limitFixes } from "./conversation-ui";

describe("limitFixes", () => {
  const ex = 'What you did well: "x" – good.\nFix: "a" → "A"; "b" → "B" (tutor too); "c" → "C"';
  it("keeps at most two fixes on the Fix line (grader returned three)", () => {
    expect(limitFixes(ex)).toBe('What you did well: "x" – good.\nFix: "a" → "A"; "b" → "B" (tutor too)');
  });
  it("leaves explanations with two or fewer fixes untouched", () => {
    const two = 'What you did well: ok\nFix: "a" → "A"; "b" → "B"';
    expect(limitFixes(two)).toBe(two);
  });
  it("leaves explanations without a Fix line untouched", () => {
    expect(limitFixes("What you did well: ok\nWhat to improve: x")).toBe("What you did well: ok\nWhat to improve: x");
  });
  it("does not split on semicolons inside a fix", () => {
    const inner = 'Fix: "a; b" → "A"';
    expect(limitFixes(inner)).toBe(inner);
  });
});
