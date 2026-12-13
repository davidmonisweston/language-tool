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

describe("matchesTerm follows Dutch word order (B1 walk 2026-12-13)", () => {
  it("a pronoun + verb term also matches after inversion", () => {
    expect(matchesTerm("ik woon", "In Utrecht woon ik al tien jaar.")).toBe(true);
    expect(matchesTerm("ik vind", "Eigenlijk vind ik dat een goed idee.")).toBe(true);
    expect(matchesTerm("ik werk", "Sinds maart werk ik als verpleegkundige.")).toBe(true);
  });
  it("a verb-first term allows the subject pronoun in between", () => {
    expect(matchesTerm("voelt zich", "Nu voelt ze zich hier thuis.")).toBe(true);
    expect(matchesTerm("is afkomstig", "Uit Polen is ze afkomstig.")).toBe(true);
  });
  it("still needs the real words, whole and in a plausible order", () => {
    expect(matchesTerm("ik woon", "Ik woonde in Londen.")).toBe(false);
    expect(matchesTerm("ik woon", "woon")).toBe(false);
    expect(matchesTerm("voelt zich", "Ze voelt de wind.")).toBe(false);
  });
});

describe("matchesTerm: separable verbs in their split forms (B1 walk 2026-12-13)", () => {
  it("matches te-infinitive, participle and split present", () => {
    expect(matchesTerm("inchecken", "Vergeet niet om in te checken met je OV-chipkaart.")).toBe(true);
    expect(matchesTerm("inchecken", "Ik heb gisteren niet ingecheckt.")).toBe(true);
    expect(matchesTerm("inchecken", "Ik check altijd in bij de poort.")).toBe(true);
    expect(matchesTerm("uitstappen", "Je stapt in Utrecht uit.")).toBe(true);
    expect(matchesTerm("uitchecken", "Check uit als je uitstapt.")).toBe(true);
  });
  it("does not take a preposition for the separable particle", () => {
    expect(matchesTerm("inchecken", "Ik check mijn mail in de trein.")).toBe(false);
    expect(matchesTerm("uitstappen", "Ik stap uit de auto.")).toBe(false);
  });
});
