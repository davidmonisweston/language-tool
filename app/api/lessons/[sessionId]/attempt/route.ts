import { NextRequest, NextResponse } from "next/server";
import { submitLessonAttempt } from "@/lib/logic";
import {
  recordStepAttempt,
  recordWritingSubmission,
  recordAiFeedback,
  recordSpeakingAttempt,
  recordPronunciationAssessment,
} from "@/lib/store";
import { getCurrentUserId } from "@/lib/auth/session";
import { getDefaultLocale } from "@/lib/languages";
import { initialState } from "@/lib/data";
import { CapExceededError, WRITING_MAX_CHARS, AUDIO_MAX_BASE64_BYTES } from "@/lib/limits";
import { emit } from "@/lib/analytics/events";
import { getRequestContext } from "@/app/_lib/withRequestContext";

export async function POST(request: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  try {
    const { exerciseId, inputText, inputAudioUrl, audioBase64, latencyMs } = await request.json();
    const { sessionId } = await params;

    // A10.4 — Server-side input size caps
    if (inputText && inputText.length > WRITING_MAX_CHARS) {
      return NextResponse.json(
        { error: `Writing submission exceeds the ${WRITING_MAX_CHARS}-character limit.` },
        { status: 400 }
      );
    }
    if (audioBase64 && audioBase64.length > AUDIO_MAX_BASE64_BYTES) {
      return NextResponse.json(
        { error: "Audio submission is too long. Please record a shorter clip." },
        { status: 400 }
      );
    }

    const userId = await getCurrentUserId();
    const result = await submitLessonAttempt(
      sessionId,
      { exerciseId, inputText, inputAudioUrl, audioBase64, latencyMs },
      userId ? { userId } : undefined
    );

    // Dual-write to Supabase for authenticated users.
    if (userId) {
      const ctx = await getRequestContext(request);
      const exercise = initialState.exercises.find((e) => e.id === exerciseId);
      const lesson = exercise ? initialState.lessons.find((l) => l.id === exercise.lessonId) : null;
      const stepAttemptId = crypto.randomUUID();

      // 1. step_attempts row
      await recordStepAttempt(
        { ...result.attempt, id: stepAttemptId, userId },
        { lessonAttemptId: sessionId, stepType: exercise?.stepType ?? "unknown" }
      );

      // 2. writing_submissions + ai_feedback for AI-graded exercises
      if (result.feedback.gradingSource === "anthropic" && exercise) {
        const languageId = exercise.languageId ?? "nl";

        await emit("writing_submitted", ctx, {
          exerciseId, sessionId, languageId, charCount: (inputText ?? "").length,
        });

        const wsId = await recordWritingSubmission({
          stepAttemptId,
          userId,
          languageId,
          prompt: exercise.prompt,
          submissionText: inputText ?? "",
          cefrTarget: lesson?.cefrBand,
        });
        if (wsId) {
          await recordAiFeedback({
            writingSubmissionId: wsId,
            model: process.env.ANTHROPIC_MODEL ?? "claude-haiku-4-5-20251001",
            score: result.attempt.correctnessScore,
            feedbackJson: {
              hint: result.feedback.hint,
              explanation: result.feedback.explanation,
              correctionNote: result.feedback.correctionNote,
              errors: (result.feedback as unknown as Record<string, unknown>).errors,
              confirmedTerms: result.feedback.confirmedTerms,
            },
            feedbackText: result.feedback.explanation,
          });
          await emit("ai_feedback_received", ctx, {
            exerciseId, sessionId, score: result.attempt.correctnessScore,
          });
        }
      }

      // 3. speaking_attempts + pronunciation_assessments for pronunciation exercises
      if (result.pronunciationResult && exercise?.pronunciationRef) {
        await emit("pronunciation_submitted", ctx, { exerciseId, sessionId });

        const locale = await getDefaultLocale(exercise.languageId ?? "nl");
        const saId = await recordSpeakingAttempt({
          stepAttemptId,
          userId,
          languageId: exercise.languageId ?? "nl",
          promptText: exercise.prompt,
          expectedText: exercise.pronunciationRef,
        });
        if (saId) {
          const pr = result.pronunciationResult;
          await recordPronunciationAssessment({
            speakingAttemptId: saId,
            locale,
            overallAccuracy: pr.scores.accuracy,
            fluencyScore: pr.scores.fluency,
            completenessScore: pr.scores.completeness,
            prosodyScore: pr.scores.prosody,
            wordScores: pr.words,
            rawProviderJson: pr,
          });
          await emit("pronunciation_feedback_received", ctx, {
            exerciseId, sessionId, accuracy: pr.scores.accuracy,
          });
        }
      }

      // 4. step_completed event
      await emit("step_completed", ctx, {
        exerciseId,
        sessionId,
        score: result.attempt.correctnessScore,
        gradingSource: result.feedback.gradingSource,
      });
    }

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof CapExceededError) {
      // Emit cap_hit event (best-effort — userId may be available even in error path)
      const userId = await getCurrentUserId().catch(() => null);
      if (userId) {
        const ctx = await getRequestContext(request).catch(() => ({ userId, requestId: undefined, organisationId: null, cohortId: null }));
        await emit("cap_hit", ctx, { errorCode: error.errorCode });
      }
      return NextResponse.json(
        { error: error.learnerMessage, errorCode: error.errorCode, resetsAt: error.resetsAt?.toISOString() },
        { status: 429 }
      );
    }
    const message = error instanceof Error ? error.message : "The lesson server could not grade that answer.";
    const status = message.includes("Session not found") || message.includes("Exercise not found") ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
