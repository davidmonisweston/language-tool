"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { GRADE_COLORS } from "@/lib/types";
import type { ScenarioChunk, LearnerChunkProgress, FSRSGrade } from "@/lib/types";

export type ReviewCard = {
  chunk: ScenarioChunk;
  lcp: LearnerChunkProgress;
  mode: "recognition" | "production";
};

interface Props {
  cards: ReviewCard[];
}

export function ChunkReviewPlayer({ cards }: Props) {
  const t = useTranslations("chunkReview");
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<"prompt" | "feedback">("prompt");
  const [userInput, setUserInput] = useState("");
  const [grade, setGrade] = useState<FSRSGrade | null>(null);
  const [revealedText, setRevealedText] = useState<string | null>(null);
  const [results, setResults] = useState<Array<{ chunkId: string; grade: FSRSGrade }>>([]);
  const [loading, setLoading] = useState(false);

  const [retries, setRetries] = useState<ReviewCard[]>([]);
  const [saveFailed, setSaveFailed] = useState(false);
  const retrying = index >= cards.length;
  const card = retrying ? retries[index - cards.length] : cards[index];
  const done = !card;

  async function submitResponse(payload: { userResponse?: string; selfRated?: boolean }) {
    if (!card || loading) return;
    setSaveFailed(false);
    setLoading(true);
    try {
      const res = await fetch("/api/review/chunk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chunkId: card.chunk.id, mode: card.mode, ...payload }),
      });
      const data = await res.json() as { ok: boolean; grade: FSRSGrade; chunkText: string };
      if (!res.ok || !data.ok) throw new Error();
      if (card.mode === "recognition") {
        if (!payload.selfRated) setRetries(prev => [...prev, card]);
        next();
      } else {
        setGrade(data.grade);
        setRevealedText(data.chunkText);
        setPhase("feedback");
      }
      setResults(prev => [...prev, { chunkId: card.chunk.id, grade: data.grade }]);
    } catch {
      setSaveFailed(true);
    } finally {
      setLoading(false);
    }
  }

  function next() {
    setIndex((i) => i + 1);
    setPhase("prompt");
    setUserInput("");
    setGrade(null);
    setRevealedText(null);
  }

  if (done) {
    const good = results.filter((r) => r.grade >= 3).length;
    const hard = results.filter((r) => r.grade === 2).length;
    const again = results.filter((r) => r.grade === 1).length;
    return (
      <div className="card stack" style={{ gap: 16 }}>
        <h2 style={{ margin: 0 }}>{t("done.heading")}</h2>
        <p className="muted small" style={{ margin: 0 }}>
          {t("done.summary", { count: cards.length })}
        </p>
        <div className="grid cols-3">
          {[
            { label: t("done.good"), count: good, color: "var(--success, #48BB78)" },
            { label: t("done.hard"), count: hard, color: "var(--warn, #ED8936)" },
            { label: t("done.again"), count: again, color: "var(--danger, #FC8181)" },
          ].map(({ label, count, color }) => (
            <div key={label} style={{ textAlign: "center" }}>
              <div style={{ fontSize: "1.6rem", fontWeight: 800, color }}>{count}</div>
              <div className="muted small">{label}</div>
            </div>
          ))}
        </div>
        <a href="/dashboard" className="button" style={{ alignSelf: "flex-start" }}>{t("button.backToDashboard")}</a>
      </div>
    );
  }

  return (
    <div className="stack" style={{ gap: 16 }}>
      {/* Progress */}
      <div className="row between" style={{ alignItems: "center" }}>
        <span className="muted small">{retrying
          ? t("recognition.retry", { n: index - cards.length + 1, m: retries.length })
          : t("progress", { n: index + 1, m: cards.length })}</span>
        <span className="pill muted" style={{ fontSize: "0.78rem", textTransform: "capitalize" }}>
          {card.mode}
        </span>
      </div>

      <div className="card stack" style={{ gap: 14 }}>
        {card.mode === "production" ? (
          <>
            {/* Production: show English gloss, learner types Dutch */}
            <div>
              <p className="muted small" style={{ margin: "0 0 4px" }}>{t("production.prompt")}</p>
              <p style={{ fontSize: "1.1rem", fontWeight: 600, margin: 0 }}>{card.chunk.englishGloss}</p>
            </div>

            {phase === "prompt" ? (
              <form
                onSubmit={(e) => { e.preventDefault(); if (userInput.trim()) submitResponse({ userResponse: userInput.trim() }); }}
                className="stack"
                style={{ gap: 10 }}
              >
                <input
                  type="text"
                  value={userInput}
                  onChange={(e) => setUserInput(e.target.value)}
                  placeholder={t("production.placeholder")}
                  autoFocus
                  style={{
                    padding: "10px 12px",
                    border: "1px solid var(--border)",
                    borderRadius: 6,
                    fontSize: "1rem",
                    fontFamily: "inherit",
                    width: "100%",
                    boxSizing: "border-box",
                  }}
                />
                <button type="submit" className="button" disabled={!userInput.trim() || loading}>
                  {loading ? t("button.checking") : t("button.submit")}
                </button>
              </form>
            ) : (
              <FeedbackPanel grade={grade!} revealedText={revealedText} userInput={userInput} onNext={next} />
            )}
          </>
        ) : (
          <>
            {/* Recognition: show Dutch, learner self-rates */}
            <div>
              <p className="muted small" style={{ margin: "0 0 4px" }}>{t("recognition.prompt")}</p>
              <p style={{ fontSize: "1.2rem", fontWeight: 700, margin: 0 }}>{card.chunk.text}</p>
            </div>

            {phase === "prompt" ? (
              <button className="button" onClick={() => setPhase("feedback")}>
                {t("recognition.reveal")}
              </button>
            ) : (
              <>
                <div role="status" style={{ background: "var(--panel-strong)", borderRadius: 6, padding: "10px 12px" }}>
                  <p style={{ margin: 0, fontWeight: 600 }}>{card.chunk.englishGloss}</p>
                </div>
                {retrying ? (
                  <button className="button" onClick={next}>{t("button.next")}</button>
                ) : (
                  <div className="row wrap" style={{ gap: 8 }}>
                    <button className="button success" onClick={() => submitResponse({ selfRated: true })} disabled={loading}>
                      {t("button.iKnewIt")}
                    </button>
                    <button className="button secondary" onClick={() => submitResponse({ selfRated: false })} disabled={loading}>
                      {t("button.notSure")}
                    </button>
                  </div>
                )}
              </>
            )}
          </>
        )}
        {saveFailed && <p role="alert">{t("feedback.saveFailed")}</p>}
      </div>
    </div>
  );
}

function FeedbackPanel({
  grade,
  revealedText,
  userInput,
  onNext,
}: {
  grade: FSRSGrade;
  revealedText: string | null;
  userInput: string | null;
  onNext: () => void;
}) {
  const t = useTranslations("chunkReview");

  const GRADE_LABELS: Record<FSRSGrade, string> = {
    1: t("grade.1"),
    2: t("grade.2"),
    3: t("grade.3"),
    4: t("grade.4"),
  };

  return (
    <div className="stack" style={{ gap: 10 }}>
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 8,
          padding: "6px 12px",
          background: "var(--panel-strong)",
          borderRadius: 6,
          borderLeft: `4px solid ${GRADE_COLORS[grade]}`,
        }}
      >
        <span style={{ fontWeight: 700, color: GRADE_COLORS[grade] }}>{GRADE_LABELS[grade]}</span>
      </div>

      {revealedText && userInput && grade < 3 && (
        <div className="stack" style={{ gap: 4 }}>
          {userInput && (
            <p style={{ margin: 0, fontSize: "0.9rem" }}>
              <span className="muted small">{t("feedback.yourAnswer")} </span>{userInput}
            </p>
          )}
          <p style={{ margin: 0, fontSize: "0.9rem" }}>
            <span className="muted small">{t("feedback.correct")} </span>
            <strong>{revealedText}</strong>
          </p>
        </div>
      )}

      <button type="button" className="button" onClick={onNext}>
        {t("button.next")}
      </button>
    </div>
  );
}
