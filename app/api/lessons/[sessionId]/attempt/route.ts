import { NextRequest, NextResponse } from "next/server";
import { submitLessonAttempt } from "@/lib/logic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  try {
    const payload = await request.json();
    const { sessionId } = await params;
    return NextResponse.json(await submitLessonAttempt(sessionId, payload));
  } catch (error) {
    const message = error instanceof Error ? error.message : "The lesson server could not grade that answer.";
    const status = message.includes("Session not found") || message.includes("Exercise not found") ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
