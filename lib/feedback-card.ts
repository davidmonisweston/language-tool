// One feedback card from several sources: the AI grader's corrections give the
// concrete rewrite; the mistake library adds the rule's name and how often this
// learner has made the mistake, and catches mistakes the AI missed. At most two fixes are shown, repeated mistakes
// first, so a learner is never handed a list to work through.

import type { DetectedIssue } from "@/lib/diagnostics/types";

export const MAX_FIXES = 2;

export interface CardFix {
  said: string;
  better?: string;
  /** Learner-facing name of the rule, from the mistake library. */
  rule?: string;
  /** Advice when there is no concrete rewrite (library-only fixes). */
  tip?: string;
  /** Earlier attempts with the same mistake. */
  seenBefore?: number;
  /** Must be fixed to pass; false for polish on an answer that already passed. */
  required: boolean;
}

export interface FeedbackCard {
  fixes: CardFix[];
  /** Further fixes not shown, so the learner isn't overloaded. */
  moreCount: number;
  primary: "revise" | "continue";
}

const norm = (s: string) => s.toLowerCase().replace(/[.,!?;:"'“”‘’]/g, "").replace(/\s+/g, " ").trim();

function overlaps(a: string, b: string): boolean {
  const x = norm(a);
  const y = norm(b);
  // Whole words only: "a" must not match inside "daarna".
  return x.length > 0 && y.length > 0 && (` ${x} `.includes(` ${y} `) || ` ${y} `.includes(` ${x} `));
}

export function buildFeedbackCard(input: {
  retryRequested: boolean;
  edits: { said: string; better: string }[];
  focus: DetectedIssue[];
}): FeedbackCard {
  const required = input.retryRequested;
  const used = new Set<DetectedIssue>();

  const fromEdits = input.edits
    .filter((e) => norm(e.said) !== norm(e.better))
    .map((e, order) => {
      const match = input.focus.find((i) => !used.has(i) && i.matchedText && overlaps(i.matchedText, e.said));
      if (match) used.add(match);
      const fix: CardFix = { said: e.said, better: e.better, required };
      if (match?.label) fix.rule = match.label;
      if (match?.timesSeenBefore) fix.seenBefore = match.timesSeenBefore;
      return { fix, order };
    });

  // Mistakes the library caught that the AI didn't name come after the AI's
  // own; one the AI already corrected is never shown twice.
  const fromLibrary = input.focus.filter((i) => i.matchedText && !used.has(i)).map((i, n) => {
    const order = fromEdits.length + n;
    const fix: CardFix = { said: i.matchedText!, required };
    if (i.label) fix.rule = i.label;
    if (i.suggestedCorrection) fix.tip = i.suggestedCorrection;
    if (i.timesSeenBefore) fix.seenBefore = i.timesSeenBefore;
    return { fix, order };
  });

  const all = [...fromEdits, ...fromLibrary]
    .sort((a, b) => (b.fix.seenBefore ?? 0) - (a.fix.seenBefore ?? 0) || a.order - b.order)
    .map((x) => x.fix);

  return {
    fixes: all.slice(0, MAX_FIXES),
    moreCount: Math.max(0, all.length - MAX_FIXES),
    primary: input.retryRequested ? "revise" : "continue",
  };
}
