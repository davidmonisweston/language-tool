import { NextResponse } from "next/server";
import { getItemDetail } from "@/lib/logic";
import { withApiAuth } from "@/app/_lib/withApiAuth";

export const GET = withApiAuth<{ itemId: string }>(async (_request, { params, userId }) => {
  return NextResponse.json(await getItemDetail(params.itemId, userId));
});
