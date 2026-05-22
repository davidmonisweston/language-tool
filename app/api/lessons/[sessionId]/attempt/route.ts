import { NextRequest, NextResponse } from "next/server";
import { submitLessonAttempt } from "@/lib/logic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  try {
    const { exerciseId, inputText, inputAudioUrl, audioBase64, latencyMs } = await request.json();
    const { sessionId } = await params;
    return NextResponse.json(await submitLessonAttempt(sessionId, { exerciseId, inputText, inputAudioUrl, audioBase64, latencyMs }));
  } catch (error) {
    const message = error instanceof Error ? error.message : "The lesson server could not grade that answer.";
    const status = message.includes("Session not found") || message.includes("Exercise not found") ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
