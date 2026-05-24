import { describe, it, expect } from "vitest";
import { recallTarget } from "@/lib/display";
import type { LanguageItem } from "@/lib/types";

function item(id: string, text: string): LanguageItem {
  return { id, text, translation: "", lemma: text, pos: "noun", cefr: "A1", source: "custom", tags: [], introducedAt: "test", notes: "" };
}

const ITEMS: LanguageItem[] = [
  item("item-a", "appel"),
  item("item-b", "banaan"),
  item("item-c", "citroen"),
  item("item-d", "dadel"),
];

describe("recallTarget", () => {
  it("returns null for empty ids", () => {
    expect(recallTarget([], ITEMS)).toBeNull();
  });

  it("returns null for ids with no matching items", () => {
    expect(recallTarget(["item-z"], ITEMS)).toBeNull();
  });

  it("returns single item text", () => {
    expect(recallTarget(["item-a"], ITEMS)).toBe("appel");
  });

  it("returns both items joined with and for 2 items", () => {
    expect(recallTarget(["item-a", "item-b"], ITEMS)).toBe("appel and banaan");
  });

  it("returns all three items for 3 items", () => {
    expect(recallTarget(["item-a", "item-b", "item-c"], ITEMS)).toBe("appel, banaan, and citroen");
  });

  it("returns null for 4+ items — avoids showing misleading first item", () => {
    expect(recallTarget(["item-a", "item-b", "item-c", "item-d"], ITEMS)).toBeNull();
  });

  it("ignores ids not found in items list", () => {
    expect(recallTarget(["item-a", "item-z"], ITEMS)).toBe("appel");
  });
});
