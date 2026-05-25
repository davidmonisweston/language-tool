import { initialState } from "@/lib/data";
import { requireAuth } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function ReviewPage() {
  await requireAuth();

  const now = new Date();
  const { scenarioChunks, learnerChunkProgress } = initialState;

  const dueProgress = learnerChunkProgress.filter(
    (lcp) => lcp.dueAt !== null && new Date(lcp.dueAt) <= now
  );

  const chunkMap = new Map(scenarioChunks.map((c) => [c.id, c]));

  const byScenario = new Map<string, typeof dueProgress>();
  for (const lcp of dueProgress) {
    const chunk = chunkMap.get(lcp.scenarioChunkId);
    if (!chunk) continue;
    const group = byScenario.get(chunk.scenarioId) ?? [];
    group.push(lcp);
    byScenario.set(chunk.scenarioId, group);
  }

  const scenarioLabels: Record<string, string> = {
    "scenario-gemeentehuis": "Gemeentehuis",
    "scenario-huisarts": "Huisarts",
    "scenario-openbaar-vervoer": "Openbaar vervoer",
  };

  return (
    <div className="page">
      <section className="hero">
        <h1>Chunk Review</h1>
        <p>Practice the Dutch scenario phrases that are due for review today.</p>
      </section>

      {dueProgress.length === 0 ? (
        <div className="card stack">
          <p>No chunks are due for review right now — check back later.</p>
        </div>
      ) : (
        <>
          <div className="card stack">
            <p>
              <strong>{dueProgress.length}</strong> chunk{dueProgress.length !== 1 ? "s" : ""} due for review.
            </p>
            <p className="small muted">Interactive review coming soon — for now, read through the phrases below and test yourself mentally.</p>
          </div>

          {[...byScenario.entries()].map(([scenarioId, items]) => (
            <div key={scenarioId} className="card stack">
              <h2>{scenarioLabels[scenarioId] ?? scenarioId}</h2>
              <ul className="list">
                {items.map((lcp) => {
                  const chunk = chunkMap.get(lcp.scenarioChunkId);
                  if (!chunk) return null;
                  const mode = lcp.recognition <= lcp.production ? "recognition" : "production";
                  return (
                    <li key={lcp.scenarioChunkId} className="list-item">
                      <div className="stack" style={{ gap: 4 }}>
                        <div className="row between">
                          <span style={{ fontWeight: 600 }}>{chunk.text}</span>
                          <span className="pill muted" style={{ fontSize: "0.75rem", textTransform: "capitalize" }}>
                            {mode}
                          </span>
                        </div>
                        <span className="small muted">{chunk.englishGloss}</span>
                        <div className="row wrap" style={{ gap: 12 }}>
                          <span className="small">
                            Recognition: <strong>{Math.round(lcp.recognition * 100)}%</strong>
                          </span>
                          <span className="small">
                            Production: <strong>{Math.round(lcp.production * 100)}%</strong>
                          </span>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
