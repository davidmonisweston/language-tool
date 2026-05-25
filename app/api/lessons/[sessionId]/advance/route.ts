import { NextResponse } from "next/server";
import { advanceLesson } from "@/lib/logic";
import { withApiAuth } from "@/app/_lib/withApiAuth";
import { FSRSGrade } from "@/lib/types";
import { emit } from "@/lib/analytics/events";
import { getRequestContext } from "@/app/_lib/withRequestContext";

export const POST = withApiAuth<{ sessionId: string }>(async (request, { params, userId }) => {
  const body = await request.json().catch(() => ({}));
  const grade = [1, 2, 3, 4].includes(body.grade) ? (body.grade as FSRSGrade) : undefined;

  const result = await advanceLesson(params.sessionId, userId, grade);

  const ctx = await getRequestContext(request);
  if (result.completed) {
    await emit("lesson_completed", ctx, {
      sessionId: params.sessionId,
      lessonId: result.lessonId,
    });
  }

  return NextResponse.json(result);
});
