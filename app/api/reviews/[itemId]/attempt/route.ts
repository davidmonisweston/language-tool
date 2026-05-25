import { NextResponse } from "next/server";
import { submitReviewAttempt } from "@/lib/logic";
import { withApiAuth } from "@/app/_lib/withApiAuth";
import { FSRSGrade } from "@/lib/types";

export const POST = withApiAuth<{ itemId: string }>(async (request, { params, userId }) => {
  const body = await request.json();
  const grade = [1, 2, 3, 4].includes(body.grade) ? (body.grade as FSRSGrade) : undefined;
  return NextResponse.json(await submitReviewAttempt(params.itemId, body.inputText ?? "", userId, grade));
});
