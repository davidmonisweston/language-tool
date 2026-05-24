import { LessonPlayer } from "@/components/lesson-player";
import { startLesson, getSessionView } from "@/lib/logic";

export const dynamic = "force-dynamic";

export default async function CurrentLessonPage() {
  const { sessionId } = await startLesson(null);
  const sessionView = await getSessionView(sessionId);
  return (
    <LessonPlayer
      lesson={sessionView.lesson}
      session={sessionView.session}
      exercises={sessionView.exercises}
      languageItems={sessionView.languageItems}
    />
  );
}
