import { promises as fs } from "fs";
import path from "path";
import { initialState } from "@/lib/data";
import { serviceClient } from "@/lib/supabase";
import type { DailyUsage } from "@/lib/limits";
import { BILLABLE_OPERATIONS, type BillableOperation } from "@/lib/billable-operations";
import { DEFAULT_LANGUAGE_ID } from "@/lib/languages";
import type {
  AppState,
  Attempt,
  CEFRBand,
  LearnerChunkProgress,
  LearnerScenarioProgress,
  LearnerSkillProgress,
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

// Serialise all writes so concurrent requests never interleave bytes in the file.
let _writeLock: Promise<void> = Promise.resolve();

export async function readState(): Promise<AppState> {
  // In Supabase mode the file store is not used. Callers that still invoke
  // readState() directly (legacy path) get initialState so the site stays
  // functional. The proper fix is to migrate those callers to
  // getAppStateForUser(userId) — tracked in TODO: migrate logic.ts to Supabase store.
  if (USE_SUPABASE) return migrateState(initialState as unknown as AppState);
  await ensureStateFile();
  const raw = await fs.readFile(statePath, "utf8");
  try {
    const parsed = JSON.parse(raw) as AppState;
    return migrateState(parsed);
  } catch {
    // Corrupted file — reset to initial state without going through writeState
    // (avoids recursive lock contention)
    const clean = JSON.stringify(initialState, null, 2);
    await fs.writeFile(statePath, clean, "utf8");
    return migrateState(initialState as unknown as AppState);
  }
}

export async function writeState(state: AppState): Promise<void> {
  // No-op in Supabase mode — persistence goes through the typed store functions.
  if (USE_SUPABASE) return;
  await ensureStateFile();
  // Chain onto the current lock so concurrent writes execute one at a time.
  _writeLock = _writeLock.then(() =>
    fs.writeFile(statePath, JSON.stringify(state, null, 2), "utf8")
  );
  return _writeLock;
}

export function migrateState(state: AppState): AppState {
  const exerciseDefaults = new Map(
    initialState.exercises.map((exercise) => [exercise.id, exercise])
  );
  const lessonDefaults = new Map(
    initialState.lessons.map((lesson) => [lesson.id, lesson])
  );

  // Lessons, items and grammar patterns are content, never written at runtime:
  // the code is the source of truth, as for exercises below.
  const patchedLessons = state.lessons.map((lesson) => lessonDefaults.get(lesson.id) ?? lesson);
  const itemDefaults = new Map(initialState.languageItems.map((item) => [item.id, item]));
  const patternDefaults = new Map(initialState.grammarPatterns.map((pattern) => [pattern.id, pattern]));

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
    languageItems: [...state.languageItems.map((i) => itemDefaults.get(i.id) ?? i), ...initialState.languageItems.filter((i) => !existingItemIds.has(i.id))],
    grammarPatterns: [...state.grammarPatterns.map((g) => patternDefaults.get(g.id) ?? g), ...initialState.grammarPatterns.filter((g) => !existingGrammarIds.has(g.id))],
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
  error_tags: string[] | null;
};

type ProfileRow = {
  id: string;
  email: string;
  display_name: string | null;
  preferences: Record<string, unknown> | null;
};

/** Synthesise a full AppState for `userId` from Supabase rows + in-memory content. */
export async function getAppStateForUser(userId: string): Promise<AppState> {
  if (!USE_SUPABASE) return readState();

  const db = serviceClient();

  const [lessonAttemptsRes, stepAttemptsRes, profileRes] =
    await Promise.all([
      db
        .from("lesson_attempts")
        .select("id,user_id,lesson_id,status,started_at,completed_at,metadata")
        .eq("user_id", userId)
        .order("started_at", { ascending: false }),
      db
        .from("step_attempts")
        .select("id,lesson_attempt_id,user_id,step_id,attempt_number,user_response,deterministic_score,is_correct,created_at,error_tags")
        .eq("user_id", userId)
        .order("created_at", { ascending: false }),
      db
        .from("profiles")
        .select("id,email,display_name,preferences")
        .eq("id", userId)
        .single(),
    ]);

  // Log read failures so a degraded (empty) state is diagnosable — but don't
  // throw: a transient read error should degrade, not 500 every page. A failed
  // lesson_attempts read would otherwise silently look like "no sessions".
  if (lessonAttemptsRes.error) console.error(`[getAppStateForUser] lesson_attempts read error: ${lessonAttemptsRes.error.message}`);
  if (stepAttemptsRes.error) console.error(`[getAppStateForUser] step_attempts read error: ${stepAttemptsRes.error.message}`);
  const lessonAttempts = lessonAttemptsRes.data;
  const stepAttempts = stepAttemptsRes.data;
  const profile = profileRes.data;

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
      reviewExerciseIds: (row.metadata?.reviewExerciseIds as string[] | undefined) ?? undefined,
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
    ...(row.error_tags?.length ? { errorTags: row.error_tags } : {}),
  }));

  const profileRow = profile as ProfileRow | null;
  const prefs = profileRow?.preferences ?? {};

  const userProfile: UserProfile = {
    id: userId,
    email: profileRow?.email ?? "",
    currentBand: (prefs.currentBand as CEFRBand) ?? "Intro",
    goal: (prefs.goal as string) ?? "",
    selfRatedCefr: (prefs.selfRatedCefr as string) ?? "",
    duolingoStatus: (prefs.duolingoStatus as string) ?? "",
    lessonLength: (prefs.lessonLength as UserProfile["lessonLength"]) ?? "medium",
    skillFocus: (prefs.skillFocus as string[]) ?? [],
    overrideB1: (prefs.overrideB1 as boolean) ?? false,
  };

  const reviewSchedules: ReviewSchedule[] = ((prefs.reviewSchedules as ReviewSchedule[]) ?? []).map(
    (r) => ({
      ...r,
      consecutiveSuccesses: r.consecutiveSuccesses ?? 0,
      lapsesCount: r.lapsesCount ?? 0,
    })
  );

  const learnerSkillProgress = ((prefs.learnerSkillProgress as LearnerSkillProgress[]) ?? []);
  const learnerScenarioProgress = ((prefs.learnerScenarioProgress as LearnerScenarioProgress[]) ?? []);
  const learnerChunkProgress = ((prefs.learnerChunkProgress as LearnerChunkProgress[]) ?? []);

  return {
    ...initialState,
    users: [userProfile],
    lessonSessions,
    attempts,
    feedbackEvents: [], // persisted in A6.4
    reviewSchedules,
    errorProfiles: [],
    learnerSkillProgress,
    learnerScenarioProgress,
    learnerChunkProgress,
  };
}

/**
 * Merge-save per-user preferences (placement fields, reviewSchedules, etc.)
 * into profiles.preferences. No-op when USE_SUPABASE_STORE is off.
 */
export async function upsertUserPreferences(
  userId: string,
  prefs: Record<string, unknown>
): Promise<void> {
  if (!USE_SUPABASE) return;
  const db = serviceClient();
  const { data } = await db.from("profiles").select("preferences").eq("id", userId).single();
  const current = (data?.preferences as Record<string, unknown>) ?? {};
  await db
    .from("profiles")
    .update({ preferences: { ...current, ...prefs } })
    .eq("id", userId);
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
  const { error } = await db.from("lesson_attempts").upsert(
    {
      id: session.id,
      user_id: session.userId,
      language_id: context.languageId ?? DEFAULT_LANGUAGE_ID,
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
        reviewExerciseIds: session.reviewExerciseIds ?? null,
      },
    },
    { onConflict: "id" }
  );
  // Log (don't throw) so a dropped write is diagnosable: a swallowed upsert
  // error here is what makes startLesson return a session id that was never
  // persisted, surfacing later as the misleading "Lesson session not found".
  if (error) console.error(`[saveLessonSession] upsert error for session ${session.id}: ${error.message}`);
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
    ...(attempt.errorTags?.length ? { error_tags: attempt.errorTags } : {}),
  });
}

// ── A7.3: FSRS card persistence ──────────────────────────────────────────────

function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function reviewStatusToCardState(status: string): string {
  if (status === "unseen") return "new";
  if (status === "stable") return "review";
  if (status === "overdue" || status === "failed") return "relearning";
  return "learning"; // exposed, recalled_once
}

export type VocabCardData = {
  userId: string;
  vocabItemId: string;  // text ID from vocab_items, e.g. 'nl-vocab-gemeente'
  languageId: string;
  stability?: number;
  difficulty?: number;
  dueAt?: string;
  status: string;
  reviewCount: number;
  lapseCount: number;
};

export type ReviewLogData = {
  userVocabCardId: string;
  userId: string;
  grade: number;
  stabilityBefore?: number;
  stabilityAfter?: number;
  difficultyBefore?: number;
  difficultyAfter?: number;
  dueBefore?: string;
  dueAfter?: string;
};

/**
 * Upsert a user_vocab_cards row and append a vocab_review_logs entry.
 * No-op when USE_SUPABASE_STORE is off.
 * `lemma` is used to derive the vocab_item_id from the naming convention.
 */
export async function upsertVocabCard(
  data: VocabCardData,
  logData: Omit<ReviewLogData, "userVocabCardId">
): Promise<void> {
  if (!USE_SUPABASE) return;

  const db = serviceClient();
  const now = new Date().toISOString();

  const { data: card, error } = await db
    .from("user_vocab_cards")
    .upsert(
      {
        user_id: data.userId,
        language_id: data.languageId,
        vocab_item_id: data.vocabItemId,
        state: reviewStatusToCardState(data.status),
        stability: data.stability ?? null,
        difficulty: data.difficulty ?? null,
        due_at: data.dueAt ? new Date(data.dueAt).toISOString() : null,
        last_reviewed_at: now,
        review_count: data.reviewCount,
        lapse_count: data.lapseCount,
        updated_at: now,
      },
      { onConflict: "user_id,vocab_item_id" }
    )
    .select("id")
    .single();

  if (error || !card) return; // best-effort; card may not exist in vocab_items yet

  await db.from("vocab_review_logs").insert({
    user_vocab_card_id: (card as { id: string }).id,
    user_id: data.userId,
    grade: logData.grade,
    stability_before: logData.stabilityBefore ?? null,
    stability_after: logData.stabilityAfter ?? null,
    difficulty_before: logData.difficultyBefore ?? null,
    difficulty_after: logData.difficultyAfter ?? null,
    due_before: logData.dueBefore ? new Date(logData.dueBefore).toISOString() : null,
    due_after: logData.dueAfter ? new Date(logData.dueAfter).toISOString() : null,
    reviewed_at: now,
  });
}

/**
 * After a lesson step advance, sync changed review schedules for the given
 * item IDs to user_vocab_cards + append log rows.
 */
export async function syncReviewSchedules(
  userId: string,
  itemIds: string[],
  schedules: ReviewSchedule[],
  grade: number,
  languageId: string = DEFAULT_LANGUAGE_ID
): Promise<void> {
  if (!USE_SUPABASE || itemIds.length === 0) return;

  await Promise.all(
    itemIds.flatMap((itemId) => {
      const r = schedules.find((s) => s.itemId === itemId);
      if (!r) return [];
      // vocab_items rows are keyed `${languageId}-vocab-${slug}` by content convention.
      const vocabItemId = `${languageId}-vocab-${slugify(itemId)}`;
      return upsertVocabCard(
        {
          userId,
          vocabItemId,
          languageId,
          stability: r.stability,
          difficulty: r.difficulty,
          dueAt: r.dueAt,
          status: r.status,
          reviewCount: r.timesSeen,
          lapseCount: r.lapsesCount,
        },
        {
          userId,
          grade,
          stabilityAfter: r.stability,
          difficultyAfter: r.difficulty,
          dueAfter: r.dueAt,
        }
      );
    })
  );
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

// ── A11: Consent writing ─────────────────────────────────────────────────────

export type ConsentRow = {
  type: "terms" | "privacy" | "ai_processing" | "speech_processing" | "marketing" | "research";
  version: number;
  granted: boolean;
};

/** Upsert consent rows for a user (one row per consent_type). Returns false if they did not save. */
export async function writeUserConsents(userId: string, consents: ConsentRow[]): Promise<boolean> {
  try {
    const db = serviceClient();
    const now = new Date().toISOString();
    const { error } = await db.from("user_consents").upsert(
      consents.map((c) => ({
        user_id: userId,
        consent_type: c.type,
        version: c.version,
        granted: c.granted,
        granted_at: now,
      })),
      { onConflict: "user_id,consent_type" }
    );
    if (error) console.error(`[writeUserConsents] ${error.message}`);
    return !error;
  } catch (err) {
    console.error("[writeUserConsents] failed:", err);
    return false;
  }
}

// ── A13: Analytics event persistence ─────────────────────────────────────────

export type UsageEventData = {
  userId?: string;
  organisationId?: string | null;
  cohortId?: string | null;
  eventName: string;
  context?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
};

/** Insert one row into usage_events. Best-effort — never throws. */
export async function writeUsageEvent(data: UsageEventData): Promise<void> {
  try {
    const db = serviceClient();
    await db.from("usage_events").insert({
      user_id: data.userId ?? null,
      organisation_id: data.organisationId ?? null,
      cohort_id: data.cohortId ?? null,
      event_name: data.eventName,
      context: data.context ?? {},
      metadata: data.metadata ?? {},
    });
  } catch {
    // Intentionally swallowed.
  }
}

// ── A10: Billing + usage tracking ────────────────────────────────────────────

export type BillableUsageData = {
  userId?: string;
  organisationId?: string | null;
  cohortId?: string | null;
  service: "anthropic" | "azure" | "openai";
  model?: string;
  operation: BillableOperation;
  inputUnits?: number;
  outputUnits?: number;
  costEstimateGbp: number;
  latencyMs?: number;
  relatedTable?: string;
  relatedId?: string;
};

/**
 * Insert one row into billable_usage. Best-effort — never throws;
 * a billing write failure must not block the learning experience.
 */
export async function writeBillableUsage(data: BillableUsageData): Promise<void> {
  try {
    const db = serviceClient();
    await db.from("billable_usage").insert({
      user_id: data.userId ?? null,
      organisation_id: data.organisationId ?? null,
      cohort_id: data.cohortId ?? null,
      service: data.service,
      model: data.model ?? null,
      operation: data.operation,
      input_units: data.inputUnits ?? null,
      output_units: data.outputUnits ?? null,
      cost_estimate_gbp: data.costEstimateGbp,
      latency_ms: data.latencyMs ?? null,
      related_table: data.relatedTable ?? null,
      related_id: data.relatedId ?? null,
    });
  } catch {
    // Intentionally swallowed — see above.
  }
}

/**
 * Reconcile a realtime-session row with the actual usage reported by the client
 * once the conversation has ended (the session-start row is a server estimate).
 *
 * MONOTONIC-UPWARD by design: the reconciled value is client-supplied and
 * untrusted, and `cost_estimate_gbp` is exactly what the monthly cost cap sums
 * (see getUserDailyUsage). So we only ever RAISE the recorded cost — the
 * `.lt("cost_estimate_gbp", …)` filter applies the update only when the actual
 * exceeds the existing value. This makes the server estimate a trusted FLOOR: a
 * client can push its own cost up (self-limiting, drives it toward its own cap)
 * but can NEVER report low usage to shrink its recorded spend and thereby evade
 * the cap — nor replay a tiny payload to overwrite an honest reconcile downward.
 *
 * Scoped to the row's owner (user_id) + operation so one user cannot rewrite
 * another's spend. Best-effort: a failed reconciliation just leaves the floor.
 * Does NOT enforce caps — they were already enforced at session start.
 */
export async function reconcileRealtimeSessionCost(params: {
  realtimeSessionId: string;
  userId: string;
  inputUnits: number;
  outputUnits: number;
  costEstimateGbp: number;
}): Promise<void> {
  try {
    const db = serviceClient();
    await db
      .from("billable_usage")
      .update({
        input_units: params.inputUnits,
        output_units: params.outputUnits,
        cost_estimate_gbp: params.costEstimateGbp,
      })
      .eq("related_id", params.realtimeSessionId)
      .eq("user_id", params.userId)
      .eq("operation", BILLABLE_OPERATIONS.CONVERSATION_REALTIME_SESSION)
      // Monotonic floor: only raise cost, never lower it (anti-cap-evasion).
      .lt("cost_estimate_gbp", params.costEstimateGbp);
  } catch {
    // Best-effort — never throw from a billing reconciliation.
  }
}

export type MasteryStateUpdate = {
  skillProgress?: LearnerSkillProgress[];
  scenarioProgress?: LearnerScenarioProgress[];
  chunkProgress?: LearnerChunkProgress[];
};

/**
 * Merges updated mastery records into profiles.preferences.
 * Uses existing records as the base and overwrites matching IDs.
 * No-op in non-Supabase mode (the JSON file store has no auth users).
 */
export async function upsertMasteryState(
  userId: string,
  updates: MasteryStateUpdate
): Promise<void> {
  if (!USE_SUPABASE) return;
  const db = serviceClient();
  const { data } = await db.from("profiles").select("preferences").eq("id", userId).single();
  const prefs = (data?.preferences as Record<string, unknown>) ?? {};

  const mergeById = <T extends { id: string }>(existing: T[], incoming: T[]): T[] => {
    const map = new Map(existing.map((r) => [r.id, r]));
    for (const r of incoming) map.set(r.id, r);
    return [...map.values()];
  };

  const next: Record<string, unknown> = { ...prefs };
  if (updates.skillProgress?.length) {
    next.learnerSkillProgress = mergeById(
      ((prefs.learnerSkillProgress as LearnerSkillProgress[]) ?? []),
      updates.skillProgress
    );
  }
  if (updates.scenarioProgress?.length) {
    next.learnerScenarioProgress = mergeById(
      ((prefs.learnerScenarioProgress as LearnerScenarioProgress[]) ?? []),
      updates.scenarioProgress
    );
  }
  if (updates.chunkProgress?.length) {
    next.learnerChunkProgress = mergeById(
      ((prefs.learnerChunkProgress as LearnerChunkProgress[]) ?? []),
      updates.chunkProgress
    );
  }

  await db.from("profiles").update({ preferences: next }).eq("id", userId);
}

/**
 * Query today's and this month's billable_usage counts for cap enforcement.
 * Returns zero counts on any error (e.g. Supabase not configured locally).
 */
export async function getUserDailyUsage(userId: string): Promise<DailyUsage> {
  const zero: DailyUsage = {
    gradingCalls: 0,
    pronunciationCalls: 0,
    conversationCalls: 0,
    costGbpToday: 0,
    costGbpThisMonth: 0,
  };

  try {
    const db = serviceClient();
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();

    const { data } = await db
      .from("billable_usage")
      .select("operation, cost_estimate_gbp, occurred_at")
      .eq("user_id", userId)
      .gte("occurred_at", monthStart);

    if (!data) return zero;

    const todayRows = data.filter((r: { occurred_at: string }) => r.occurred_at >= todayStart);

    const isOp = (row: { operation: string }, op: BillableOperation) => row.operation === op;
    return {
      gradingCalls: todayRows.filter((r) => isOp(r, BILLABLE_OPERATIONS.RUBRIC_GRADING)).length,
      pronunciationCalls: todayRows.filter((r) => isOp(r, BILLABLE_OPERATIONS.PRONUNCIATION)).length,
      conversationCalls: todayRows.filter((r) => isOp(r, BILLABLE_OPERATIONS.CONVERSATION_GRADING)).length,
      costGbpToday: todayRows.reduce((sum: number, r: { cost_estimate_gbp: number }) => sum + (r.cost_estimate_gbp ?? 0), 0),
      costGbpThisMonth: data.reduce((sum: number, r: { cost_estimate_gbp: number }) => sum + (r.cost_estimate_gbp ?? 0), 0),
    };
  } catch {
    return zero;
  }
}
