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
