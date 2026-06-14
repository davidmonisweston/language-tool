"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { PlacementTask } from "@/lib/types";
import { renderInline } from "@/components/rich-text";
import { useTranslations } from "next-intl";

export function PlacementForm({ tasks }: { tasks: PlacementTask[] }) {
  const t = useTranslations("placement.form");
  const router = useRouter();
  const [assignedBand, setAssignedBand] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const answers = Object.fromEntries(tasks.map((task) => [task.id, String(form.get(task.id) ?? "")]));
    const payload = {
      goal: String(form.get("goal") ?? ""),
      selfRatedCefr: String(form.get("selfRatedCefr") ?? ""),
      duolingoStatus: String(form.get("duolingoStatus") ?? ""),
      lessonLength: String(form.get("lessonLength") ?? ""),
      skillFocus: String(form.get("skillFocus") ?? "").split(",").map((value) => value.trim()).filter(Boolean),
      answers
    };
    const response = await fetch("/api/placement/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await response.json();
    setAssignedBand(data.assignedBand);
    router.refresh();
  }

  return (
    <form className="stack" onSubmit={handleSubmit}>
      <div className="grid cols-2">
        <label className="field">
          {t("goalLabel")}
          <input name="goal" defaultValue="living in NL/BE" />
        </label>
        <label className="field">
          {t("selfRatedCefrLabel")}
          <select name="selfRatedCefr" defaultValue="A1">
            <option>A1</option>
            <option>A2</option>
            <option>B1</option>
          </select>
        </label>
        <label className="field">
          {t("duolingoStatusLabel")}
          <input name="duolingoStatus" defaultValue="Finished sections 1-3" />
        </label>
        <label className="field">
          {t("lessonLengthLabel")}
          <select name="lessonLength" defaultValue="10-15">
            <option value="10-15">{t("lessonLength10")}</option>
            <option value="15-20">{t("lessonLength15")}</option>
          </select>
        </label>
      </div>
      <label className="field">
        {t("skillFocusLabel")}
        <input name="skillFocus" defaultValue="writing,listening" aria-describedby="skill-focus-help" />
      </label>
      <p id="skill-focus-help" className="muted small">
        {t("skillFocusHelp")}
      </p>
      {tasks.map((task) => (
        <label key={task.id} className="field">
          {renderInline(task.prompt)}
          <textarea
            name={task.id}
            rows={3}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            suppressHydrationWarning
          />
        </label>
      ))}
      <div className="row wrap">
        <button type="submit" className="button">
          {t("submit")}
        </button>
        {assignedBand ? <span className="pill">{t("assignedBand", { band: assignedBand })}</span> : null}
      </div>
    </form>
  );
}
