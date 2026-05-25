import { NextResponse } from "next/server";
import { submitPlacement } from "@/lib/logic";
import { withApiAuth } from "@/app/_lib/withApiAuth";
import { badRequest } from "@/app/_lib/api";

const MAX_GOAL_CHARS = 200;
const MAX_ANSWER_CHARS = 500;

export const POST = withApiAuth(async (request, { userId }) => {
  const payload = await request.json();

  if (payload?.goal && typeof payload.goal === "string" && payload.goal.length > MAX_GOAL_CHARS) {
    return badRequest("input_too_long", `Goal must be at most ${MAX_GOAL_CHARS} characters.`);
  }
  if (payload?.answers && typeof payload.answers === "object") {
    for (const value of Object.values(payload.answers as Record<string, unknown>)) {
      if (typeof value === "string" && value.length > MAX_ANSWER_CHARS) {
        return badRequest("input_too_long", `Each answer must be at most ${MAX_ANSWER_CHARS} characters.`);
      }
    }
  }

  const result = await submitPlacement(userId, payload);
  return NextResponse.json(result);
});
