"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";

interface Props {
  lessonId: string;
  label: string;
}

export function QuickStartButton({ lessonId, label }: Props) {
  const router = useRouter();
  const t = useTranslations("common");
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
      {busy ? t("starting") : label}
    </button>
  );
}
