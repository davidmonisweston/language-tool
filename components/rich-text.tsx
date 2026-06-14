import React from "react";
import { tokenizeInline } from "@/lib/markdown";

/**
 * Renders the inline markup described in lib/markdown.ts as React nodes.
 *
 * This is the single approved way to display authored content or LLM feedback
 * text in the UI. Interpolating such a string raw into JSX shows the learner
 * the literal `**asterisks**` — the bug this module exists to prevent. The
 * `no_raw_content_text_render` arch-check fails any new component that renders a
 * known content field (prompt / hint / explanation / correctionNote) directly.
 *
 * Newlines are preserved verbatim: callers that want hard line breaks put the
 * output in a container with `white-space: pre-wrap` (renderMarkdown does this
 * for the multi-paragraph LLM case); inline `<p>` callers without pre-wrap let
 * normal CSS collapse newlines to spaces, exactly as before.
 */
export function renderInline(text: string): React.ReactNode[] {
  return tokenizeInline(text).map((token, i) => {
    switch (token.type) {
      case "bold":
        return <strong key={i}>{token.text}</strong>;
      case "italic":
        return <em key={i}>{token.text}</em>;
      case "error":
        return <span key={i} style={{ textDecoration: "underline wavy #FC8181" }}>{token.text}</span>;
      case "correction":
        return <span key={i} style={{ textDecoration: "underline #48BB78", fontWeight: 500 }}>{token.text}</span>;
      default:
        return token.text;
    }
  });
}

/**
 * Block-level render for multi-paragraph text (LLM follow-up answers): splits
 * on blank lines into paragraphs, preserving single newlines within a
 * paragraph via pre-wrap. Normalises the escaped `\n` that arrives in
 * JSON-encoded model responses.
 */
export function renderMarkdown(text: string): React.ReactNode {
  return text
    .replace(/\\n/g, "\n")
    .split(/\n{2,}/)
    .map((para, pi) => (
      <p key={pi} style={{ margin: pi === 0 ? 0 : "0.5em 0 0", whiteSpace: "pre-wrap" }}>
        {renderInline(para)}
      </p>
    ));
}

/**
 * Convenience component. `block` selects paragraph rendering; the default is
 * inline (drop the nodes straight into an existing `<p>`/`<span>`).
 */
export function RichText({ text, block = false }: { text: string; block?: boolean }) {
  return <>{block ? renderMarkdown(text) : renderInline(text)}</>;
}
