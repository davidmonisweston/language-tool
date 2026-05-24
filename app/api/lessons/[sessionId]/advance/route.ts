import { NextRequest, NextResponse } from "next/server";
import { advanceLesson } from "@/lib/logic";
import { saveLessonSession } from "@/lib/store";
import { getCurrentUserId } from "@/lib/auth/session";
import { getActiveCohortContext } from "@/lib/auth/context";
import { readState } from "@/lib/store";
import { FSRSGrade } from "@/lib/types";

export async function POST(request: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  const body = await request.json().catch(() => ({}));
  const grade = [1, 2, 3, 4].includes(body.grade) ? (body.grade as FSRSGrade) : undefined;

  const result = await advanceLesson(sessionId, grade);

  // Dual-write session state to Supabase on completion.
  if (result.completed) {
    const userId = await getCurrentUserId();
    if (userId) {
      const state = await readState();
      const session = state.lessonSessions.find((s) => s.id === sessionId);
      if (session) {
        const cohortCtx = await getActiveCohortContext(userId);
        await saveLessonSession({ ...session, userId }, cohortCtx);
      }
    }
  }

  return NextResponse.json(result);
}
