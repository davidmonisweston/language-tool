"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { PlacementTask } from "@/lib/types";

export function PlacementForm({ tasks }: { tasks: PlacementTask[] }) {
  const router = useRouter();
  const [status, setStatus] = useState<string>("");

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
    setStatus(`Assigned start band: ${data.assignedBand}`);
    router.refresh();
  }

  return (
    <form className="stack" onSubmit={handleSubmit}>
      <div className="grid cols-2">
        <label className="field">
          Goal
          <input name="goal" defaultValue="living in NL/BE" />
        </label>
        <label className="field">
          Self-rated CEFR
          <select name="selfRatedCefr" defaultValue="A1">
            <option>A1</option>
            <option>A2</option>
            <option>B1</option>
          </select>
        </label>
        <label className="field">
          Duolingo status
          <input name="duolingoStatus" defaultValue="Finished sections 1-3" />
        </label>
        <label className="field">
          Preferred lesson length
          <select name="lessonLength" defaultValue="10-15">
            <option value="10-15">10-15 minutes</option>
            <option value="15-20">15-20 minutes</option>
          </select>
        </label>
      </div>
      <label className="field">
        Skill focus
        <input name="skillFocus" defaultValue="writing,listening" aria-describedby="skill-focus-help" />
      </label>
      <p id="skill-focus-help" className="muted small">
        Comma-separated focus tags such as writing, listening, speaking, reading.
      </p>
      {tasks.map((task) => (
        <label key={task.id} className="field">
          {task.prompt}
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
          Submit placement
        </button>
        {status ? <span className="pill">{status}</span> : null}
      </div>
    </form>
  );
}
