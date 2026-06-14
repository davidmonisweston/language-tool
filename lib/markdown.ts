/**
 * Inline markup shared by two text sources that reach the UI:
 *   1. authored lesson content (content/**) — prompts, hints, instruct cards
 *   2. LLM grader feedback (prompts/**) — hint / explanation / correctionNote
 *
 * Authoring conventions (kept in sync with the grader prompts and validator):
 *   **bold**      target word / construction / answer line
 *   *italic*      example sentence to read or transform
 *   ~~error~~     a learner error being highlighted
 *   ++correction++ the corrected form
 *
 * This module is the PURE half — tokeniser, plain-text stripper and cloze
 * template extractor — so it can be unit-tested and reused without pulling
 * React into the logic layer. The React renderer that turns these tokens into
 * <strong>/<em>/… nodes lives in components/rich-text.tsx. Any UI surface that
 * displays content/feedback text must go through one of these, never render the
 * raw string (enforced by the `no_raw_content_text_render` arch-check).
 */

export type InlineTokenType = "text" | "bold" | "italic" | "error" | "correction";

export interface InlineToken {
  type: InlineTokenType;
  text: string;
}

// A single token may not contain its own delimiter char, so each form is a
// minimal non-greedy-by-construction run. Order matters: `**` before `*`.
const INLINE_TOKEN = /(\*\*[^*]+\*\*|\*[^*]+\*|~~[^~]+~~|\+\+[^+]+\+\+)/g;

export function tokenizeInline(text: string): InlineToken[] {
  return text
    .split(INLINE_TOKEN)
    .filter((chunk) => chunk !== "")
    .map((chunk): InlineToken => {
      if (chunk.startsWith("**") && chunk.endsWith("**")) return { type: "bold", text: chunk.slice(2, -2) };
      if (chunk.startsWith("*") && chunk.endsWith("*")) return { type: "italic", text: chunk.slice(1, -1) };
      if (chunk.startsWith("~~") && chunk.endsWith("~~")) return { type: "error", text: chunk.slice(2, -2) };
      if (chunk.startsWith("++") && chunk.endsWith("++")) return { type: "correction", text: chunk.slice(2, -2) };
      return { type: "text", text: chunk };
    });
}

/**
 * Reduce markup to its plain text — for contexts that cannot host element nodes
 * (aria-labels, and the fragments of a fill-the-blank template that straddle an
 * <input>, where a bold/italic span would otherwise be split across the gap).
 */
export function stripInlineMarkup(text: string): string {
  return tokenizeInline(text)
    .map((t) => t.text)
    .join("");
}

/**
 * Fill-the-blank ("cloze") template extraction. A blank is a run of 2+ "_".
 *
 * Authors wrap the answer line in quotes ('…' / "…"), bold (**…**) or italic
 * (*…*); we pull out the smallest delimited segment that contains a blank so
 * the cloze card shows only the answer line — not the whole instruction — and,
 * crucially, so the answer reconstructed from the segments + the learner's
 * input is clean (no stray markup) when it is sent to the grader. Falls back to
 * the whole prompt when no delimited blank is found (multi-row form layouts).
 *
 * Returns the plain-text segments around each blank (markup stripped), or [] if
 * the prompt has no blank at all.
 */
export function extractClozeTemplate(prompt: string): string[] {
  const delimited = prompt.match(/['"*]([^'"*]*_{2,}[^'"*]*)['"*]/);
  const raw = delimited?.[1] ?? (prompt.includes("___") ? prompt : "");
  if (!raw) return [];
  return stripInlineMarkup(raw).split(/_{2,}/g);
}
