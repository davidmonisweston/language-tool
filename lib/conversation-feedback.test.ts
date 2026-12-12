import { describe, it, expect } from "vitest";
import { normaliseConversationFeedback, explanationFromDetail } from "./conversation-feedback";

const learner = [
  "Ja, ik ben hier al drie maanden en ik wen me aan alles volgens mij",
  "Ja, iedereen is heel gezellig, heel vriendelijk, ze werken heel hard",
  "Ik ben hier al drie maanden.",
  "Ja, ik denk het wel.",
];
const wennen = { said: "ik wen me aan alles", better: "ik wen aan alles", rule: "wennen is not reflexive: drop \"me\"" };

describe("normaliseConversationFeedback", () => {
  it("keeps a real fix quoted from the learner", () => {
    const d = normaliseConversationFeedback({ fixes: [wennen] }, learner);
    expect(d.fixes).toEqual([wennen]);
  });

  it("drops a 'fix' that changes nothing (grader padded with 'is fine, but…')", () => {
    const d = normaliseConversationFeedback({ fixes: [wennen, { said: "Ja, ik denk het wel.", better: "ja ik denk het wel", rule: "fine" }] }, learner);
    expect(d.fixes).toEqual([wennen]);
  });

  it("drops a fix whose 'said' is not something the learner said (e.g. the tutor's line)", () => {
    const d = normaliseConversationFeedback({ fixes: [{ said: "Bevalt het werk zelf je ook?", better: "Bevalt het werk zelf ook?", rule: "word order" }] }, learner);
    expect(d.fixes).toEqual([]);
  });

  it("caps fixes at two and drops duplicates", () => {
    const f = (s: string) => ({ said: s, better: s + " x", rule: "r" });
    const d = normaliseConversationFeedback({ fixes: [f("drie maanden"), f("drie maanden"), f("heel gezellig"), f("heel hard")] }, learner);
    expect(d.fixes.map((x) => x.said)).toEqual(["drie maanden", "heel gezellig"]);
  });

  it("drops praise for a sentence that one of the fixes corrects (it praised the erroneous sentence)", () => {
    const d = normaliseConversationFeedback(
      { strength: { quote: "Ik ben hier al drie maanden en ik wen me aan alles", why: "connects ideas" }, fixes: [wennen] },
      learner
    );
    expect(d.strength).toBeUndefined();
  });

  it("keeps praise for an error-free learner sentence", () => {
    const strength = { quote: "iedereen is heel gezellig, heel vriendelijk", why: "vivid" };
    expect(normaliseConversationFeedback({ strength, fixes: [wennen] }, learner).strength).toEqual(strength);
  });

  it("drops praise quoting something the learner never said", () => {
    expect(normaliseConversationFeedback({ strength: { quote: "Het werk bevalt me goed", why: "x" } }, learner).strength).toBeUndefined();
  });

  it("tolerates junk input", () => {
    expect(normaliseConversationFeedback({ fixes: "nope" as never, strength: 3 as never }, learner)).toEqual({ fixes: [] });
  });

  it("keeps a stretch suggestion as its own field", () => {
    expect(normaliseConversationFeedback({ stretch: "  Say why you like the work.  " }, learner).stretch).toBe("Say why you like the work.");
  });
});

describe("explanationFromDetail", () => {
  it("renders the legacy two-line explanation", () => {
    const text = explanationFromDetail({ strength: { quote: "q", why: "w" }, fixes: [wennen] });
    expect(text).toBe('What you did well: "q" – w\nFix: "ik wen me aan alles" → "ik wen aan alles" (wennen is not reflexive: drop "me")');
  });
  it("says nothing major when there are no fixes", () => {
    expect(explanationFromDetail({ fixes: [] })).toBe("Fix: nothing major — keep it up.");
  });
});

import { cleanCorrectionNote } from "./conversation-feedback";

describe("cleanCorrectionNote", () => {
  const fixes = [{ said: "ik wen me aan alles", better: "ik wen aan alles", rule: "r" }];
  it("drops trailing English explanation (grader appended 'This keeps the subject first…')", () => {
    expect(cleanCorrectionNote("Mijn nieuwe baan bevalt me goed, en ik wen aan alles. This keeps the subject first and uses wennen aan.", []))
      .toBe("Mijn nieuwe baan bevalt me goed, en ik wen aan alles.");
  });
  it("drops an English 'Say it this way: …' tail", () => {
    expect(cleanCorrectionNote('Ik ben hier al drie maanden, en ik wen aan alles. Say it this way: "Ik ben hier al drie maanden."', []))
      .toBe("Ik ben hier al drie maanden, en ik wen aan alles.");
  });
  it("drops the note when it only repeats a fix", () => {
    expect(cleanCorrectionNote("Ik wen aan alles.", fixes)).toBeUndefined();
  });
  it("keeps a Dutch note that adds something", () => {
    expect(cleanCorrectionNote("Mijn nieuwe baan bevalt me goed en ik wen aan alles.", fixes)).toBe("Mijn nieuwe baan bevalt me goed en ik wen aan alles.");
  });
  it("returns undefined for empty input", () => {
    expect(cleanCorrectionNote(undefined, [])).toBeUndefined();
  });
});

import { formatTermList } from "./conversation-feedback";

describe("missing required words in conversation feedback (sweep 2026-12-12)", () => {
  it("lists them explicitly in the text explanation", () => {
    expect(explanationFromDetail({ fixes: [], missingRequired: ["gegaan"] })).toContain("This conversation asked you to use “gegaan”");
  });
  it("formats one, two and three terms", () => {
    expect(formatTermList(["gegaan"])).toBe("“gegaan”");
    expect(formatTermList(["ben", "gegaan"])).toBe("“ben” and “gegaan”");
    expect(formatTermList(["a", "b", "c"])).toBe("“a”, “b” and “c”");
  });
});
