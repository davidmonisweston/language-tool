"use client";

import { useTranslations } from "next-intl";
import { renderInline } from "@/components/rich-text";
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

// Exhaustive map from error tag to repair.prompt key so the compiler can
// verify every key exists in the catalog without a dynamic lookup.
const ERROR_TAG_TO_PROMPT_KEY: Record<string, "verb_form" | "word_order" | "article" | "spelling" | "register" | "vocabulary" | "de_het" | "negation" | "conjunction_word_order" | "separable_verb" | "other"> = {
  verb_form: "verb_form",
  word_order: "word_order",
  article: "article",
  spelling: "spelling",
  register: "register",
  vocabulary: "vocabulary",
  de_het: "de_het",
  negation: "negation",
  conjunction_word_order: "conjunction_word_order",
  separable_verb: "separable_verb",
  other: "other",
};

export function RepairSequence({ issues, onRetry, onRevealModel, naturalModel, hasRetried }: Props) {
  const t = useTranslations("repair");

  function severityLabel(severity: string): string {
    if (severity === "high") return t("severity.high");
    if (severity === "medium") return t("severity.medium");
    return t("severity.low");
  }

  function defaultRepairPromptKey(errorTag: string) {
    return ERROR_TAG_TO_PROMPT_KEY[errorTag] ?? "other";
  }

  if (issues.length === 0) {
    return (
      <div className="card stack" style={{ background: "var(--success-light, #f0fff4)", border: "1px solid var(--success, #48BB78)", boxShadow: "none", padding: 16 }}>
        <p className="small" style={{ margin: 0, color: "var(--success-dark, #276749)", fontWeight: 600 }}>
          {t("allGood")}
        </p>
        <div className="row">
          <button type="button" className="button success" onClick={onRevealModel}>
            {t("button.continue")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="stack" style={{ gap: 12 }}>
      {issues.slice(0, 2).map((issue, i) => {
        const promptKey = `prompt.${defaultRepairPromptKey(issue.errorTag)}` as "prompt.other";
        const prompt = issue.suggestedCorrection ?? t(promptKey);
        const dotColor = SEVERITY_DOT[issue.severity] ?? SEVERITY_DOT.low;
        const sevLabel = severityLabel(issue.severity);

        return (
          <div
            key={issue.misconceptionId ?? `issue-${i}`}
            className="card stack"
            style={{ boxShadow: "none", background: "var(--panel-strong)", padding: 16, gap: 8, border: "1px solid var(--border)" }}
          >
            <div className="row" style={{ alignItems: "center", gap: 8 }}>
              <span
                aria-label={sevLabel}
                title={sevLabel}
                style={{
                  display: "inline-block",
                  width: 10,
                  height: 10,
                  borderRadius: "50%",
                  background: dotColor,
                  flexShrink: 0,
                }}
              />
              <span className="small muted">
                {issue.label ? `${issue.label} — ${sevLabel}` : sevLabel}
              </span>
            </div>
            <p style={{ margin: 0, fontSize: "0.9rem", lineHeight: 1.5 }}>{renderInline(prompt)}</p>
            {issue.timesSeenBefore ? (
              <p className="small muted" style={{ margin: 0 }}>{t("seenBefore", { count: issue.timesSeenBefore })}</p>
            ) : null}
          </div>
        );
      })}

      <div className="row wrap" style={{ gap: 8 }}>
        {!hasRetried ? (
          <button type="button" className="button" onClick={onRetry}>
            {t("button.noted")}
          </button>
        ) : null}
        {hasRetried ? (
          <button type="button" className="button secondary" onClick={onRevealModel}>
            {t("button.showNatural")}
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
          <p className="small muted" style={{ margin: "0 0 6px" }}>{t("naturalVersion.label")}</p>
          <p style={{ margin: 0, fontWeight: 600 }}>{naturalModel}</p>
        </div>
      ) : null}
    </div>
  );
}
