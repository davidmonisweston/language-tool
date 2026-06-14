import { getItemDetail } from "@/lib/logic";
import { requireAuth } from "@/lib/auth/session";
import { getTranslations } from "next-intl/server";

export const dynamic = "force-dynamic";

export default async function ItemDetailPage({ params }: { params: Promise<{ itemId: string }> }) {
  const userId = await requireAuth();

  const { itemId } = await params;
  const detail = await getItemDetail(itemId, userId);
  const t = await getTranslations("item");
  return (
    <div className="page">
      <section className="hero">
        <span className="pill">{detail.item.cefr}</span>
        <h1 style={{ marginTop: 12 }}>{detail.item.text}</h1>
        <p>{detail.item.translation}</p>
      </section>

      <section className="grid cols-2">
        <article className="card stack">
          <h2>{t("notesHeading")}</h2>
          <p>{detail.item.notes}</p>
          <p className="muted small">{t("metaLine", { lemma: detail.item.lemma, pos: detail.item.pos, source: detail.item.source })}</p>
          {detail.item.audioUrl ? (
            <audio controls preload="none">
              <source src={detail.item.audioUrl} />
              {t("audioUnsupported")}
            </audio>
          ) : <p className="muted small">{t("audioPlaceholder")}</p>}
        </article>
        <article className="card stack">
          <h2>{t("reviewHistoryHeading")}</h2>
          <ul className="list">
            {detail.reviewHistory.map((review) => (
              <li key={review.id} className="list-item">
                <div className="row">
                  <span>{review.status}</span>
                  <span className="small muted">{t("intervalDays", { n: review.intervalDays })}</span>
                </div>
              </li>
            ))}
          </ul>
        </article>
      </section>

      <section className="grid cols-2">
        <article className="card stack">
          <h2>{t("learnerErrorsHeading")}</h2>
          <ul className="list">
            {detail.learnerErrors.length ? detail.learnerErrors.map((error) => (
              <li key={error.id} className="list-item">
                <strong>{error.errorType}</strong>
                <p className="small muted">{error.recentExamples.join(" | ")}</p>
              </li>
            )) : <li className="list-item">{t("learnerErrorsEmpty")}</li>}
          </ul>
        </article>
        <article className="card stack">
          <h2>{t("attemptHistoryHeading")}</h2>
          <ul className="list">
            {detail.attempts.length ? detail.attempts.map((attempt) => (
              <li key={attempt.id} className="list-item">
                <div className="row">
                  <span>{attempt.communicativeSuccess ? t("communicativeSuccess") : t("needsRepair")}</span>
                  <span className="small muted">{attempt.targetError}</span>
                </div>
                <p className="small muted">{attempt.inputText}</p>
              </li>
            )) : <li className="list-item">{t("attemptsEmpty")}</li>}
          </ul>
        </article>
      </section>
    </div>
  );
}
