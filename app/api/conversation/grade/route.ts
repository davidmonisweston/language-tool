import { NextRequest, NextResponse } from "next/server";
import { gradeConversation, ConversationMessage } from "@/lib/providers/conversation";
import { readState, writeState, recordStepAttempt } from "@/lib/store";
import { getCurrentUserId } from "@/lib/auth/session";
import { DEMO_USER_ID } from "@/lib/data";
import { Attempt, FeedbackEvent } from "@/lib/types";
import { handleApiError } from "@/app/_lib/api";
import { CapExceededError } from "@/lib/limits";
import { sendCapWarning } from "@/lib/email/send";
import { emit } from "@/lib/analytics/events";
import { getRequestContext } from "@/app/_lib/withRequestContext";

export async function POST(request: NextRequest) {
  try {
    const { sessionId, exerciseId, transcript, scenario, targetGrammarNote, requiredWords } = await request.json() as {
      sessionId: string;
      exerciseId: string;
      transcript: ConversationMessage[];
      scenario: string;
      targetGrammarNote?: string;
      requiredWords?: string[];
    };

    const userId = await getCurrentUserId();
    const grade = await gradeConversation(
      transcript,
      scenario,
      targetGrammarNote,
      requiredWords,
      userId ? { userId } : undefined
    );

    const state = await readState();
    const learnerText = transcript.filter(m => m.role === "learner").map(m => m.text).join(" | ");

    const attempt: Attempt = {
      id: `attempt-${Date.now()}`,
      sessionId,
      exerciseId,
      userId: DEMO_USER_ID,
      inputText: learnerText,
      inputAudioUrl: null,
      correctnessScore: grade.score,
      communicativeSuccess: grade.communicativeSuccess,
      targetError: "none",
      retryCount: 0,
      latencyMs: 0,
      createdAt: new Date().toISOString(),
    };

    const feedback: FeedbackEvent = {
      id: `feedback-${Date.now()}`,
      attemptId: attempt.id,
      gradingSource: "anthropic",
      hint: grade.hint,
      retryRequested: false,
      modelAnswer: transcript.filter(m => m.role === "tutor").at(-1)?.text ?? "",
      explanation: grade.explanation,
      correctionNote: grade.correctionNote ?? undefined,
      nextAction: grade.score >= 0.7 ? "advance" : "compare_model",
    };

    const session = state.lessonSessions.find(s => s.id === sessionId);
    if (session) {
      session.completedStepIds = Array.from(new Set([...session.completedStepIds, exerciseId]));
      session.updatedAt = new Date().toISOString();
    }

    state.attempts.push(attempt);
    state.feedbackEvents.push(feedback);
    await writeState(state);

    // Dual-write step attempt to Supabase for authenticated users.
    if (userId) {
      await recordStepAttempt(
        { ...attempt, id: crypto.randomUUID(), userId },
        { lessonAttemptId: sessionId, stepType: "conversation" }
      );
    }

    if (userId) {
      const ctx = await getRequestContext(request);
      await emit("conversation_graded", ctx, {
        sessionId, exerciseId, score: grade.score, communicativeSuccess: grade.communicativeSuccess,
      });
    }

    return NextResponse.json({ ok: true, attempt, feedback });
  } catch (error) {
    if (error instanceof CapExceededError) {
      const userId = await getCurrentUserId().catch(() => null);
      if (userId) {
        sendCapWarning({ userId, errorCode: error.errorCode, resetsAt: error.resetsAt }).catch(() => {});
      }
    }
    return handleApiError(error);
  }
}
