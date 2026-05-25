import { NextResponse } from "next/server";
import { jumpToStep } from "@/lib/logic";
import { withApiAuth } from "@/app/_lib/withApiAuth";
import { badRequest } from "@/app/_lib/api";

export const POST = withApiAuth<{ sessionId: string }>(async (request, { params, userId }) => {
  const { targetIndex } = await request.json();
  if (typeof targetIndex !== "number" || !Number.isInteger(targetIndex) || targetIndex < 0) {
    return badRequest("unknown", "Invalid target index.");
  }
  return NextResponse.json(await jumpToStep(params.sessionId, targetIndex, userId));
});
