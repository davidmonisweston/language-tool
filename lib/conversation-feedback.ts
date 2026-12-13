// Structured conversation feedback: validate what the grader returns before the
// learner sees it. The grader is an LLM and was seen to pad the fix list with
// non-fixes, "correct" tutor lines, and praise a sentence it then corrected.
import { displayTerm } from "@/lib/display";
import type { ConversationFeedbackDetail, ConversationFix } from "@/lib/types";

export const MAX_CONVERSATION_FIXES = 2;

/** Lowercase, drop punctuation, collapse whitespace: for loose text comparison. */
function norm(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
}

function str(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

type RawDetail = { strength?: unknown; fixes?: unknown; stretch?: unknown };

export function normaliseConversationFeedback(raw: RawDetail, learnerLines: string[]): ConversationFeedbackDetail {
  const learnerText = norm(learnerLines.join(" "));
  const saidByLearner = (text: string) => norm(text).length > 0 && learnerText.includes(norm(text));

  const fixes: ConversationFix[] = [];
  const seen = new Set<string>();
  for (const item of Array.isArray(raw.fixes) ? raw.fixes : []) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const fix: ConversationFix = { said: str(r.said), better: str(r.better), rule: str(r.rule) };
    if (r.fromTutor === true) fix.fromTutor = true;
    if (!fix.said || !fix.better) continue;
    if (norm(fix.said) === norm(fix.better)) continue; // not a change
    if (!saidByLearner(fix.said)) continue; // not the learner's words
    if (seen.has(norm(fix.said))) continue;
    seen.add(norm(fix.said));
    fixes.push(fix);
    if (fixes.length === MAX_CONVERSATION_FIXES) break;
  }

  const detail: ConversationFeedbackDetail = { fixes };

  if (raw.strength && typeof raw.strength === "object") {
    const s = raw.strength as Record<string, unknown>;
    const quote = str(s.quote);
    const why = str(s.why);
    const overlapsFix = fixes.some((f) => norm(quote).includes(norm(f.said)) || norm(f.said).includes(norm(quote)));
    if (quote && why && saidByLearner(quote) && !overlapsFix) detail.strength = { quote, why };
  }

  const stretch = str(raw.stretch);
  if (stretch) detail.stretch = stretch;
  return detail;
}

/** “a”, “b” and “c” */
export function formatTermList(terms: string[]): string {
  const quoted = terms.map((t) => `“${displayTerm(t)}”`);
  return quoted.length <= 1 ? quoted.join("") : `${quoted.slice(0, -1).join(", ")} and ${quoted.at(-1)}`;
}

/** Plain-text explanation for consumers that only read FeedbackEvent.explanation. */
export function explanationFromDetail(detail: ConversationFeedbackDetail): string {
  const lines: string[] = [];
  if (detail.strength) lines.push(`What you did well: "${detail.strength.quote}" – ${detail.strength.why}`);
  lines.push(
    detail.fixes.length
      ? `Fix: ${detail.fixes.map((f) => `"${f.said}" → "${f.better}"${f.rule ? ` (${f.rule})` : ""}`).join("; ")}`
      : "Fix: nothing major — keep it up."
  );
  if (detail.missingRequired?.length) {
    lines.push(`This conversation asked you to use ${formatTermList(detail.missingRequired)}, and you didn't.`);
  }
  if (detail.stretch) lines.push(`Say more: ${detail.stretch}`);
  return lines.join("\n");
}

// Common English words that never appear in a Dutch model sentence.
const ENGLISH_MARKERS = /\b(the|this|that's|you|your|without|because|keeps|say it|way|would|uses|instead)\b/i;

/**
 * Keep only the Dutch sentences of the grader's "natural way to say it" (it
 * tended to append an English explanation), and drop it when it merely
 * repeats one of the fixes.
 */
export function cleanCorrectionNote(note: string | undefined, fixes: ConversationFix[]): string | undefined {
  if (!note) return undefined;
  const sentences = note.match(/[^.!?]+[.!?]*/g) ?? [];
  const dutch: string[] = [];
  for (const s of sentences) {
    if (ENGLISH_MARKERS.test(s)) break; // everything from the first English sentence on is commentary
    dutch.push(s.trim());
  }
  const cleaned = dutch.join(" ").trim();
  if (!cleaned) return undefined;
  if (fixes.some((f) => norm(f.better) === norm(cleaned))) return undefined;
  return cleaned;
}
