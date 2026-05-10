"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function StartLessonButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function handleStart() {
    setBusy(true);
    const response = await fetch("/api/lessons/start", { method: "POST" });
    const data = await response.json();
    router.push(`/lessons/${data.sessionId}`);
  }

  return (
    <button className="button" onClick={handleStart} disabled={busy}>
      {busy ? "Starting..." : "Start next lesson"}
    </button>
  );
}
