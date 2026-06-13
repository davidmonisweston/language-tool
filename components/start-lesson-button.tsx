"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Props = {
  lessonId?: string;
  label?: string;
  className?: string;
  style?: React.CSSProperties;
};

export function StartLessonButton({ lessonId, label, className, style }: Props = {}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function handleStart() {
    setBusy(true);
    try {
      const response = await fetch("/api/lessons/start", {
        method: "POST",
        headers: lessonId ? { "Content-Type": "application/json" } : {},
        body: lessonId ? JSON.stringify({ lessonId }) : undefined,
      });
      const data = response.ok ? await response.json() : null;
      if (!data?.sessionId) throw new Error("Could not start the lesson.");
      // Navigate to the stable session URL. The session is created/committed by
      // the POST above, so rendering /lessons/<id> is a pure read by id.
      router.push(`/lessons/${data.sessionId}`);
    } catch {
      setBusy(false); // re-enable so the user can retry
    }
  }

  return (
    <button className={className ?? "button"} style={style} onClick={handleStart} disabled={busy}>
      {busy ? "Starting..." : (label ?? "Start next lesson")}
    </button>
  );
}
