import { getItemDetail } from "@/lib/logic";
import { requireAuth } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function ItemDetailPage({ params }: { params: Promise<{ itemId: string }> }) {
  const userId = await requireAuth();

  const { itemId } = await params;
  const detail = await getItemDetail(itemId, userId);
  return (
    <div className="page">
      <section className="hero">
        <span className="pill">{detail.item.cefr}</span>
        <h1 style={{ marginTop: 12 }}>{detail.item.text}</h1>
        <p>{detail.item.translation}</p>
      </section>

      <section className="grid cols-2">
        <article className="card stack">
          <h2>Item notes</h2>
          <p>{detail.item.notes}</p>
          <p className="muted small">Lemma: {detail.item.lemma} · POS: {detail.item.pos} · Source: {detail.item.source}</p>
          {detail.item.audioUrl ? (
            <audio controls preload="none">
              <source src={detail.item.audioUrl} />
              Your browser does not support audio playback.
            </audio>
          ) : <p className="muted small">Audio storage path reserved; no local asset shipped in this scaffold.</p>}
        </article>
        <article className="card stack">
          <h2>Review history</h2>
          <ul className="list">
            {detail.reviewHistory.map((review) => (
              <li key={review.id} className="list-item">
                <div className="row">
                  <span>{review.status}</span>
                  <span className="small muted">Interval {review.intervalDays} day(s)</span>
                </div>
              </li>
            ))}
          </ul>
        </article>
      </section>

      <section className="grid cols-2">
        <article className="card stack">
          <h2>Learner errors</h2>
          <ul className="list">
            {detail.learnerErrors.length ? detail.learnerErrors.map((error) => (
              <li key={error.id} className="list-item">
                <strong>{error.errorType}</strong>
                <p className="small muted">{error.recentExamples.join(" | ")}</p>
              </li>
            )) : <li className="list-item">No learner-specific error examples stored for this item yet.</li>}
          </ul>
        </article>
        <article className="card stack">
          <h2>Attempt history</h2>
          <ul className="list">
            {detail.attempts.length ? detail.attempts.map((attempt) => (
              <li key={attempt.id} className="list-item">
                <div className="row">
                  <span>{attempt.communicativeSuccess ? "Communicative success" : "Needs repair"}</span>
                  <span className="small muted">{attempt.targetError}</span>
                </div>
                <p className="small muted">{attempt.inputText}</p>
              </li>
            )) : <li className="list-item">No attempts logged yet for this item.</li>}
          </ul>
        </article>
      </section>
    </div>
  );
}
