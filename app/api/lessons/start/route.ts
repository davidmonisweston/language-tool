import { NextRequest, NextResponse } from "next/server";
import { startLesson } from "@/lib/logic";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  return NextResponse.json(await startLesson(body?.lessonId ?? null));
}
