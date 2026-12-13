import { describe, expect, it } from "vitest";
import { buildFeedbackCard } from "./feedback-card";
import type { DetectedIssue } from "@/lib/diagnostics/types";

const issue = (over: Partial<DetectedIssue>): DetectedIssue => ({
  errorTag: "word_order", skillId: "nl.grammar.word_order.inversion", confidence: 0.85, severity: "medium",
  communicativeImpact: "low", source: "deterministic", ...over,
});

describe("buildFeedbackCard: one card from the AI's corrections and the mistake library", () => {
  it("shows the AI's corrections as said → better", () => {
    const card = buildFeedbackCard({ retryRequested: true, edits: [{ said: "heb gefietst", better: "ben gefietst" }], focus: [] });
    expect(card.fixes).toEqual([{ said: "heb gefietst", better: "ben gefietst", required: true }]);
    expect(card.primary).toBe("revise");
  });

  it("names the rule and the repeat count when the library recognises the same mistake", () => {
    const card = buildFeedbackCard({
      retryRequested: true,
      edits: [{ said: "Gisteren ik ben", better: "Gisteren ben ik" }],
      focus: [issue({ matchedText: "Gisteren ik ben", label: "Verb second after a time word", timesSeenBefore: 2 })],
    });
    expect(card.fixes).toEqual([{ said: "Gisteren ik ben", better: "Gisteren ben ik", rule: "Verb second after a time word", seenBefore: 2, required: true }]);
  });

  it("does not show the library's version of a mistake the AI already corrected", () => {
    const card = buildFeedbackCard({
      retryRequested: true,
      edits: [{ said: "ik heb naar huis gegaan", better: "ik ben naar huis gegaan" }],
      focus: [issue({ matchedText: "heb naar huis gegaan", label: "zijn with movement" })],
    });
    expect(card.fixes).toHaveLength(1);
    expect(card.fixes[0].rule).toBe("zijn with movement");
  });

  it("shows at most two fixes, repeated mistakes first, and counts the rest", () => {
    const card = buildFeedbackCard({
      retryRequested: true,
      edits: [
        { said: "twee broer", better: "twee broers" },
        { said: "werk in", better: "werkt op" },
        { said: "Daarna ik ga", better: "Daarna ga ik" },
      ],
      focus: [issue({ matchedText: "Daarna ik ga", label: "Verb second", timesSeenBefore: 3 })],
    });
    expect(card.fixes.map((f) => f.said)).toEqual(["Daarna ik ga", "twee broer"]);
    expect(card.moreCount).toBe(1);
  });

  it("marks fixes on a passed answer as optional, with Continue as the main action", () => {
    const card = buildFeedbackCard({ retryRequested: false, edits: [{ said: "veel werken", better: "hard werken" }], focus: [] });
    expect(card.fixes[0].required).toBe(false);
    expect(card.primary).toBe("continue");
  });

  it("falls back to the library when the AI named nothing", () => {
    const card = buildFeedbackCard({
      retryRequested: true, edits: [],
      focus: [issue({ matchedText: "omdat ik heb", label: "Verb last after omdat", suggestedCorrection: "Put the verb at the end." })],
    });
    expect(card.fixes).toEqual([{ said: "omdat ik heb", rule: "Verb last after omdat", tip: "Put the verb at the end.", required: true }]);
  });

  it("adds mistakes the library caught and the AI missed, after the AI's own (walk 2026-12-13)", () => {
    const card = buildFeedbackCard({
      retryRequested: true,
      edits: [{ said: "Gisteren ik ben", better: "Gisteren ben ik" }],
      focus: [
        issue({ matchedText: "Gisteren ik ben", label: "Verb second after a time word" }),
        issue({ matchedText: "woon hier voor vijf jaar", label: "al … jaar for how long", suggestedCorrection: "Use al + duration." }),
      ],
    });
    expect(card.fixes.map((f) => f.said)).toEqual(["Gisteren ik ben", "woon hier voor vijf jaar"]);
    expect(card.fixes[1]).toMatchObject({ rule: "al … jaar for how long", tip: "Use al + duration." });
  });

  it("ignores edits that change nothing", () => {
    const card = buildFeedbackCard({ retryRequested: false, edits: [{ said: "Ik woon", better: "ik woon" }], focus: [] });
    expect(card.fixes).toEqual([]);
  });
});
