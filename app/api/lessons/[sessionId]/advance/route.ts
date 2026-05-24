import { NextRequest, NextResponse } from "next/server";
import { advanceLesson } from "@/lib/logic";
import { saveLessonSession, syncReviewSchedules, readState } from "@/lib/store";
import { getCurrentUserId } from "@/lib/auth/session";
import { getActiveCohortContext } from "@/lib/auth/context";
import { initialState } from "@/lib/data";
import { FSRSGrade } from "@/lib/types";
import { emit } from "@/lib/analytics/events";
import { getRequestContext } from "@/app/_lib/withRequestContext";

export async function POST(request: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  const body = await request.json().catch(() => ({}));
  const grade = [1, 2, 3, 4].includes(body.grade) ? (body.grade as FSRSGrade) : undefined;

  // Snapshot the current exercise's target items before advancing so we know
  // which review schedules were just updated.
  const preState = await readState();
  const preSession = preState.lessonSessions.find((s) => s.id === sessionId);
  const preLessonId = preSession?.lessonId;
  const preExercise = preLessonId
    ? (() => {
        const lesson = preState.lessons.find((l) => l.id === preLessonId);
        if (!lesson) return null;
        return preState.exercises.find((e) => e.id === lesson.exerciseIds[preSession!.currentStepIndex]) ?? null;
      })()
    : null;

  const result = await advanceLesson(sessionId, grade);

  // Dual-write to Supabase for authenticated users.
  const userId = await getCurrentUserId();
  if (userId) {
    const postState = await readState();
    const session = postState.lessonSessions.find((s) => s.id === sessionId);

    // Sync FSRS state for items touched by this advance step.
    const affectedItemIds = preExercise?.targetItemIds ?? [];
    if (affectedItemIds.length > 0) {
      await syncReviewSchedules(userId, affectedItemIds, postState.reviewSchedules, grade ?? 3);
    }

    // On lesson completion, also sync any remaining lesson items that were
    // initialised during the completion sweep.
    if (result.completed && preLessonId) {
      const lesson = initialState.lessons.find((l) => l.id === preLessonId);
      const allItemIds = lesson?.itemIds ?? [];
      const remaining = allItemIds.filter((id) => !affectedItemIds.includes(id));
      if (remaining.length > 0) {
        await syncReviewSchedules(userId, remaining, postState.reviewSchedules, grade ?? 3);
      }
    }

    // Persist lesson completion status.
    if (result.completed && session) {
      const cohortCtx = await getActiveCohortContext(userId);
      await saveLessonSession({ ...session, userId }, cohortCtx);

      const ctx = await getRequestContext(request);
      await emit("lesson_completed", ctx, {
        sessionId,
        lessonId: preLessonId,
        totalSteps: session.completedStepIds.length,
      });
    }
  }

  return NextResponse.json(result);
}
