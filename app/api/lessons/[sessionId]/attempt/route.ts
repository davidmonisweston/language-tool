import { NextRequest, NextResponse } from "next/server";
import { submitLessonAttempt } from "@/lib/logic";
import { recordStepAttempt } from "@/lib/store";
import { getCurrentUserId } from "@/lib/auth/session";
import { initialState } from "@/lib/data";

export async function POST(request: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  try {
    const { exerciseId, inputText, inputAudioUrl, audioBase64, latencyMs } = await request.json();
    const { sessionId } = await params;

    const result = await submitLessonAttempt(sessionId, { exerciseId, inputText, inputAudioUrl, audioBase64, latencyMs });

    // Dual-write step attempt to Supabase for authenticated users.
    const userId = await getCurrentUserId();
    if (userId) {
      const exercise = initialState.exercises.find((e) => e.id === exerciseId);
      await recordStepAttempt(
        { ...result.attempt, id: crypto.randomUUID(), userId },
        { lessonAttemptId: sessionId, stepType: exercise?.stepType ?? "unknown" }
      );
    }

    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "The lesson server could not grade that answer.";
    const status = message.includes("Session not found") || message.includes("Exercise not found") ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
