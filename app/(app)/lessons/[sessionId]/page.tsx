import { LessonPlayer } from "@/components/lesson-player";
import { getSessionView } from "@/lib/logic";
import { requireAuth } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function LessonSessionPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const userId = await requireAuth();

  const { sessionId } = await params;
  const sessionView = await getSessionView(sessionId, userId);
  return <LessonPlayer lesson={sessionView.lesson} session={sessionView.session} exercises={sessionView.exercises} languageItems={sessionView.languageItems} />;
}
