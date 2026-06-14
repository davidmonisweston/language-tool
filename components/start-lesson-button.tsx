"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";

type Props = {
  lessonId?: string;
  label?: string;
  className?: string;
  style?: React.CSSProperties;
};

export function StartLessonButton({ lessonId, label, className, style }: Props = {}) {
  const router = useRouter();
  const t = useTranslations();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function handleStart() {
    setBusy(true);
    setFailed(false);
    try {
      const response = await fetch("/api/lessons/start", {
        method: "POST",
        headers: lessonId ? { "Content-Type": "application/json" } : {},
        body: lessonId ? JSON.stringify({ lessonId }) : undefined,
      });
      const data = response.ok ? await response.json() : null;
      if (!data?.sessionId) throw new Error(); // caught below → inline error; message unused
      // Navigate to the stable session URL. The session is created/committed by
      // the POST above, so rendering /lessons/<id> is a pure read by id.
      router.push(`/lessons/${data.sessionId}`);
    } catch {
      setBusy(false);
      setFailed(true); // surface the failure instead of a silent dead button
    }
  }

  return (
    <span style={{ display: "inline-flex", flexDirection: "column", gap: 4 }}>
      <button className={className ?? "button"} style={style} onClick={handleStart} disabled={busy}>
        {busy ? t("common.starting") : (label ?? t("dashboard.startNextLesson"))}
      </button>
      {failed ? (
        <span className="small" role="alert" style={{ color: "var(--danger)" }}>
          {t("common.startError")}
        </span>
      ) : null}
    </span>
  );
}
