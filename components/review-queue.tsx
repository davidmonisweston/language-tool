"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import type { CSSProperties } from "react";
import { FSRSGrade, GRADE_COLORS } from "@/lib/types";
import { useTranslations } from "next-intl";

function gradeButtonStyle(grade: FSRSGrade, active: boolean): CSSProperties {
  const color = GRADE_COLORS[grade];
  return active
    ? { background: color, borderColor: color, color: "#fff" }
    : { background: `${color}18`, borderColor: `${color}70` };
}

interface ReviewEntry {
  id: string;
  itemId: string;
  status: string;
  dueAt: string;
  item?: {
    text: string;
    translation: string;
  };
}

export function ReviewQueue({ items }: { items: ReviewEntry[] }) {
  const router = useRouter();
  const t = useTranslations("reviews.queue");
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [grades, setGrades] = useState<Record<string, FSRSGrade>>({});

  async function handleSubmit(event: FormEvent<HTMLFormElement>, itemId: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const inputText = String(form.get("inputText") ?? "");
    const grade = grades[itemId];
    const response = await fetch(`/api/reviews/${itemId}/attempt`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inputText, grade }),
    });
    const data = await response.json();
    setMessages((current) => ({ ...current, [itemId]: data.hint }));
    router.refresh();
  }

  return (
    <ul className="list">
      {items.map((entry) => (
        <li key={entry.id} className="list-item">
          <div className="stack">
            <div className="row wrap">
              <div>
                <strong>{entry.item?.text}</strong>
                <p className="small muted">{entry.item?.translation}</p>
              </div>
              <div className="row wrap">
                <span className="pill">{entry.status}</span>
                <span className="small muted">{t("dueLabel", { date: new Date(entry.dueAt).toLocaleDateString("en-GB") })}</span>
                <Link href={`/items/${entry.itemId}`} className="button secondary">{t("itemDetailLink")}</Link>
              </div>
            </div>
            <form className="stack" onSubmit={(event) => handleSubmit(event, entry.itemId)}>
              <input name="inputText" placeholder={t("inputPlaceholder")} style={{ flex: 1, minWidth: 220, padding: "12px 14px", borderRadius: 14, border: "1px solid var(--border)" }} />
              <div className="rating-row">
                <span className="muted small">
                  {entry.item?.text
                    ? t.rich("recallPromptKnown", { item: entry.item.text, strong: (chunks) => <strong>{chunks}</strong> })
                    : t("recallPromptUnknown")}
                </span>
                <div className="row wrap" style={{ gap: "0.5rem", marginTop: "0.25rem" }}>
                  {([
                    { grade: 1 as FSRSGrade, label: t("grade1Label"), tip: t("grade1Tip") },
                    { grade: 2 as FSRSGrade, label: t("grade2Label"), tip: t("grade2Tip") },
                    { grade: 3 as FSRSGrade, label: t("grade3Label"), tip: t("grade3Tip") },
                    { grade: 4 as FSRSGrade, label: t("grade4Label"), tip: t("grade4Tip") },
                  ]).map(({ grade, label, tip }) => (
                    <button
                      key={grade}
                      type="button"
                      className={`button small${grades[entry.itemId] === grade ? " active" : " secondary"}`}
                      style={gradeButtonStyle(grade, grades[entry.itemId] === grade)}
                      onClick={() => setGrades((g) => ({ ...g, [entry.itemId]: grade }))}
                      title={tip}
                    >
                      {label}{grades[entry.itemId] === grade ? " ✓" : ""}
                    </button>
                  ))}
                </div>
              </div>
              <div className="row wrap">
                <button className="button secondary" type="submit">{t("submitButton")}</button>
              </div>
            </form>
            {messages[entry.itemId] ? <p className="small muted">{messages[entry.itemId]}</p> : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
