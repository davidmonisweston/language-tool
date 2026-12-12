import { describe, it, expect } from "vitest";
import { getPrompt } from "./index";
import {
  CONVERSATION_GRADE_PROMPT_NAME,
  CONVERSATION_GRADE_PROMPT_VERSION,
} from "@/lib/providers/adapters/openai";

// Live-testing regressions (borrel scenario, 2026-12-12).
describe("conversation grader prompt", () => {
  const template = getPrompt(CONVERSATION_GRADE_PROMPT_NAME, "nl", CONVERSATION_GRADE_PROMPT_VERSION).template;

  it("tells the grader the tutor can be wrong, so copied errors still get corrected", () => {
    // The learner echoed the tutor's 'Hoe lang ben je hier al begonnen' and it went unflagged.
    expect(template).toMatch(/tutor/i);
    expect(template).toMatch(/copied|echo|repeat/i);
  });

  it("asks for each correction as the learner's words → the corrected form", () => {
    // 'slightly garbled word order with mijn nieuwe baan' gave no fix.
    expect(template).toMatch(/→/);
  });

  it("asks the grader to praise the learner's strongest sentence by quoting it", () => {
    expect(template).toMatch(/strongest/i);
  });

  it("does not 'fix' sentences that are already correct (it rewrote 'Ik ben hier al drie maanden')", () => {
    expect(template).toMatch(/already correct/i);
  });

  it("only blames the tutor when the tutor's own sentence was actually wrong", () => {
    expect(template).toMatch(/only if the tutor's own sentence/i);
  });

  it("names the rule behind each fix (it missed that wennen is not reflexive)", () => {
    expect(template).toMatch(/name the rule/i);
  });
});

import { RUBRIC_PROMPT_NAME, RUBRIC_PROMPT_VERSION } from "@/lib/providers/adapters/anthropic";

describe("rubric prompt: reading questions (sweep 2026-12-12)", () => {
  const template = getPrompt(RUBRIC_PROMPT_NAME, "nl", RUBRIC_PROMPT_VERSION).template;
  it("judges reading answers against the passage", () => {
    expect(template).toMatch(/passage/i);
  });
  it("says what the passage actually says when the answer contradicts it", () => {
    expect(template).toMatch(/what the passage actually says/i);
  });
});

describe("rubric prompt v5: reading answers are not 'corrected' when right (sweep 2026-12-12)", () => {
  const template = getPrompt(RUBRIC_PROMPT_NAME, "nl", RUBRIC_PROMPT_VERSION).template;
  it("accepts a right answer phrased differently from the passage", () => {
    expect(template).toMatch(/phrased differently from the passage is not an error/i);
  });
  it("accepts a right answer that is longer than the expected answer", () => {
    expect(template).toMatch(/longer than the expected answer/i);
  });
});
