import { NextRequest, NextResponse } from "next/server";
import { startLesson } from "@/lib/logic";
import { getCurrentUserId } from "@/lib/auth/session";
import { emit } from "@/lib/analytics/events";
import { getRequestContext } from "@/app/_lib/withRequestContext";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const sessionId = crypto.randomUUID();

  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const result = await startLesson(userId, body?.lessonId ?? null, { sessionId });

  if (!result.resumed) {
    const ctx = await getRequestContext(request);
    await emit("lesson_started", ctx, {
      lessonId: result.lessonId,
      sessionId: result.sessionId,
      isReview: result.isReview ?? false,
    });
  }

  return NextResponse.json(result);
}
