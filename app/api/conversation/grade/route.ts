import { NextResponse } from "next/server";
import { gradeConversation, ConversationMessage } from "@/lib/providers/conversation";
import {
  getAppStateForUser,
  recordStepAttempt,
  saveLessonSession,
} from "@/lib/store";
import { Attempt, FeedbackEvent } from "@/lib/types";
import { withApiAuth } from "@/app/_lib/withApiAuth";
import { badRequest, handleApiError } from "@/app/_lib/api";
import { CapExceededError } from "@/lib/limits";
import { sendCapWarning } from "@/lib/email/send";
import { emit } from "@/lib/analytics/events";
import { getRequestContext } from "@/app/_lib/withRequestContext";
import { getActiveCohortContext } from "@/lib/auth/context";

// Defensive caps so a malicious or buggy client cannot inflate the prompt
// payload. The UI never legitimately exceeds these by an order of magnitude.
const MAX_TRANSCRIPT_TURNS = 30;
const MAX_TRANSCRIPT_CHARS_PER_TURN = 1_000;
const MAX_SCENARIO_CHARS = 2_000;
const MAX_REQUIRED_WORDS = 30;

export const POST = withApiAuth(async (request, { userId }) => {
  const body = await request.json() as {
    sessionId?: string;
    exerciseId?: string;
    transcript?: ConversationMessage[];
    scenario?: string;
    targetGrammarNote?: string;
    requiredWords?: string[];
  };

  const { sessionId, exerciseId, scenario, targetGrammarNote, requiredWords } = body;
  const transcript = body.transcript ?? [];

  if (!sessionId || !exerciseId) {
    return badRequest("unknown", "sessionId and exerciseId are required.");
  }
  if (typeof scenario !== "string" || scenario.length === 0 || scenario.length > MAX_SCENARIO_CHARS) {
    return badRequest("unknown", "Invalid scenario.");
  }
  if (!Array.isArray(transcript) || transcript.length > MAX_TRANSCRIPT_TURNS) {
    return badRequest("unknown", `Transcript must have at most ${MAX_TRANSCRIPT_TURNS} turns.`);
  }
  for (const turn of transcript) {
    if (typeof turn?.text !== "string" || turn.text.length > MAX_TRANSCRIPT_CHARS_PER_TURN) {
      return badRequest("unknown", "Transcript contains an invalid or oversized turn.");
    }
  }
  if (requiredWords && (!Array.isArray(requiredWords) || requiredWords.length > MAX_REQUIRED_WORDS)) {
    return badRequest("unknown", "Too many required words.");
  }

  // Confirm the caller actually owns this session before grading or
  // recording anything. getAppStateForUser is scoped to `userId`, so a
  // missing session here means the user is referencing somebody else's id.
  const state = await getAppStateForUser(userId);
  const session = state.lessonSessions.find(s => s.id === sessionId);
  // Defence in depth: even in the (rare) file-store mode where state is
  // shared across users, refuse to operate on a session that does not
  // belong to the caller.
  if (!session || (session.userId && session.userId !== userId)) {
    return NextResponse.json(
      { ok: false, errorCode: "not_found", learnerMessage: "Session not found." },
      { status: 404 }
    );
  }

  const cohortCtx = await getActiveCohortContext(userId);

  let grade;
  try {
    grade = await gradeConversation(
      transcript,
      scenario,
      targetGrammarNote,
      requiredWords,
      { userId, organisationId: cohortCtx.organisationId, cohortId: cohortCtx.cohortId }
    );
  } catch (error) {
    if (error instanceof CapExceededError) {
      const ctx = await getRequestContext(request).catch(() => null);
      if (ctx) await emit("cap_hit", ctx, { errorCode: error.errorCode });
      sendCapWarning({ userId, errorCode: error.errorCode, resetsAt: error.resetsAt }).catch(() => {});
    }
    return handleApiError(error);
  }

  const learnerText = transcript.filter(m => m.role === "learner").map(m => m.text).join(" | ");
  const attemptId = crypto.randomUUID();
  const nowIso = new Date().toISOString();

  const attempt: Attempt = {
    id: attemptId,
    sessionId,
    exerciseId,
    userId,
    inputText: learnerText,
    inputAudioUrl: null,
    correctnessScore: grade.score,
    communicativeSuccess: grade.communicativeSuccess,
    targetError: "none",
    retryCount: 0,
    latencyMs: 0,
    createdAt: nowIso,
  };

  const feedback: FeedbackEvent = {
    id: `feedback-${attemptId}`,
    attemptId,
    gradingSource: "anthropic",
    hint: grade.hint,
    retryRequested: false,
    modelAnswer: transcript.filter(m => m.role === "tutor").at(-1)?.text ?? "",
    explanation: grade.explanation,
    correctionNote: grade.correctionNote ?? undefined,
    conversationFeedback: grade.detail,
    nextAction: grade.score >= 0.7 ? "advance" : "compare_model",
  };

  // Persist the step attempt and the updated session in parallel — both
  // writes are independent and safe to interleave.
  const updatedSession = {
    ...session,
    completedStepIds: Array.from(new Set([...session.completedStepIds, exerciseId])),
    updatedAt: nowIso,
  };

  await Promise.all([
    recordStepAttempt(attempt, { lessonAttemptId: sessionId, stepType: "conversation" }),
    saveLessonSession(updatedSession, {
      organisationId: cohortCtx.organisationId,
      cohortId: cohortCtx.cohortId,
    }),
  ]);

  const ctx = await getRequestContext(request);
  await emit("conversation_graded", ctx, {
    sessionId, exerciseId, score: grade.score, communicativeSuccess: grade.communicativeSuccess,
  });

  return NextResponse.json({ ok: true, attempt, feedback });
});
