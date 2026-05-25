"use client";

import type { DetectedIssue } from "@/lib/diagnostics/types";

interface Props {
  issues: DetectedIssue[];
  /** Called when the learner clicks "I've noted this — retry" */
  onRetry: () => void;
  /** Called when the learner clicks "Show me the natural version" — only enabled after retry */
  onRevealModel: () => void;
  naturalModel?: string;
  /** Whether the learner has already retried (controls model reveal button) */
  hasRetried: boolean;
}

const SEVERITY_DOT: Record<string, string> = {
  high: "var(--danger, #FC8181)",
  medium: "var(--warn, #ED8936)",
  low: "var(--border, #CBD5E0)",
};

function severityLabel(severity: string): string {
  if (severity === "high") return "High priority";
  if (severity === "medium") return "Worth noting";
  return "Minor";
}

function defaultRepairPrompt(errorTag: string): string {
  const map: Record<string, string> = {
    verb_form: "Check the verb form — does the tense or auxiliary match the context?",
    word_order: "Review Dutch word order: the verb goes in position 2 in main clauses.",
    article: "Check the article (de/het) for this noun.",
    spelling: "Check the spelling carefully.",
    register: "Consider whether the level of formality matches the context.",
    vocabulary: "Is there a more natural Dutch word or phrase for this meaning?",
    de_het: "Check whether this noun takes 'de' or 'het'.",
    negation: "Review where 'niet' or 'geen' should go in this sentence.",
    conjunction_word_order: "After a subordinating conjunction, the verb goes to the end of the clause.",
    separable_verb: "Remember that separable verbs split in main clauses — the prefix goes to the end.",
    other: "Review this part of your answer carefully.",
  };
  return map[errorTag] ?? "Review this part of your answer carefully.";
}

export function RepairSequence({ issues, onRetry, onRevealModel, naturalModel, hasRetried }: Props) {
  if (issues.length === 0) {
    return (
      <div className="card stack" style={{ background: "var(--success-light, #f0fff4)", border: "1px solid var(--success, #48BB78)", boxShadow: "none", padding: 16 }}>
        <p className="small" style={{ margin: 0, color: "var(--success-dark, #276749)", fontWeight: 600 }}>
          Good — nothing major to fix.
        </p>
        <div className="row">
          <button type="button" className="button success" onClick={onRevealModel}>
            Continue
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="stack" style={{ gap: 12 }}>
      {issues.slice(0, 2).map((issue, i) => {
        const prompt = issue.suggestedCorrection ?? defaultRepairPrompt(issue.errorTag);
        const dotColor = SEVERITY_DOT[issue.severity] ?? SEVERITY_DOT.low;

        return (
          <div
            key={issue.misconceptionId ?? `issue-${i}`}
            className="card stack"
            style={{ boxShadow: "none", background: "var(--panel-strong)", padding: 16, gap: 8, border: "1px solid var(--border)" }}
          >
            <div className="row" style={{ alignItems: "center", gap: 8 }}>
              <span
                aria-label={severityLabel(issue.severity)}
                title={severityLabel(issue.severity)}
                style={{
                  display: "inline-block",
                  width: 10,
                  height: 10,
                  borderRadius: "50%",
                  background: dotColor,
                  flexShrink: 0,
                }}
              />
              <span className="small muted" style={{ textTransform: "capitalize" }}>
                {issue.errorTag.replace(/_/g, " ")} — {severityLabel(issue.severity)}
              </span>
            </div>
            <p style={{ margin: 0, fontSize: "0.9rem", lineHeight: 1.5 }}>{prompt}</p>
          </div>
        );
      })}

      <div className="row wrap" style={{ gap: 8 }}>
        {!hasRetried ? (
          <button type="button" className="button" onClick={onRetry}>
            I&apos;ve noted this — retry
          </button>
        ) : null}
        {hasRetried ? (
          <button type="button" className="button secondary" onClick={onRevealModel}>
            Show me the natural version
          </button>
        ) : null}
      </div>

      {hasRetried && naturalModel ? (
        <div
          className="card"
          style={{
            boxShadow: "none",
            background: "var(--accent-soft, #EBF8FF)",
            border: "1px solid var(--accent, #63B3ED)",
            padding: 16,
          }}
        >
          <p className="small muted" style={{ margin: "0 0 6px" }}>Natural version</p>
          <p style={{ margin: 0, fontWeight: 600 }}>{naturalModel}</p>
        </div>
      ) : null}
    </div>
  );
}
