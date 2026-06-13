import { LessonPlayer } from "@/components/lesson-player";
import { startLesson, getSessionView } from "@/lib/logic";
import { requireAuth } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function CurrentLessonPage() {
  const userId = await requireAuth();

  const { sessionId, session } = await startLesson(userId, null);
  // Pass the freshly-created/resumed session straight through: the DB read in
  // getSessionView can lag behind this just-committed write (read-after-write),
  // which previously surfaced as a "Lesson session not found" 500.
  const sessionView = await getSessionView(sessionId, userId, session);
  return (
    <LessonPlayer
      lesson={sessionView.lesson}
      session={sessionView.session}
      exercises={sessionView.exercises}
      languageItems={sessionView.languageItems}
    />
  );
}
