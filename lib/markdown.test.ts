import { describe, it, expect } from "vitest";
import { tokenizeInline, stripInlineMarkup, extractClozeTemplate } from "@/lib/markdown";
import { exercises } from "@/content/nl/data";

describe("tokenizeInline", () => {
  it("splits bold / italic / error / correction runs", () => {
    expect(tokenizeInline("a **b** c *d* e ~~f~~ g ++h++")).toEqual([
      { type: "text", text: "a " },
      { type: "bold", text: "b" },
      { type: "text", text: " c " },
      { type: "italic", text: "d" },
      { type: "text", text: " e " },
      { type: "error", text: "f" },
      { type: "text", text: " g " },
      { type: "correction", text: "h" },
    ]);
  });

  it("leaves plain text as a single token", () => {
    expect(tokenizeInline("nothing to see here")).toEqual([
      { type: "text", text: "nothing to see here" },
    ]);
  });

  it("preserves newlines inside text (no collapse to spaces)", () => {
    expect(tokenizeInline("line one\nline two")).toEqual([
      { type: "text", text: "line one\nline two" },
    ]);
  });

  it("leaves an unclosed marker as literal text rather than half-rendering it", () => {
    // Malformed input must not silently swallow the marker — it should round-trip.
    expect(stripInlineMarkup("a **b")).toBe("a **b");
  });
});

describe("stripInlineMarkup", () => {
  it("reduces every markup form to its plain text", () => {
    expect(stripInlineMarkup("Practise the **wennen aan** form: *Ik wen ___*")).toBe(
      "Practise the wennen aan form: Ik wen ___",
    );
  });
});

describe("extractClozeTemplate", () => {
  // The exact prompt from the reported regression: the answer line is wrapped
  // in bold and contains the blank. Extraction must return ONLY the answer
  // line (markup stripped), not the whole instruction — otherwise the cloze
  // card duplicates the prompt AND the reconstructed answer sent to the grader
  // is polluted with the instruction text + asterisks.
  it("pulls the bold-wrapped answer line out of a full instruction", () => {
    const prompt =
      "Practise the **wennen aan** construction. Rewrite using 'er ... aan wennen': *Ik word gewend aan mijn nieuwe werk.* → **Ik wen ___**";
    expect(extractClozeTemplate(prompt)).toEqual(["Ik wen ", ""]);
  });

  it("pulls an italic-wrapped answer line out of an instruction", () => {
    const prompt = "Complete the sentence with the correct form of **bevallen**: *Het _____ me heel goed hier.*";
    expect(extractClozeTemplate(prompt)).toEqual(["Het ", " me heel goed hier."]);
  });

  it("still extracts quote-wrapped templates", () => {
    expect(extractClozeTemplate("Vul in: 'Mijn broer ___ in Den Haag.'")).toEqual([
      "Mijn broer ",
      " in Den Haag.",
    ]);
  });

  it("falls back to the whole prompt when no delimited blank is present", () => {
    expect(extractClozeTemplate("Naam: ___")).toEqual(["Naam: ", ""]);
  });

  it("returns [] when there is no blank at all", () => {
    expect(extractClozeTemplate("Say something in Dutch.")).toEqual([]);
  });

  it("never leaves markup markers in any reconstructed segment", () => {
    const prompt = "Rewrite: **Ik ___ blij**";
    for (const segment of extractClozeTemplate(prompt)) {
      expect(segment).not.toMatch(/\*\*|~~|\+\+/);
    }
  });
});

// ───────────────────────────────────────────────────────────────────────────
// Content corpus guard.
//
// Every authored string that reaches a UI surface must render cleanly through
// the shared markup path — i.e. stripInlineMarkup (the visible text the learner
// sees) leaves NO unambiguous markup markers behind. This is the regression
// net: it fails if an author writes malformed/unbalanced markup, and — paired
// with the `no_raw_content_text_render` arch-check that forces every render
// site through this path — closes the loop the lesson-prompt bug slipped
// through. It also exercises a few LLM-feedback-shaped strings, since grader
// output uses the same conventions.
// ───────────────────────────────────────────────────────────────────────────
describe("content + feedback corpus renders without leaking markup", () => {
  function collectStrings(): { where: string; text: string }[] {
    const out: { where: string; text: string }[] = [];
    for (const ex of exercises) {
      if (ex.prompt) out.push({ where: `${ex.id}.prompt`, text: ex.prompt });
      if (ex.hint) out.push({ where: `${ex.id}.hint`, text: ex.hint });
      for (const [i, card] of (ex.instructCards ?? []).entries()) {
        if (card.body) out.push({ where: `${ex.id}.instructCards[${i}].body`, text: card.body });
        if (card.exampleText) out.push({ where: `${ex.id}.instructCards[${i}].exampleText`, text: card.exampleText });
      }
      for (const [i, part] of (ex.promptParts ?? []).entries()) {
        if (part.label) out.push({ where: `${ex.id}.promptParts[${i}].label`, text: part.label });
      }
    }
    // Representative LLM grader feedback (same markup conventions as content).
    out.push({ where: "feedback#bold", text: "Good — but use **er** before the verb." });
    out.push({ where: "feedback#errorCorrection", text: "You wrote ~~ik ben gegaan~~ ++ik ben gegaan naar++." });
    out.push({ where: "feedback#multiline", text: "First point.\n\nSecond point with *emphasis*." });
    return out;
  }

  const corpus = collectStrings();

  it("has a non-trivial corpus to check", () => {
    expect(corpus.length).toBeGreaterThan(50);
  });

  it("leaves no bold/error/correction markers in the visible text", () => {
    const leaks = corpus
      .filter(({ text }) => /\*\*|~~|\+\+/.test(stripInlineMarkup(text)))
      .map(({ where, text }) => `${where}: ${text}`);
    expect(leaks).toEqual([]);
  });

  it("leaves no unbalanced italic markers in the visible text", () => {
    const leaks = corpus
      .filter(({ text }) => stripInlineMarkup(text).includes("*"))
      .map(({ where, text }) => `${where}: ${text}`);
    expect(leaks).toEqual([]);
  });
});
