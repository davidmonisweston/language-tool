import { NextRequest, NextResponse } from "next/server";
import { submitReviewAttempt } from "@/lib/logic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ itemId: string }> }) {
  const body = await request.json();
  const { itemId } = await params;
  return NextResponse.json(await submitReviewAttempt(itemId, body.inputText ?? ""));
}
