"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

interface Props {
  lessonId: string;
  label: string;
}

export function QuickStartButton({ lessonId, label }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function handleClick() {
    setBusy(true);
    try {
      const res = await fetch("/api/lessons/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lessonId }),
      });
      const data = await res.json();
      router.push(`/lessons/${data.sessionId}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <button className="button secondary" onClick={handleClick} disabled={busy}>
      {busy ? "Starting…" : label}
    </button>
  );
}
