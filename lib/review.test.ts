import { describe, it, expect } from "vitest";
import { gradeChunkResponse } from "@/lib/logic";

import { scenarioChunks } from "@/content/nl/scenarios";

describe("gradeChunkResponse", () => {
  it("accepts equivalent translations but flags the opposite meaning", () => {
    const foot = scenarioChunks.find(c => c.englishGloss === "My foot hurts.")!;
    const score = (answer: string) => gradeChunkResponse(answer, foot.text, foot.acceptedTranslations);
    expect(score("Mijn voet doet me pijn")).toBe(3);
    expect(score("Ik heb pijn aan mijn voet.")).toBe(3);
    expect(score("Mijn voet doet geen pijn")).toBe(1);
  });

  it("returns Good (3) for an exact match", () => {
    expect(gradeChunkResponse("Ik heb last van hoofdpijn.", "Ik heb last van hoofdpijn.")).toBe(3);
  });

  it("returns Good (3) when the only difference is punctuation or case", () => {
    expect(gradeChunkResponse("ik heb last van hoofdpijn", "Ik heb last van hoofdpijn.")).toBe(3);
  });

  it("returns Good (3) for a near-identical response (one minor typo)", () => {
    // "hoodpijn" vs "hoofdpijn" — one character off, ratio well below 0.1
    expect(gradeChunkResponse("Ik heb last van hoodpijn.", "Ik heb last van hoofdpijn.")).toBe(3);
  });

  it("returns Again (1) for a response that shares only a few words", () => {
    // "ik heb pijn" vs "ik heb last van hoofdpijn" — too much missing
    expect(gradeChunkResponse("Ik heb pijn.", "Ik heb last van hoofdpijn.")).toBe(1);
  });

  it("returns Hard (2) for a response with correct frame but wrong noun", () => {
    // "ik heb last van mijn hoofd" vs "ik heb last van hoofdpijn" — right structure, wrong ending
    expect(gradeChunkResponse("Ik heb last van mijn hoofd.", "Ik heb last van hoofdpijn.")).toBe(2);
  });

  it("returns Again (1) for a completely wrong response", () => {
    expect(gradeChunkResponse("ik weet het niet", "Ik heb last van hoofdpijn.")).toBe(1);
  });

  it("returns Again (1) for an empty response", () => {
    expect(gradeChunkResponse("", "Ik heb last van hoofdpijn.")).toBe(1);
  });

  it("returns Good (3) for exact match of a longer phrase", () => {
    const phrase = "Ik heb er al een week last van.";
    expect(gradeChunkResponse(phrase, phrase)).toBe(3);
  });

  it("returns Good (3) for 'het gaat maar niet over' without trailing period", () => {
    expect(gradeChunkResponse("Het gaat maar niet over", "Het gaat maar niet over.")).toBe(3);
  });

  it("returns Good (3) when only the unstressed particle 'er' is missing", () => {
    // "ik heb al een week last van" vs "ik heb er al een week last van" — one small particle off, essentially correct
    expect(gradeChunkResponse("Ik heb al een week last van.", "Ik heb er al een week last van.")).toBe(3);
  });

  it("grade is deterministic — same input always gives the same grade", () => {
    const input = "ik wil een afspraak maken";
    const target = "Ik wil een afspraak maken.";
    expect(gradeChunkResponse(input, target)).toBe(gradeChunkResponse(input, target));
  });
});
