"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function StartLessonButton({ lessonId, label }: { lessonId?: string; label?: string } = {}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function handleStart() {
    setBusy(true);
    const response = await fetch("/api/lessons/start", {
      method: "POST",
      headers: lessonId ? { "Content-Type": "application/json" } : {},
      body: lessonId ? JSON.stringify({ lessonId }) : undefined,
    });
    const data = await response.json();
    router.push(`/lessons/${data.sessionId}`);
  }

  return (
    <button className="button" onClick={handleStart} disabled={busy}>
      {busy ? "Starting..." : (label ?? "Start next lesson")}
    </button>
  );
}
