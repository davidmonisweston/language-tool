import { NextResponse } from "next/server";
import { startLesson } from "@/lib/logic";
import { withApiAuth } from "@/app/_lib/withApiAuth";
import { emit } from "@/lib/analytics/events";
import { getRequestContext } from "@/app/_lib/withRequestContext";

export const POST = withApiAuth(async (request, { userId }) => {
  const body = await request.json().catch(() => ({}));
  const sessionId = crypto.randomUUID();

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
});
