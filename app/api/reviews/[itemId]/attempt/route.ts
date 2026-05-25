import { NextRequest, NextResponse } from "next/server";
import { submitReviewAttempt } from "@/lib/logic";
import { getCurrentUserId } from "@/lib/auth/session";
import { FSRSGrade } from "@/lib/types";

export async function POST(request: NextRequest, { params }: { params: Promise<{ itemId: string }> }) {
  const body = await request.json();
  const { itemId } = await params;
  const grade = [1, 2, 3, 4].includes(body.grade) ? (body.grade as FSRSGrade) : undefined;
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await submitReviewAttempt(itemId, body.inputText ?? "", userId, grade));
}
