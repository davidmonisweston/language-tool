import { NextRequest, NextResponse } from "next/server";
import { advanceLesson } from "@/lib/logic";
import { FSRSGrade } from "@/lib/types";

export async function POST(request: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  const body = await request.json().catch(() => ({}));
  const grade = [1, 2, 3, 4].includes(body.grade) ? (body.grade as FSRSGrade) : undefined;
  return NextResponse.json(await advanceLesson(sessionId, grade));
}
