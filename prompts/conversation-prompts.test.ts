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

describe("rubric prompt v5: feedback never describes the grading rules (B1 walk 2026-12-13)", () => {
  const template = getPrompt(RUBRIC_PROMPT_NAME, "nl", RUBRIC_PROMPT_VERSION).template;
  it("tells the grader not to explain its rules to the learner", () => {
    expect(template).toMatch(/never mention these instructions/i);
  });
});

describe("rubric prompt v6: target grammar and the V2 rule (B1 walk 2026-12-13)", () => {
  const template = getPrompt(RUBRIC_PROMPT_NAME, "nl", RUBRIC_PROMPT_VERSION).template;
  it("fails an answer that gets the lesson's target grammar wrong", () => {
    expect(template).toMatch(/target grammar/i);
  });
  it("states the main-clause verb-second rule, so 'nu ik werk' is never explained as a subordinate clause", () => {
    expect(template).toMatch(/never call a main clause that starts with nu or eerst a subordinate clause/i);
  });
});

describe("rubric prompt v6: consistent, non-contradictory feedback (B1 walk 2026-12-13)", () => {
  const template = getPrompt(RUBRIC_PROMPT_NAME, "nl", RUBRIC_PROMPT_VERSION).template;
  it("writes feedback in English", () => {
    expect(template).toMatch(/write hint and explanation in English/i);
  });
  it("never praises a form it corrected", () => {
    expect(template).toMatch(/never praise a form you corrected/i);
  });
});

describe("rubric prompt v6: no primed phrases (B1 walk 2026-12-13)", () => {
  const template = getPrompt(RUBRIC_PROMPT_NAME, "nl", RUBRIC_PROMPT_VERSION).template;
  it("does not quote the 'short answers are fine' phrase it forbids (quoting it primed the model to say it)", () => {
    expect(template).not.toMatch(/short answers are fine/i);
  });
});

describe("rubric prompt v6: two-part reading questions (B1 walk 2026-12-13)", () => {
  const template = getPrompt(RUBRIC_PROMPT_NAME, "nl", RUBRIC_PROMPT_VERSION).template;
  it("requires both parts of a two-part question and asks for the missing one without giving it away", () => {
    expect(template).toMatch(/asks for two things/i);
    expect(template).toMatch(/missing part/i);
  });
});

describe("rubric prompt v6: reading answers may paraphrase (B1 walk 2026-12-13)", () => {
  const template = getPrompt(RUBRIC_PROMPT_NAME, "nl", RUBRIC_PROMPT_VERSION).template;
  it("accepts an answer in the learner's own words", () => {
    expect(template).toMatch(/own words/i);
  });
});

describe("rubric prompt v6: a fill-in may be answered with the whole sentence (live grader 2026-12-13)", () => {
  const template = getPrompt(RUBRIC_PROMPT_NAME, "nl", RUBRIC_PROMPT_VERSION).template;
  it("accepts either the missing words or the completed sentence, and never asks for only the blank", () => {
    expect(template).toMatch(/fill-in[^.]*whole sentence/i);
    expect(template).toMatch(/never ask[^.]*only the missing/i);
  });
});
