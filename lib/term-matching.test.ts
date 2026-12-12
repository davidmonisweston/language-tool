import { describe, expect, it } from "vitest";
import { matchesTerm } from "./types";
import { hitRequiredWords } from "./providers/adapters/openai";

describe("wennen as a vocabulary target", () => {
  it.each([
    "Wen je eraan?", "Ik wen er langzaam aan.", "Je went eraan.",
    "Wij wennen al.", "Ik wende eraan.", "Wij wenden eraan.", "Ik ben eraan gewend.",
  ])("recognises the form in %s", text => {
    expect(matchesTerm("wennen", text)).toBe(true);
    expect(hitRequiredWords(text, ["wennen"])).toEqual([]);
  });

  it.each(["verwennen", "gewenning", "wensen", "evenement", "ongewend", "ik wendde me om"])(
    "ignores unrelated words in %s", text => {
      expect(matchesTerm("wennen", text)).toBe(false);
      expect(hitRequiredWords(text, ["wennen"])).toEqual(["wennen"]);
    },
  );

  it("keeps a specific target form and wildcard phrases distinct", () => {
    expect(matchesTerm("went", "Wen je eraan?")).toBe(false);
    expect(matchesTerm("eerst...maar nu", "Eerst was het lastig, maar nu lukt het.")).toBe(true);
  });
});
