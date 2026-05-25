import { NextResponse } from "next/server";
import { getProgressMap } from "@/lib/logic";
import { withApiAuth } from "@/app/_lib/withApiAuth";

export const GET = withApiAuth(async (_request, { userId }) => {
  return NextResponse.json(await getProgressMap(userId));
});
