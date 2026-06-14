import { getTranslations } from "next-intl/server";
import { requireAuth } from "@/lib/auth/session";
import { getAppStateForUser } from "@/lib/store";
import { ChunkReviewPlayer, type ReviewCard } from "@/components/chunk-review-player";
import type { LearnerChunkProgress, ScenarioChunk } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function ReviewPage() {
  const t = await getTranslations("chunkReview");
  const userId = await requireAuth();
  const state = await getAppStateForUser(userId);
  const now = new Date();

  const dueProgress = state.learnerChunkProgress.filter(
    (lcp) => lcp.userId === userId && lcp.dueAt !== null && new Date(lcp.dueAt) <= now
  );

  const chunkMap = new Map<string, ScenarioChunk>(
    state.scenarioChunks.map((c) => [c.id, c])
  );

  const cards: ReviewCard[] = dueProgress
    .map((lcp: LearnerChunkProgress) => {
      const chunk = chunkMap.get(lcp.scenarioChunkId);
      if (!chunk) return null;
      const mode: "recognition" | "production" =
        lcp.recognition <= lcp.production ? "recognition" : "production";
      return { chunk, lcp, mode };
    })
    .filter((c): c is ReviewCard => c !== null);

  // Group by scenario for the summary header
  const byScenario = new Map<string, ReviewCard[]>();
  for (const card of cards) {
    const group = byScenario.get(card.chunk.scenarioId) ?? [];
    group.push(card);
    byScenario.set(card.chunk.scenarioId, group);
  }

  return (
    <div className="page">
      <section className="hero">
        <h1>{t("page.heading")}</h1>
        <p>{t("page.subheading")}</p>
      </section>

      {cards.length === 0 ? (
        <div className="card stack">
          <p>{t("page.noDue")}</p>
          <a href="/dashboard" className="button secondary" style={{ alignSelf: "flex-start" }}>{t("page.backToDashboard")}</a>
        </div>
      ) : (
        <>
          <div className="card" style={{ padding: "12px 16px" }}>
            <div className="row between wrap" style={{ gap: 8 }}>
              <span>
                <strong>{cards.length}</strong> {t("page.cardsDue", { count: cards.length })}
                {byScenario.size > 1 ? <> {t("page.acrossScenarios", { count: byScenario.size })}</> : null}
              </span>
              <div className="row wrap" style={{ gap: 6 }}>
                {[...byScenario.entries()].map(([scenarioId, group]) => {
                  const label = state.scenarios.find((s) => s.id === scenarioId)?.label ?? scenarioId;
                  return (
                    <span key={scenarioId} className="pill muted" style={{ fontSize: "0.78rem" }}>
                      {label} · {group.length}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>

          <ChunkReviewPlayer cards={cards} />
        </>
      )}
    </div>
  );
}
