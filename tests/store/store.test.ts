/**
 * Store layer integration tests.
 *
 * Calls lib/store.ts functions directly (with USE_SUPABASE_STORE=true set via
 * the npm script) and verifies rows actually land in the database. This catches
 * silent-failure bugs in best-effort functions that swallow errors.
 *
 * Skips automatically when NEXT_PUBLIC_SUPABASE_URL is the CI placeholder.
 * Run locally with `npm run test:store` after `supabase db push`.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import {
  writeUserConsents,
  saveLessonSession,
  recordStepAttempt,
  writeUsageEvent,
  writeBillableUsage,
  getUserDailyUsage,
} from "@/lib/store";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

const skip =
  process.env.RUN_INTEGRATION_TESTS !== "true" ||
  !url || !serviceKey ||
  url.includes("placeholder") || serviceKey.includes("placeholder");

describe.skipIf(skip)("Store layer", () => {
  const safeUrl = url || "https://placeholder.supabase.co";
  const admin = createClient(safeUrl, serviceKey || "placeholder", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const suffix = Date.now();
  const email = `store-test-${suffix}@example.com`;
  const password = "TestPassword123!";
  let userId = "";

  const sessionId = crypto.randomUUID();
  const attemptId = crypto.randomUUID();

  beforeAll(async () => {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (error) throw new Error(`Failed to create store test user: ${error.message}`);
    userId = data.user!.id;

    await admin.from("profiles").upsert({ id: userId, email }, { onConflict: "id" });
  }, 30_000);

  afterAll(async () => {
    if (userId) await admin.auth.admin.deleteUser(userId);
  });

  // ── writeUserConsents ────────────────────────────────────────────────────────

  it("writeUserConsents upserts all 6 consent types", async () => {
    await writeUserConsents(userId, [
      { type: "terms", version: 1, granted: true },
      { type: "privacy", version: 1, granted: true },
      { type: "ai_processing", version: 1, granted: true },
      { type: "speech_processing", version: 1, granted: false },
      { type: "marketing", version: 1, granted: false },
      { type: "research", version: 1, granted: true },
    ]);

    const { data, error } = await admin
      .from("user_consents")
      .select("consent_type, granted")
      .eq("user_id", userId)
      .order("consent_type");

    expect(error, `user_consents read failed: ${error?.message}`).toBeNull();
    expect(data, "writeUserConsents silently failed — no rows written").toHaveLength(6);

    const types = (data ?? []).map((r: { consent_type: string }) => r.consent_type).sort();
    expect(types).toEqual([
      "ai_processing", "marketing", "privacy", "research", "speech_processing", "terms",
    ]);
  });

  it("writeUserConsents upsert is idempotent (re-run updates, does not duplicate)", async () => {
    await writeUserConsents(userId, [{ type: "terms", version: 2, granted: true }]);

    const { data } = await admin
      .from("user_consents")
      .select("id, version")
      .eq("user_id", userId)
      .eq("consent_type", "terms");

    expect(data, "duplicate consent rows — onConflict upsert not working").toHaveLength(1);
    expect(data![0].version).toBe(2);
  });

  // ── saveLessonSession ────────────────────────────────────────────────────────

  it("saveLessonSession writes a lesson_attempts row", async () => {
    const now = new Date().toISOString();
    await saveLessonSession(
      {
        id: sessionId,
        userId,
        lessonId: "lesson-test-store",
        currentStepIndex: 0,
        state: "active",
        completedStepIds: [],
        retryCounts: {},
        isReview: false,
        createdAt: now,
        updatedAt: now,
      },
      { languageId: "nl", organisationId: null, cohortId: null }
    );

    const { data, error } = await admin
      .from("lesson_attempts")
      .select("id, user_id, lesson_id, status, language_id, metadata")
      .eq("id", sessionId)
      .single();

    expect(error, `lesson_attempts read failed: ${error?.message}`).toBeNull();
    expect(data?.user_id).toBe(userId);
    expect(data?.lesson_id).toBe("lesson-test-store");
    expect(data?.status).toBe("started");
    expect(data?.language_id).toBe("nl");
  });

  it("saveLessonSession upserts — updates status to completed and persists metadata", async () => {
    const now = new Date().toISOString();
    await saveLessonSession(
      {
        id: sessionId,
        userId,
        lessonId: "lesson-test-store",
        currentStepIndex: 3,
        state: "completed",
        completedStepIds: ["step-1", "step-2", "step-3"],
        retryCounts: { "step-1": 1 },
        isReview: false,
        createdAt: now,
        updatedAt: now,
      },
      { languageId: "nl", organisationId: null, cohortId: null }
    );

    const { data } = await admin
      .from("lesson_attempts")
      .select("status, metadata")
      .eq("id", sessionId)
      .single();

    expect(data?.status).toBe("completed");

    const meta = data?.metadata as {
      currentStepIndex: number;
      completedStepIds: string[];
      retryCounts: Record<string, number>;
    };
    expect(meta.currentStepIndex).toBe(3);
    expect(meta.completedStepIds).toHaveLength(3);
    expect(meta.retryCounts["step-1"]).toBe(1);
  });

  // ── recordStepAttempt ────────────────────────────────────────────────────────

  it("recordStepAttempt inserts a step_attempts row with correct columns", async () => {
    const now = new Date().toISOString();
    await recordStepAttempt(
      {
        id: attemptId,
        sessionId,
        exerciseId: "exercise-test-store",
        userId,
        inputText: "Ik woon in Amsterdam",
        correctnessScore: 0.9,
        communicativeSuccess: true,
        targetError: "none",
        retryCount: 0,
        latencyMs: 350,
        createdAt: now,
      },
      { lessonAttemptId: sessionId, stepType: "production" }
    );

    const { data, error } = await admin
      .from("step_attempts")
      .select("id, user_id, lesson_attempt_id, step_id, step_type, is_correct, deterministic_score, attempt_number, user_response")
      .eq("id", attemptId)
      .single();

    expect(error, `step_attempts read failed: ${error?.message}`).toBeNull();
    expect(data?.user_id).toBe(userId);
    expect(data?.lesson_attempt_id).toBe(sessionId);
    expect(data?.step_id).toBe("exercise-test-store");
    expect(data?.step_type).toBe("production");
    expect(data?.is_correct).toBe(true);
    expect(data?.deterministic_score).toBeCloseTo(0.9);
    expect(data?.attempt_number).toBe(1); // retryCount + 1
    expect(data?.user_response).toBe("Ik woon in Amsterdam");
  });

  it("recordStepAttempt sets attempt_number = retryCount + 1", async () => {
    const secondAttemptId = crypto.randomUUID();
    const now = new Date().toISOString();
    await recordStepAttempt(
      {
        id: secondAttemptId,
        sessionId,
        exerciseId: "exercise-test-store",
        userId,
        inputText: "Ik woon in Rotterdam",
        correctnessScore: 1.0,
        communicativeSuccess: true,
        targetError: "none",
        retryCount: 2,
        latencyMs: 200,
        createdAt: now,
      },
      { lessonAttemptId: sessionId, stepType: "production", promptHash: "abc123" }
    );

    const { data } = await admin
      .from("step_attempts")
      .select("attempt_number, prompt_hash")
      .eq("id", secondAttemptId)
      .single();

    expect(data?.attempt_number).toBe(3);
    expect(data?.prompt_hash).toBe("abc123");
  });

  // ── writeUsageEvent ──────────────────────────────────────────────────────────

  it("writeUsageEvent inserts a usage_events row", async () => {
    await writeUsageEvent({
      userId,
      eventName: "lesson_completed",
      context: { lessonId: "lesson-test-store" },
      metadata: { testRun: true },
    });

    const { data, error } = await admin
      .from("usage_events")
      .select("event_name, context, metadata")
      .eq("user_id", userId)
      .eq("event_name", "lesson_completed")
      .limit(1)
      .single();

    expect(error, `usage_events read failed: ${error?.message}`).toBeNull();
    expect(data?.event_name).toBe("lesson_completed");
    expect((data?.context as { lessonId: string }).lessonId).toBe("lesson-test-store");
  });

  it("writeUsageEvent handles null userId (anonymous events)", async () => {
    await writeUsageEvent({
      eventName: "page_view",
      context: { path: "/sign-in" },
    });

    const { data, error } = await admin
      .from("usage_events")
      .select("event_name")
      .is("user_id", null)
      .eq("event_name", "page_view")
      .limit(1)
      .single();

    expect(error, `anonymous usage_event read failed: ${error?.message}`).toBeNull();
    expect(data?.event_name).toBe("page_view");
  });

  // ── writeBillableUsage + getUserDailyUsage ───────────────────────────────────

  it("writeBillableUsage inserts a billable_usage row with all columns", async () => {
    await writeBillableUsage({
      userId,
      service: "anthropic",
      model: "claude-haiku-4-5",
      operation: "rubric_grading",
      inputUnits: 100,
      outputUnits: 50,
      costEstimateGbp: 0.0001,
      latencyMs: 800,
    });

    const { data, error } = await admin
      .from("billable_usage")
      .select("service, model, operation, input_units, output_units, cost_estimate_gbp, latency_ms")
      .eq("user_id", userId)
      .eq("operation", "rubric_grading")
      .limit(1)
      .single();

    expect(error, `billable_usage read failed: ${error?.message}`).toBeNull();
    expect(data?.service).toBe("anthropic");
    expect(data?.model).toBe("claude-haiku-4-5");
    expect(data?.input_units).toBe(100);
    expect(data?.output_units).toBe(50);
    expect(data?.cost_estimate_gbp).toBeCloseTo(0.0001);
    expect(data?.latency_ms).toBe(800);
  });

  it("getUserDailyUsage counts today's grading calls and sums cost", async () => {
    const usage = await getUserDailyUsage(userId);

    expect(usage.gradingCalls, "gradingCalls should be ≥ 1 from the write above").toBeGreaterThanOrEqual(1);
    expect(usage.costGbpToday, "costGbpToday should reflect written row").toBeGreaterThan(0);
    expect(usage.costGbpThisMonth).toBeGreaterThanOrEqual(usage.costGbpToday);
    expect(usage.pronunciationCalls).toBeGreaterThanOrEqual(0);
    expect(usage.conversationCalls).toBeGreaterThanOrEqual(0);
  });

  it("getUserDailyUsage returns zero counts for a user with no usage", async () => {
    const usage = await getUserDailyUsage(crypto.randomUUID());

    expect(usage.gradingCalls).toBe(0);
    expect(usage.pronunciationCalls).toBe(0);
    expect(usage.conversationCalls).toBe(0);
    expect(usage.costGbpToday).toBe(0);
    expect(usage.costGbpThisMonth).toBe(0);
  });
});
