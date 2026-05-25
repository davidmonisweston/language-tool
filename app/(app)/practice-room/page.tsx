import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAuth } from "@/lib/auth/session";
import { DEFAULT_FEATURES } from "@/lib/config/features";
import { initialState } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function PracticeRoomPage() {
  await requireAuth();

  if (!DEFAULT_FEATURES.scenarioMode) {
    notFound();
  }

  const scenarios = initialState.lessons.filter(
    (l) => l.lessonGenre === "scenario_attempt" && l.published
  );

  const sectionLabels: Record<string, string> = {
    "b1-ch-2": "Work & professional life",
    "b1-ch-4": "Health & appointments",
    "b1-ch-8": "Social relationships",
  };

  return (
    <div className="page">
      <section className="hero">
        <h1>Practice Room</h1>
        <p className="muted">
          Scenario-based practice — respond naturally to real situations in Dutch.
          Each scenario follows a full feedback loop so you build both accuracy and fluency.
        </p>
      </section>

      <div className="card stack">
        <h2>Available scenarios</h2>
        <ul className="list">
          {scenarios.map((lesson) => (
            <li key={lesson.id} className="list-item">
              <div className="row between" style={{ alignItems: "flex-start", gap: 16 }}>
                <div className="stack" style={{ gap: 4 }}>
                  <div style={{ fontWeight: 600 }}>{lesson.title}</div>
                  <div className="muted small">
                    {sectionLabels[lesson.sectionId] ?? lesson.chapterLabel}
                    {" · "}
                    {lesson.targetSkills.join(", ")}
                  </div>
                </div>
                <Link
                  href={`/lessons/${lesson.id}`}
                  className="button sm"
                  style={{ flexShrink: 0 }}
                >
                  Start →
                </Link>
              </div>
            </li>
          ))}
        </ul>

        {scenarios.length === 0 && (
          <p className="muted">No scenarios available yet.</p>
        )}
      </div>

      <div className="card stack muted" style={{ fontSize: "0.9rem" }}>
        <strong>How it works</strong>
        <p>
          Each scenario gives you a real-life situation in Dutch, asks you to respond
          naturally, then provides targeted feedback on your language — not just whether
          you were right or wrong. You practice the key patterns, then try a short
          free-writing and speaking task before a live conversation round.
        </p>
      </div>
    </div>
  );
}
