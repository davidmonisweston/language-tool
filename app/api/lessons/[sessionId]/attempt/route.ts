import { NextResponse } from "next/server";
import { submitLessonAttempt, computeMasteryUpdates } from "@/lib/logic";
import { speechAudioIfConsented } from "@/lib/auth/consent";
import {
  recordWritingSubmission,
  recordAiFeedback,
  recordSpeakingAttempt,
  recordPronunciationAssessment,
  getAppStateForUser,
  upsertMasteryState,
} from "@/lib/store";
import { getDefaultLocale, DEFAULT_LANGUAGE_ID } from "@/lib/languages";
import { MODELS } from "@/lib/providers/models";
import { initialState } from "@/lib/data";
import { WRITING_MAX_CHARS, AUDIO_MAX_BASE64_BYTES } from "@/lib/limits";
import { emit } from "@/lib/analytics/events";
import { getRequestContext } from "@/app/_lib/withRequestContext";
import { withApiAuth } from "@/app/_lib/withApiAuth";
import { handleApiError, badRequest } from "@/app/_lib/api";
import { CapExceededError } from "@/lib/limits";
import { sendCapWarning } from "@/lib/email/send";

export const POST = withApiAuth<{ sessionId: string }>(async (request, { params, userId }) => {
  try {
    const { exerciseId, inputText, inputAudioUrl, audioBase64, latencyMs } = await request.json();
    const { sessionId } = params;

    if (inputText && inputText.length > WRITING_MAX_CHARS) {
      return badRequest("input_too_long", `Writing submission exceeds the ${WRITING_MAX_CHARS}-character limit.`);
    }
    if (audioBase64 && audioBase64.length > AUDIO_MAX_BASE64_BYTES) {
      return badRequest("audio_too_large", "Audio submission is too long. Please record a shorter clip.");
    }

    const speech = await speechAudioIfConsented(userId, audioBase64);
    const result = await submitLessonAttempt(
      sessionId,
      { exerciseId, inputText, inputAudioUrl, audioBase64: speech.audioBase64, latencyMs },
      { userId }
    );
    if (speech.consentRequired) {
      result.pronunciationError = "Pronunciation scoring needs your consent to process audio. You can turn on speech processing in Settings.";
    }

    const exercise = initialState.exercises.find((e) => e.id === exerciseId);

    // Analytics and extended observability (core attempt already saved inside submitLessonAttempt).
    {
      const ctx = await getRequestContext(request);
      const lesson = exercise ? initialState.lessons.find((l) => l.id === exercise.lessonId) : null;
      const stepAttemptId = result.attempt.id;

      if (result.feedback.gradingSource === "anthropic" && exercise) {
        const languageId = exercise.languageId ?? DEFAULT_LANGUAGE_ID;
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
            model: result.gradingModel ?? MODELS.anthropicGrading,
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

      if (result.pronunciationResult && exercise?.pronunciationRef) {
        await emit("pronunciation_submitted", ctx, { exerciseId, sessionId });
        const locale = await getDefaultLocale(exercise.languageId ?? DEFAULT_LANGUAGE_ID);
        const saId = await recordSpeakingAttempt({
          stepAttemptId,
          userId,
          languageId: exercise.languageId ?? DEFAULT_LANGUAGE_ID,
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

      await emit("step_completed", ctx, {
        exerciseId,
        sessionId,
        score: result.attempt.correctnessScore,
        gradingSource: result.feedback.gradingSource,
      });
    }

    // B7 — update mastery overlay for authenticated users
    if (userId && exercise) {
      try {
        const appState = await getAppStateForUser(userId);
        const masteryUpdates = computeMasteryUpdates(
          appState,
          exercise,
          {
            correct: result.attempt.communicativeSuccess,
            retried: (result.attempt.retryCount ?? 0) > 0,
          },
          userId
        );
        if (
          masteryUpdates.skillProgress.length > 0 ||
          masteryUpdates.chunkProgress.length > 0 ||
          masteryUpdates.scenarioProgress.length > 0
        ) {
          await upsertMasteryState(userId, {
            skillProgress: masteryUpdates.skillProgress,
            scenarioProgress: masteryUpdates.scenarioProgress,
            chunkProgress: masteryUpdates.chunkProgress,
          });
        }
      } catch {
        // Mastery update failure must not break the learning experience
      }
    }

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof CapExceededError) {
      const ctx = await getRequestContext(request).catch(
        () => ({ userId, requestId: undefined, organisationId: null, cohortId: null })
      );
      await emit("cap_hit", ctx, { errorCode: error.errorCode });
      sendCapWarning({ userId, errorCode: error.errorCode, resetsAt: error.resetsAt }).catch(() => {});
    }
    return handleApiError(error);
  }
});
