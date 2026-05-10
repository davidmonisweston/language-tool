import { getProgressMap } from "@/lib/logic";

export const dynamic = "force-dynamic";

const bandColors: Record<string, string> = {
  "Intro": "#68D391",
  "A1 Review": "#4299E1",
  "A2 Consolidation": "#9F7AEA",
  "B1 Bridge": "#F6AD55",
};

export default async function ProgressPage() {
  const sections = await getProgressMap();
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
            </article>
          );
        })}
      </div>
    </div>
  );
}
