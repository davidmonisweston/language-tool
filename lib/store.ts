import { promises as fs } from "fs";
import path from "path";
import { initialState } from "@/lib/data";
import { serviceClient } from "@/lib/supabase";
import type {
  AppState,
  Attempt,
  LessonSession,
  ReviewSchedule,
  UserProfile,
} from "@/lib/types";

const stateDir = path.join(process.cwd(), "data");
const statePath = path.join(stateDir, "app-state.json");

const USE_SUPABASE = process.env.USE_SUPABASE_STORE === "true";

// ── JSON-file store (legacy path, USE_SUPABASE_STORE=false) ──────────────────

async function ensureStateFile() {
  await fs.mkdir(stateDir, { recursive: true });
  try {
    await fs.access(statePath);
  } catch {
    await fs.writeFile(statePath, JSON.stringify(initialState, null, 2), "utf8");
  }
}

export async function readState(): Promise<AppState> {
  await ensureStateFile();
  const raw = await fs.readFile(statePath, "utf8");
  const parsed = JSON.parse(raw) as AppState;
  return migrateState(parsed);
}

export async function writeState(state: AppState) {
  await ensureStateFile();
  await fs.writeFile(statePath, JSON.stringify(state, null, 2), "utf8");
}

export function migrateState(state: AppState): AppState {
  const exerciseDefaults = new Map(
    initialState.exercises.map((exercise) => [exercise.id, exercise])
  );
  const lessonDefaults = new Map(
    initialState.lessons.map((lesson) => [lesson.id, lesson])
  );

  const patchedLessons = state.lessons.map((lesson) => {
    const fallback = lessonDefaults.get(lesson.id);
    return fallback
      ? {
          ...fallback,
          ...lesson,
          targetSkills: fallback.targetSkills ?? lesson.targetSkills,
          prerequisiteTags: fallback.prerequisiteTags ?? lesson.prerequisiteTags,
          unitIntro: fallback.unitIntro ?? lesson.unitIntro,
          itemIds: lesson.itemIds ?? fallback.itemIds,
          grammarPatternIds: lesson.grammarPatternIds ?? fallback.grammarPatternIds,
          exerciseIds: fallback.exerciseIds
        }
      : lesson;
  });

  const patchedExercises = state.exercises.map((exercise) => {
    const fallback = exerciseDefaults.get(exercise.id);
    if (!fallback) return exercise;
    // initialState is the source of truth for all content fields including
    // ttsText, transcript, and dialogueLines. These are never written at runtime;
    // preserving them from stored state would cause stale audio when lessons change.
    return { ...fallback };
  });

  // Merge new entities from initialState that aren't in persisted state
  const existingLessonIds = new Set(patchedLessons.map((l) => l.id));
  const existingExerciseIds = new Set(patchedExercises.map((e) => e.id));
  const existingSectionIds = new Set(state.courseSections.map((s) => s.id));
  const existingItemIds = new Set(state.languageItems.map((i) => i.id));
  const existingGrammarIds = new Set(state.grammarPatterns.map((g) => g.id));
  const existingCanDoIds = new Set(state.canDoStatements.map((c) => c.id));
  const existingPlacementIds = new Set(state.placementTasks.map((p) => p.id));

  return {
    ...state,
    lessons: [...patchedLessons, ...initialState.lessons.filter((l) => !existingLessonIds.has(l.id))],
    exercises: [...patchedExercises, ...initialState.exercises.filter((e) => !existingExerciseIds.has(e.id))],
    courseSections: [...state.courseSections, ...initialState.courseSections.filter((s) => !existingSectionIds.has(s.id))],
    languageItems: [...state.languageItems, ...initialState.languageItems.filter((i) => !existingItemIds.has(i.id))],
    grammarPatterns: [...state.grammarPatterns, ...initialState.grammarPatterns.filter((g) => !existingGrammarIds.has(g.id))],
    canDoStatements: [...state.canDoStatements, ...initialState.canDoStatements.filter((c) => !existingCanDoIds.has(c.id))],
    placementTasks: [...state.placementTasks, ...initialState.placementTasks.filter((p) => !existingPlacementIds.has(p.id))],
    reviewSchedules: [
      ...state.reviewSchedules.map((r) => ({
        ...r,
        consecutiveSuccesses: r.consecutiveSuccesses ?? 0,
        lapsesCount: r.lapsesCount ?? 0,
      })),
      ...initialState.reviewSchedules
        .filter((r) => !state.reviewSchedules.some((existing) => existing.id === r.id))
    ]
  };
}

// ── Supabase-backed store (USE_SUPABASE_STORE=true) ──────────────────────────

type LessonAttemptRow = {
  id: string;
  user_id: string;
  lesson_id: string;
  status: string;
  started_at: string;
  completed_at: string | null;
  metadata: Record<string, unknown>;
};

type StepAttemptRow = {
  id: string;
  lesson_attempt_id: string;
  user_id: string;
  step_id: string;
  attempt_number: number;
  user_response: string | null;
  deterministic_score: number | null;
  is_correct: boolean | null;
  created_at: string;
};

type ProfileRow = {
  id: string;
  email: string;
  display_name: string | null;
};

/** Synthesise a full AppState for `userId` from Supabase rows + in-memory content. */
export async function getAppStateForUser(userId: string): Promise<AppState> {
  if (!USE_SUPABASE) return readState();

  const db = serviceClient();

  const [{ data: lessonAttempts }, { data: stepAttempts }, { data: profile }] =
    await Promise.all([
      db
        .from("lesson_attempts")
        .select("id,user_id,lesson_id,status,started_at,completed_at,metadata")
        .eq("user_id", userId)
        .order("started_at", { ascending: false }),
      db
        .from("step_attempts")
        .select("id,lesson_attempt_id,user_id,step_id,attempt_number,user_response,deterministic_score,is_correct,created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false }),
      db
        .from("profiles")
        .select("id,email,display_name")
        .eq("id", userId)
        .single(),
    ]);

  const lessonSessions: LessonSession[] = ((lessonAttempts ?? []) as LessonAttemptRow[]).map(
    (row) => ({
      id: row.id,
      userId: row.user_id,
      lessonId: row.lesson_id,
      currentStepIndex: (row.metadata?.currentStepIndex as number) ?? 0,
      state: row.status === "completed" ? "completed" : "active",
      completedStepIds: (row.metadata?.completedStepIds as string[]) ?? [],
      retryCounts: (row.metadata?.retryCounts as Record<string, number>) ?? {},
      isReview: (row.metadata?.isReview as boolean) ?? false,
      createdAt: row.started_at,
      updatedAt: row.completed_at ?? row.started_at,
    })
  );

  const attempts: Attempt[] = ((stepAttempts ?? []) as StepAttemptRow[]).map((row) => ({
    id: row.id,
    sessionId: row.lesson_attempt_id,
    exerciseId: row.step_id,
    userId: row.user_id,
    inputText: row.user_response ?? "",
    correctnessScore: row.deterministic_score ?? 0,
    communicativeSuccess: row.is_correct ?? false,
    targetError: "none",
    retryCount: row.attempt_number - 1,
    latencyMs: 0,
    createdAt: row.created_at,
  }));

  const profileRow = profile as ProfileRow | null;
  const userProfile: UserProfile = {
    id: userId,
    email: profileRow?.email ?? "",
    currentBand: "Intro",
    goal: "",
    selfRatedCefr: "",
    duolingoStatus: "",
    lessonLength: "medium",
    skillFocus: [],
    overrideB1: false,
  };

  const reviewSchedules: ReviewSchedule[] = []; // persisted in A7

  return {
    ...initialState,
    users: [userProfile],
    lessonSessions,
    attempts,
    feedbackEvents: [], // persisted in A6.4
    reviewSchedules,
    errorProfiles: [],
  };
}

export type CohortContext = { organisationId: string | null; cohortId: string | null };

/** Upsert a lesson session to lesson_attempts (or JSON store if flag is off). */
export async function saveLessonSession(
  session: LessonSession,
  context: CohortContext & { languageId?: string }
): Promise<void> {
  if (!USE_SUPABASE) {
    const state = await readState();
    const idx = state.lessonSessions.findIndex((s) => s.id === session.id);
    if (idx >= 0) state.lessonSessions[idx] = session;
    else state.lessonSessions.push(session);
    await writeState(state);
    return;
  }

  const db = serviceClient();
  await db.from("lesson_attempts").upsert(
    {
      id: session.id,
      user_id: session.userId,
      language_id: context.languageId ?? "nl",
      organisation_id: context.organisationId,
      cohort_id: context.cohortId,
      lesson_id: session.lessonId,
      lesson_version: 1,
      status: session.state === "completed" ? "completed" : "started",
      started_at: session.createdAt,
      completed_at: session.state === "completed" ? session.updatedAt : null,
      metadata: {
        currentStepIndex: session.currentStepIndex,
        completedStepIds: session.completedStepIds,
        retryCounts: session.retryCounts,
        isReview: session.isReview ?? false,
      },
    },
    { onConflict: "id" }
  );
}

/** Record a single step attempt (or append to JSON store if flag is off). */
export async function recordStepAttempt(
  attempt: Attempt,
  meta: { lessonAttemptId: string; stepType: string; promptHash?: string }
): Promise<void> {
  if (!USE_SUPABASE) {
    const state = await readState();
    state.attempts.push(attempt);
    await writeState(state);
    return;
  }

  const db = serviceClient();
  await db.from("step_attempts").insert({
    id: attempt.id,
    lesson_attempt_id: meta.lessonAttemptId,
    user_id: attempt.userId,
    step_id: attempt.exerciseId,
    step_type: meta.stepType,
    attempt_number: attempt.retryCount + 1,
    prompt_hash: meta.promptHash,
    user_response: attempt.inputText || null,
    deterministic_score: attempt.correctnessScore,
    is_correct: attempt.communicativeSuccess,
    created_at: attempt.createdAt,
  });
}

// ── A6.4: AI grading + pronunciation persistence ─────────────────────────────

export type WritingSubmissionData = {
  stepAttemptId: string;
  userId: string;
  languageId: string;
  prompt: string;
  submissionText: string;
  cefrTarget?: string;
};

/** Insert a writing_submissions row; returns the new row id. No-op when flag is off. */
export async function recordWritingSubmission(data: WritingSubmissionData): Promise<string | null> {
  if (!USE_SUPABASE) return null;
  const db = serviceClient();
  const id = crypto.randomUUID();
  await db.from("writing_submissions").insert({
    id,
    step_attempt_id: data.stepAttemptId,
    user_id: data.userId,
    language_id: data.languageId,
    prompt: data.prompt,
    submission_text: data.submissionText,
    cefr_target: data.cefrTarget ?? null,
  });
  return id;
}

export type AiFeedbackData = {
  writingSubmissionId: string;
  model: string;
  score: number;
  feedbackJson: Record<string, unknown>;
  feedbackText?: string;
};

/** Insert an ai_feedback row. No-op when flag is off. */
export async function recordAiFeedback(data: AiFeedbackData): Promise<void> {
  if (!USE_SUPABASE) return;
  const db = serviceClient();
  await db.from("ai_feedback").insert({
    writing_submission_id: data.writingSubmissionId,
    provider: "anthropic",
    model: data.model,
    score: data.score,
    feedback_json: data.feedbackJson,
    feedback_text: data.feedbackText ?? null,
  });
}

export type SpeakingAttemptData = {
  stepAttemptId: string;
  userId: string;
  languageId: string;
  promptText: string;
  expectedText?: string;
};

/** Insert a speaking_attempts row; returns the new row id. No-op when flag is off. */
export async function recordSpeakingAttempt(data: SpeakingAttemptData): Promise<string | null> {
  if (!USE_SUPABASE) return null;
  const db = serviceClient();
  const id = crypto.randomUUID();
  await db.from("speaking_attempts").insert({
    id,
    step_attempt_id: data.stepAttemptId,
    user_id: data.userId,
    language_id: data.languageId,
    prompt_text: data.promptText,
    expected_text: data.expectedText ?? null,
  });
  return id;
}

export type PronunciationAssessmentData = {
  speakingAttemptId: string;
  locale: string;
  overallAccuracy?: number;
  fluencyScore?: number;
  completenessScore?: number;
  prosodyScore?: number;
  wordScores?: unknown;
  rawProviderJson?: unknown;
};

/** Insert a pronunciation_assessments row. No-op when flag is off. */
export async function recordPronunciationAssessment(data: PronunciationAssessmentData): Promise<void> {
  if (!USE_SUPABASE) return;
  const db = serviceClient();
  await db.from("pronunciation_assessments").insert({
    speaking_attempt_id: data.speakingAttemptId,
    provider: "azure",
    locale: data.locale,
    overall_accuracy: data.overallAccuracy ?? null,
    fluency_score: data.fluencyScore ?? null,
    completeness_score: data.completenessScore ?? null,
    prosody_score: data.prosodyScore ?? null,
    word_scores: data.wordScores ?? null,
    raw_provider_json: data.rawProviderJson ?? null,
  });
}
