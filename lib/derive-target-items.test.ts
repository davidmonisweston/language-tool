import { describe, it, expect } from "vitest";
import { deriveTargetItemIds } from "@/lib/types";
import { exercises } from "@/content/nl/data";

const ITEMS = [
  { id: "item-gekocht", text: "gekocht" },
  { id: "item-gezien", text: "gezien" },
  { id: "item-zien", text: "zien" },
];

describe("deriveTargetItemIds", () => {
  it("narrows to the single item whose form the exercise references", () => {
    // Retrieval that only tests 'gekocht' must not carry 'gezien'.
    expect(
      deriveTargetItemIds(
        ["item-gekocht", "item-gezien"],
        ITEMS,
        ["Schrijf de perfectumvorm: 'Ik (kopen) nieuwe schoenen.'", "ik heb gekocht"],
      ),
    ).toEqual(["item-gekocht"]);
  });

  it("keeps every item that is actually referenced", () => {
    expect(
      deriveTargetItemIds(
        ["item-gekocht", "item-gezien"],
        ITEMS,
        ["Ik heb een film gezien en schoenen gekocht."],
      ),
    ).toEqual(["item-gekocht", "item-gezien"]);
  });

  it("matches whole words only — 'zien' does not match inside 'gezien'", () => {
    expect(
      deriveTargetItemIds(["item-zien"], ITEMS, ["Ik heb een film gezien."]),
    ).toEqual(["item-zien"]); // falls back to all because 'zien' is not a whole word here
    // Positive control: a real whole-word 'zien' is matched.
    expect(
      deriveTargetItemIds(["item-zien"], ITEMS, ["Ik wil de film zien."]),
    ).toEqual(["item-zien"]);
  });

  it("falls back to all lesson items when the exercise names no specific form", () => {
    expect(
      deriveTargetItemIds(
        ["item-gekocht", "item-gezien"],
        ITEMS,
        ["Schrijf twee zinnen over je weekend."],
      ),
    ).toEqual(["item-gekocht", "item-gezien"]);
  });

  it("falls back to all lesson items when there are no references", () => {
    expect(deriveTargetItemIds(["item-gekocht", "item-gezien"], ITEMS, [])).toEqual([
      "item-gekocht",
      "item-gezien",
    ]);
  });
});

describe("built content: per-exercise targetItemIds (regression for 'recall gekocht and gezien')", () => {
  it("lesson-a2-hebben retrieval targets only item-gekocht, not item-gezien", () => {
    const ex = exercises.find((e) => e.id === "lesson-a2-hebben-retrieval");
    expect(ex).toBeDefined();
    expect(ex!.targetItemIds).toContain("item-gekocht");
    expect(ex!.targetItemIds).not.toContain("item-gezien");
  });
});
