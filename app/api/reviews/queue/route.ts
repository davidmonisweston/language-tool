import { NextResponse } from "next/server";
import { getReviewsQueue } from "@/lib/logic";

export async function GET() {
  return NextResponse.json(await getReviewsQueue());
}
