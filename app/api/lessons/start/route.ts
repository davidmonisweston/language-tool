import { NextRequest, NextResponse } from "next/server";
import { startLesson } from "@/lib/logic";
import { saveLessonSession } from "@/lib/store";
import { getCurrentUserId } from "@/lib/auth/session";
import { getActiveCohortContext } from "@/lib/auth/context";
import { initialState } from "@/lib/data";
import { emit } from "@/lib/analytics/events";
import { getRequestContext } from "@/app/_lib/withRequestContext";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const sessionId = crypto.randomUUID();

  const result = await startLesson(body?.lessonId ?? null, { sessionId });

  // Dual-write to Supabase for authenticated users. Resumed sessions already
  // have a lesson_attempts row from their original start call.
  if (!result.resumed) {
    const userId = await getCurrentUserId();
    if (userId) {
      const cohortCtx = await getActiveCohortContext(userId);
      const lesson = initialState.lessons.find((l) => l.id === result.lessonId);
      const now = new Date().toISOString();
      await saveLessonSession(
        {
          id: result.sessionId,
          userId,
          lessonId: result.lessonId,
          currentStepIndex: 0,
          state: "active",
          completedStepIds: [],
          retryCounts: {},
          isReview: result.isReview ?? false,
          createdAt: now,
          updatedAt: now,
        },
        { ...cohortCtx, languageId: lesson?.languageId ?? "nl" }
      );

      const ctx = await getRequestContext(request);
      await emit("lesson_started", ctx, {
        lessonId: result.lessonId,
        sessionId: result.sessionId,
        isReview: result.isReview ?? false,
      });
    }
  }

  return NextResponse.json(result);
}
