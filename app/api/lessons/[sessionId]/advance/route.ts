import { NextRequest, NextResponse } from "next/server";
import { advanceLesson } from "@/lib/logic";
import { getCurrentUserId } from "@/lib/auth/session";
import { FSRSGrade } from "@/lib/types";
import { emit } from "@/lib/analytics/events";
import { getRequestContext } from "@/app/_lib/withRequestContext";

export async function POST(request: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  const body = await request.json().catch(() => ({}));
  const grade = [1, 2, 3, 4].includes(body.grade) ? (body.grade as FSRSGrade) : undefined;

  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const result = await advanceLesson(sessionId, userId, grade);

  const ctx = await getRequestContext(request);
  if (result.completed) {
    await emit("lesson_completed", ctx, {
      sessionId,
      lessonId: result.lessonId,
    });
  }

  return NextResponse.json(result);
}
