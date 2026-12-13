import { describe, it, expect } from "vitest";
import { addedLetters, recallTarget } from "@/lib/display";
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

describe("addedLetters", () => {
  it("distinguishes a missing u from a missing u and final e", () => {
    expect(addedLetters("niewe", "nieuwe")).toEqual([3]);
    expect(addedLetters("niew", "nieuwe")).toEqual([3, 5]);
    expect(addedLetters("nieuw", "nieuwe")).toEqual([5]);
  });

  it("leaves replacements and whole phrases intact", () => {
    expect(addedLetters("went", "wend")).toEqual([]);
    expect(addedLetters("ik vind", "ik vind het")).toEqual([]);
  });
});

import { displayTerm } from "@/lib/display";

describe("displayTerm — split required terms read naturally (B1 walk 2026-12-13)", () => {
  it("shows 'heeft...gestudeerd' as 'heeft … gestudeerd'", () => {
    expect(displayTerm("heeft...gestudeerd")).toBe("heeft … gestudeerd");
    expect(displayTerm("eerst...maar nu")).toBe("eerst … maar nu");
  });
  it("leaves ordinary terms alone", () => {
    expect(displayTerm("werkzaam als")).toBe("werkzaam als");
  });
});

describe("recallTarget — names only language the step used (chapters 8 and 14 walk 2026-12-13)", () => {
  const items = [
    { id: "a", text: "samenvatting" },
    { id: "b", text: "elke avond" },
  ] as never;
  it("asks generically after a step that used neither item ('omdat ik niet kan slapen')", () => {
    expect(recallTarget(["a", "b"], items, "Schrijf één zin met 'ik vind dit niet acceptabel omdat...' Ik vind dit niet acceptabel omdat ik niet kan slapen.")).toBeNull();
  });
  it("names the item the step used", () => {
    expect(recallTarget(["a", "b"], items, "Schrijf een korte samenvatting van het probleem.")).toBe("samenvatting");
  });
  it("without context, keeps the old behaviour", () => {
    expect(recallTarget(["a", "b"], items)).toBe("samenvatting and elke avond");
  });
});
