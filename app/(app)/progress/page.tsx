import { getProgressMap } from "@/lib/logic";
import { requireAuth } from "@/lib/auth/session";
import { QuickStartButton } from "@/components/quick-start-button";

export const dynamic = "force-dynamic";

const bandColors: Record<string, string> = {
  "Intro": "#68D391",
  "A1 Review": "#4299E1",
  "A2 Consolidation": "#9F7AEA",
  "B1 Bridge": "#F6AD55",
};

const skillIcons: Record<string, string> = {
  reading: "📖",
  listening: "🎧",
  speaking: "🎤",
  writing: "✍️",
};

export default async function ProgressPage() {
  const userId = await requireAuth();
  const sections = await getProgressMap(userId);
  return (
    <div className="page">
      <section className="hero">
        <span className="pill">Progress Map</span>
        <h1>Your Dutch journey</h1>
        <p>Complete all lessons in a band to unlock the next level. B1 unlocks after A2 is complete.</p>
      </section>

      <div className="grid cols-2">
        {sections.map((section) => {
          const pct = section.totalLessons
            ? Math.round((section.completedLessons / section.totalLessons) * 100)
            : 0;
          const color = bandColors[section.cefrBand] ?? "var(--primary)";
          const incomplete = section.lessons.filter((l) => !l.completed);
          const done = section.lessons.filter((l) => l.completed);

          return (
            <article key={section.id} className="card stack" style={{ opacity: section.locked ? 0.6 : 1 }}>
              <div className="row between">
                <h2 style={{ fontSize: "1rem" }}>{section.label}</h2>
                {section.locked ? (
                  <span className="pill muted">🔒 Locked</span>
                ) : (
                  <span className="pill" style={{ background: `${color}22`, color }}>{section.cefrBand}</span>
                )}
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div className="progress-bar" style={{ flex: 1 }}>
                  <span style={{ width: `${pct}%`, background: color }} />
                </div>
                <span className="muted small" style={{ flexShrink: 0 }}>
                  {section.completedLessons}/{section.totalLessons}
                </span>
              </div>

              {section.canDos.length > 0 && (
                <ul className="list" style={{ gap: 6 }}>
                  {section.canDos.map((item) => (
                    <li key={item.id} className="list-item" style={{ padding: "10px 14px" }}>
                      <div className="row between">
                        <span style={{ fontSize: "0.85rem", color: "var(--ink-2)" }}>{item.statement}</span>
                        <span style={{ fontSize: "1.1rem", flexShrink: 0 }}>
                          {item.masteryState === "secure" ? "✅" : item.masteryState === "in_progress" ? "🔶" : "⬜"}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {!section.locked && section.lessons.length > 0 && (
                <div className="stack" style={{ gap: 6, marginTop: 4 }}>
                  <p className="small muted" style={{ margin: 0 }}>Lessons</p>
                  <ul className="list" style={{ gap: 4 }}>
                    {incomplete.map((lesson) => (
                      <li key={lesson.id} className="list-item" style={{ padding: "8px 12px" }}>
                        <div className="row between" style={{ gap: 8 }}>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: "0.85rem", fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              ⬜ {lesson.title}
                            </div>
                            {lesson.targetSkills.length > 0 && (
                              <div className="row" style={{ gap: 4, marginTop: 3, flexWrap: "wrap" }}>
                                {lesson.targetSkills.map((s) => (
                                  <span key={s} className="small muted">{skillIcons[s] ?? "•"} {s}</span>
                                ))}
                              </div>
                            )}
                          </div>
                          <QuickStartButton lessonId={lesson.id} label="Start" />
                        </div>
                      </li>
                    ))}
                    {done.map((lesson) => (
                      <li key={lesson.id} className="list-item" style={{ padding: "8px 12px", opacity: 0.7 }}>
                        <div className="row between" style={{ gap: 8 }}>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: "0.85rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              ✅ {lesson.title}
                            </div>
                            {lesson.targetSkills.length > 0 && (
                              <div className="row" style={{ gap: 4, marginTop: 3, flexWrap: "wrap" }}>
                                {lesson.targetSkills.map((s) => (
                                  <span key={s} className="small muted">{skillIcons[s] ?? "•"} {s}</span>
                                ))}
                              </div>
                            )}
                          </div>
                          <QuickStartButton lessonId={lesson.id} label="Revisit" />
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
