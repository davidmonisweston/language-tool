import { ReviewQueue } from "@/components/review-queue";
import { getReviewsQueue } from "@/lib/logic";
import { requireAuth } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function ReviewsPage() {
  const userId = await requireAuth();
  const items = await getReviewsQueue(userId);
  return (
    <div className="page">
      <section className="hero">
        <span className="pill">Review Queue</span>
        <h1 style={{ marginTop: 12 }}>Due, failed, and mixed review items</h1>
        <p>Overdue items outrank new content, and failed items return sooner than successful ones.</p>
      </section>
      <section className="card">
        <ReviewQueue items={items} />
      </section>
    </div>
  );
}
