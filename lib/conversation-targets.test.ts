import { describe, it, expect } from "vitest";
import { getConversationTargetPhrases } from "@/lib/conversation-targets";
import { languageItems } from "@/lib/data";

// ---------------------------------------------------------------------------
// Phase 2.6 — getConversationTargetPhrases
// ---------------------------------------------------------------------------

describe("getConversationTargetPhrases — basic behavior", () => {
  it("returns [] for empty itemIds array", () => {
    expect(getConversationTargetPhrases([])).toEqual([]);
  });

  it("returns [] for unknown item IDs (filtered out as empty strings)", () => {
    expect(getConversationTargetPhrases(["does-not-exist", "also-unknown"])).toEqual([]);
  });

  it("deduplicates repeated item IDs", () => {
    const firstItem = languageItems[0];
    if (!firstItem) return; // skip if no items
    const result = getConversationTargetPhrases([firstItem.id, firstItem.id, firstItem.id]);
    expect(result).toHaveLength(1);
  });

  it("strips trailing punctuation (.!?) from item text", () => {
    const itemsWithPunct = languageItems.filter((item) => /[.!?]$/.test(item.text));
    if (itemsWithPunct.length === 0) return; // skip if no such items in current data
    const result = getConversationTargetPhrases([itemsWithPunct[0].id]);
    expect(result[0]).not.toMatch(/[.!?]$/);
  });

  it("returns phrases from known item IDs", () => {
    const firstItem = languageItems[0];
    if (!firstItem) return;
    const result = getConversationTargetPhrases([firstItem.id]);
    expect(result).toHaveLength(1);
    // Result should be the item's text with trailing punctuation stripped
    const expected = firstItem.text.replace(/[.!?]+$/u, "").trim();
    expect(result[0]).toBe(expected);
  });
});

// ── Live-testing regressions (borrel scenario, 2026-12-12) ──────────────────
import {
  buildRealtimeInstructions,
  tutorLevelForBand,
  REALTIME_INSTRUCTIONS_PROMPT_NAME,
  REALTIME_INSTRUCTIONS_PROMPT_VERSION,
} from "./conversation-targets";
import { getPrompt } from "@/prompts";

describe("buildRealtimeInstructions", () => {
  const template = getPrompt(REALTIME_INSTRUCTIONS_PROMPT_NAME, "nl", REALTIME_INSTRUCTIONS_PROMPT_VERSION).template;
  const build = (band: Parameters<typeof tutorLevelForBand>[0]) =>
    buildRealtimeInstructions(template, {
      scenario: "A work borrel with a colleague.",
      turns: 4,
      targetVocabulary: ["wennen aan", "het bevalt me"],
      knownLemmas: ["werk"],
      level: tutorLevelForBand(band),
    });

  it("pitches a B1 lesson above A1–A2 (tutor was capped at A1–A2 for every lesson)", () => {
    const out = build("B1 Bridge");
    expect(out).not.toContain("A1–A2 level");
    expect(out).toContain("A2–B1");
  });

  it("tells the tutor to use each target phrase at most once (it repeated wennen/bevallen every turn)", () => {
    expect(build("B1 Bridge")).toMatch(/at most once/i);
  });

  it("requires grammatical, idiomatic Dutch from the tutor (it said 'Hoe lang ben je hier al begonnen?')", () => {
    expect(build("B1 Bridge")).toMatch(/grammatical/i);
  });

  it("never asks for information the learner already gave (asked when they started after 'drie maanden')", () => {
    expect(build("B1 Bridge")).toMatch(/already told you/i);
  });

  it("invites more after a very short answer", () => {
    expect(build("B1 Bridge")).toMatch(/very short answer/i);
  });

  it("asks for a natural Netherlands Dutch accent (partner found the pronunciation odd)", () => {
    expect(build("B1 Bridge")).toMatch(/Netherlands Dutch accent/i);
  });

  it("leaves no unfilled placeholders", () => {
    expect(build("Intro")).not.toMatch(/\{[a-zA-Z]+\}/);
  });
});
