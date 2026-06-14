import { ReviewQueue } from "@/components/review-queue";
import { getReviewsQueue } from "@/lib/logic";
import { requireAuth } from "@/lib/auth/session";
import { getTranslations } from "next-intl/server";

export const dynamic = "force-dynamic";

export default async function ReviewsPage() {
  const userId = await requireAuth();
  const items = await getReviewsQueue(userId);
  const t = await getTranslations("reviews");
  return (
    <div className="page">
      <section className="hero">
        <span className="pill">{t("pill")}</span>
        <h1 style={{ marginTop: 12 }}>{t("heading")}</h1>
        <p>{t("subheading")}</p>
      </section>
      <section className="card">
        <ReviewQueue items={items} />
      </section>
    </div>
  );
}
