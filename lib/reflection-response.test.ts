import { describe, it, expect } from "vitest";
import { parseReflectionToolResponse, REFLECTION_PROMPT_NAME, REFLECTION_PROMPT_VERSION } from "@/lib/providers/adapters/anthropic";
import { getPrompt } from "@/prompts";

// Live test 2026-12-12: the reflection ("any answer counts") was graded like a
// Dutch answer, got "Try again", was told its wrong belief was "partly right",
// and was asked a question it could not answer.

const learner = "Ik wen aan is the most natural. Although I thought it was reflexive.";

describe("parseReflectionToolResponse", () => {
  it("never scores or fails a reflection", () => {
    const r = parseReflectionToolResponse({ acknowledgement: "Thanks — good choice." }, learner);
    expect(r.correctnessScore).toBe(1);
    expect(r.communicativeSuccess).toBe(true);
    expect(r.targetError).toBe("none");
    expect(r.explanation).toBe("Thanks — good choice.");
  });

  it("keeps one correction quoted from the learner's text, as an annotation and a note", () => {
    const r = parseReflectionToolResponse(
      { acknowledgement: "Good pick.", correction: { said: "Ik wen aan", better: "Ik wen eraan", rule: "no object after aan → eraan" } },
      learner
    );
    expect(r.errors).toEqual([{ error: "Ik wen aan", correction: "Ik wen eraan" }]);
    expect(r.correctionNote).toBe("“Ik wen aan” → “Ik wen eraan” (no object after aan → eraan)");
  });

  it("drops a correction of words the learner did not write", () => {
    const r = parseReflectionToolResponse(
      { acknowledgement: "x", correction: { said: "zich wennen", better: "wennen", rule: "r" } },
      learner
    );
    expect(r.errors).toBeUndefined();
    expect(r.correctionNote).toBeUndefined();
  });

  it("strips a trailing question back to the learner (they cannot reply)", () => {
    const r = parseReflectionToolResponse(
      { acknowledgement: "Nice awareness of a useful phrase. Which other phrase felt natural to you?" },
      learner
    );
    expect(r.explanation).toBe("Nice awareness of a useful phrase.");
  });

  it("falls back to a plain thank-you when the reply is empty", () => {
    expect(parseReflectionToolResponse({}, learner).explanation).toMatch(/thanks/i);
  });
});

describe("reflection prompt", () => {
  const template = getPrompt(REFLECTION_PROMPT_NAME, "nl", REFLECTION_PROMPT_VERSION).template;
  it("forbids asking the learner a question", () => {
    expect(template).toMatch(/never ask/i);
  });
  it("forbids calling a wrong belief 'partly right'", () => {
    expect(template).toMatch(/partly right/i);
  });
  it("does not grade the reflection", () => {
    expect(template).toMatch(/never grade/i);
  });
});

describe("parseReflectionToolResponse — stray closing quote (B1 walk 2026-12-13)", () => {
  it("drops an unmatched quote mark the model leaves at the end", () => {
    const r = parseReflectionToolResponse({ acknowledgement: "Thank you, and your Dutch sentence is clear and correct.\"" }, learner);
    expect(r.explanation).toBe("Thank you, and your Dutch sentence is clear and correct.");
  });
  it("keeps a quote that closes a quotation", () => {
    const r = parseReflectionToolResponse({ acknowledgement: "You wrote \"kunt u\"" }, learner);
    expect(r.explanation).toBe("You wrote \"kunt u\"");
  });
});

describe("parseReflectionToolResponse — a quoted Dutch question is not a question to the learner (chapter 10 walk 2026-12-13)", () => {
  it("keeps a sentence that quotes a question, and still drops a real question", () => {
    const r = parseReflectionToolResponse({
      acknowledgement: 'Thanks for sharing this. With "meenemen", "mee" goes at the end, as in "Neem uw paspoort mee." Adding "u", as in "Neemt u uw paspoort mee?", sounds a bit more polite. What else did you notice?',
    }, "Ik heb de formele gebiedende wijs geoefend.");
    expect(r.explanation).toBe('Thanks for sharing this. With "meenemen", "mee" goes at the end, as in "Neem uw paspoort mee." Adding "u", as in "Neemt u uw paspoort mee?", sounds a bit more polite.');
  });
});
