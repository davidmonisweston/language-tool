// server-only — uses serviceClient() to bypass RLS for ops views.
// Import only in app/api/admin/* and app/(app)/admin/* server components.

import { serviceClient } from "@/lib/supabase";
import { BILLABLE_OPERATIONS } from "@/lib/billable-operations";
import { CAPS } from "@/lib/limits";

// ── Existing types ─────────────────────────────────────────────────────────────

export type DauRow = { day: string; active_users: number };
export type WauRow = { week: string; active_users: number };

export type CohortReportRow = {
  cohort_id: string;
  org_name: string;
  cohort_name: string;
  cohort_status: string;
  enrolled: number;
  activated: number;
  activation_rate_pct: string | null;
  day1_rate_pct: string | null;
  day7_rate_pct: string | null;
  writing_attempts: number;
  speaking_attempts: number;
  avg_cost_per_learner_gbp: string;
};

export type UsageByOperation = {
  service: string;
  operation: string;
  calls: number;
  inputUnits: number;
  outputUnits: number;
  costGbp: number;
  p50LatencyMs: number | null;
  p95LatencyMs: number | null;
};

// ── New types ──────────────────────────────────────────────────────────────────

export type CapHitRow = {
  day: string;
  cap_hit_events: number;
  affected_users: number;
  by_cap_type: Record<string, number> | null;
};

export type LatencyRow = {
  day: string;
  calls: number;
  p50_ms: number | null;
  p95_ms: number | null;
  pct_slow?: number | null;
};

export type CostPerLearnerRow = {
  user_id: string;
  email: string | null;
  total_calls: number;
  total_cost_gbp: number;
};

export type OrgRow = {
  id: string;
  name: string;
  slug: string;
  type: string;
  status: string;
  membersByRole: Record<string, number>;
};

export type ReferralCodeRow = {
  code: string;
  campaign_name: string | null;
  max_redemptions: number | null;
  expires_at: string | null;
};

export type ConsentRates = Record<string, { granted: number; total: number }>;

export type ConversationStats = {
  total: number;
  completed: number;
  abandoned: number;
};

export type PronunciationScoreStats = {
  count: number;
  avgAccuracy: number | null;
  avgFluency: number | null;
  avgCompleteness: number | null;
  avgProsody: number | null;
};

// ── Phase B types ──────────────────────────────────────────────────────────────

export type SkillMasteryStats = {
  totalRecords: number;
  learnersWithData: number;
  byStatus: Record<string, number>;
  hardestSkills: Array<{
    skillId: string;
    learnerCount: number;
    avgMastery: number;
    avgErrorRate: number;
  }>;
};

export type ScenarioEngagementRow = {
  scenarioId: string;
  learnerCount: number;
  completionCount: number;
  avgMastery: number;
};

export type ChunkSrsStats = {
  totalCards: number;
  dueNow: number;
  learnersWithDueCards: number;
};

export type RepairStats = {
  totalStepAttempts: number;
  retriedAttempts: number;
  retryRate: number | null;
  firstAttemptSuccessRate: number | null;
  retrySuccessRate: number | null;
};

export type ConversationCostStats = {
  // All-time totals by operation
  totalGbp: number;
  turnGbp: number;
  gradingGbp: number;
  realtimeGbp: number;
  // Volume
  totalTurnCalls: number;
  totalGradingCalls: number;
  totalRealtimeSessions: number;
  // Derived
  avgTurnsPerSession: number | null;
  avgCostPerSession: number | null;
  // This-month per-user breakdown
  thisMonthGbp: number;
  topSpenders: Array<{ userId: string; email: string | null; convCostGbp: number; turnCalls: number; gradingCalls: number }>;
  // Cap proximity: users who have used ≥ 30% of their monthly cost cap this month
  usersNearCap: Array<{ userId: string; email: string | null; monthCostGbp: number; pctOfCap: number }>;
};

export type AdminStats = {
  // Users
  totalUsers: number;
  newUsersLast7d: number;
  // Lessons
  lessonAttemptsTotal: number;
  lessonAttemptsCompleted: number;
  lessonAttemptsLast7d: number;
  // Costs
  totalCostGbp: number;
  // Activity
  dau: DauRow[];
  wau: WauRow[];
  // Funnel & retention
  funnelTotal: number;
  funnelStartedLesson: number;
  day1RetentionPct: number | null;
  day7RetentionPct: number | null;
  // Service health
  capHits: CapHitRow[];
  gradingLatency: LatencyRow[];
  pronunciationLatency: LatencyRow[];
  // Cost per learner
  costPerLearner: CostPerLearnerRow[];
  // Learner progress
  cefrBands: Record<string, number>;
  vocabCardStates: Record<string, number>;
  conversationStats: ConversationStats;
  pronunciationScoreStats: PronunciationScoreStats;
  // Phase B — mastery overlay
  skillMasteryStats: SkillMasteryStats;
  scenarioEngagement: ScenarioEngagementRow[];
  chunkSrsStats: ChunkSrsStats;
  repairStats: RepairStats;
  // Conversation cost analytics
  conversationCostStats: ConversationCostStats;
  // API usage
  usageByOperation: UsageByOperation[];
  // Orgs
  orgs: OrgRow[];
  referralCodes: ReferralCodeRow[];
  utmSources: Array<{ source: string; count: number }>;
  // Cohorts
  cohortReport: CohortReportRow[];
  // Compliance
  consentRates: ConsentRates;
  deletionRequests: Record<string, number>;
  generatedAt: string;
};

// ── Helpers ───────────────────────────────────────────────────────────────────

export async function checkIsAdmin(userId: string): Promise<boolean> {
  // Platform staff only — NOT organisation owners/admins. /admin renders GLOBAL,
  // cross-tenant stats, so org membership must never grant access (that was a
  // cross-tenant PII leak). Fails closed: if platform_admins is unreadable
  // (e.g. migration not yet applied), no one is admin.
  const db = serviceClient();
  const { data } = await db
    .from("platform_admins")
    .select("user_id")
    .eq("user_id", userId)
    .limit(1);
  return (data?.length ?? 0) > 0;
}

function percentile(sorted: number[], p: number): number | null {
  if (sorted.length === 0) return null;
  return sorted[Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)];
}

function avg(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function countBy<T>(rows: T[], key: keyof T): Record<string, number> {
  const out: Record<string, number> = {};
  for (const row of rows) {
    const val = String(row[key] ?? "unknown");
    out[val] = (out[val] ?? 0) + 1;
  }
  return out;
}

// ── Main query ─────────────────────────────────────────────────────────────────

export async function getAdminStats(): Promise<AdminStats> {
  const db = serviceClient();
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const [
    // Existing
    profilesTotal, profilesNew,
    lessonTotal, lessonCompleted, lesson7d,
    billableRes,
    dauRes, cohortRes, funnelRes, day1Res, day7Res,
    // New
    wauRes, capHitsRes, gradingLatRes, pronLatRes,
    costPerLearnerRes, emailsRes,
    cefrBandsRes, vocabStatesRes, convSessionsRes, pronScoresRes,
    orgsRes, membershipsRes,
    referralCodesRes, attributionsRes,
    consentsRes, deletionReqRes,
    // Phase B
    allPrefsRes, stepAttemptsRes,
    // Conversation cost analytics
    convBillableRes, monthlyBillableRes,
  ] = await Promise.all([
    // Existing 11
    db.from("profiles").select("*", { count: "exact", head: true }),
    db.from("profiles").select("*", { count: "exact", head: true }).gte("created_at", sevenDaysAgo),
    db.from("lesson_attempts").select("*", { count: "exact", head: true }),
    db.from("lesson_attempts").select("*", { count: "exact", head: true }).eq("status", "completed"),
    db.from("lesson_attempts").select("*", { count: "exact", head: true }).gte("started_at", sevenDaysAgo),
    db.from("billable_usage").select("service, operation, model, input_units, output_units, cost_estimate_gbp, latency_ms"),
    db.from("v_dau").select("*").limit(14),
    db.from("v_cohort_report").select("*"),
    db.from("v_funnel_signup_to_first_lesson").select("user_id, started_lesson"),
    db.from("v_day1_retention").select("user_id, retained_day1"),
    db.from("v_day7_retention").select("user_id, retained_day7"),
    // New 16
    db.from("v_wau").select("*").limit(8),
    db.from("v_cap_hit_rate").select("*").limit(14),
    db.from("v_ai_grading_latency").select("*").limit(14),
    db.from("v_pronunciation_metrics").select("*").limit(14),
    db.from("v_cost_per_learner").select("user_id, total_calls, total_cost_gbp").limit(10),
    db.from("profiles").select("id, email"),
    db.from("learner_language_profiles").select("current_band"),
    db.from("user_vocab_cards").select("state"),
    db.from("conversation_sessions").select("status"),
    db.from("pronunciation_assessments").select("overall_accuracy, fluency_score, completeness_score, prosody_score"),
    db.from("organisations").select("id, name, slug, type, status"),
    db.from("organisation_memberships").select("organisation_id, role, status").eq("status", "active"),
    db.from("referral_codes").select("code, campaign_name, max_redemptions, expires_at"),
    db.from("user_attributions").select("utm_source"),
    db.from("user_consents").select("consent_type, granted"),
    db.from("data_deletion_requests").select("status"),
    // Phase B — 2 new
    db.from("profiles").select("id, preferences"),
    db.from("step_attempts").select("user_id, attempt_number, is_correct"),
    // Conversation cost analytics — all conversation-related billable_usage rows
    db.from("billable_usage")
      .select("user_id, operation, cost_estimate_gbp, occurred_at")
      .in("operation", [
        BILLABLE_OPERATIONS.CONVERSATION_TURN,
        BILLABLE_OPERATIONS.CONVERSATION_GRADING,
        BILLABLE_OPERATIONS.CONVERSATION_REALTIME_SESSION,
      ]),
    // All billable_usage this month (for cap proximity across all operations)
    db.from("billable_usage")
      .select("user_id, cost_estimate_gbp, occurred_at")
      .gte("occurred_at", new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString()),
  ]);

  // ── Billable usage aggregation ─────────────────────────────────────────────
  type BillableRow = {
    service: string; operation: string; model: string | null;
    input_units: number | null; output_units: number | null;
    cost_estimate_gbp: string | null; latency_ms: number | null;
  };
  const billableRows = (billableRes.data ?? []) as BillableRow[];
  const totalCostGbp = billableRows.reduce((s, r) => s + Number(r.cost_estimate_gbp ?? 0), 0);

  const opMap = new Map<string, {
    service: string; operation: string; calls: number;
    inputUnits: number; outputUnits: number; costGbp: number; latencies: number[];
  }>();
  for (const r of billableRows) {
    const key = `${r.service}::${r.operation}`;
    const e = opMap.get(key) ?? { service: r.service, operation: r.operation, calls: 0, inputUnits: 0, outputUnits: 0, costGbp: 0, latencies: [] };
    e.calls++;
    e.inputUnits += r.input_units ?? 0;
    e.outputUnits += r.output_units ?? 0;
    e.costGbp += Number(r.cost_estimate_gbp ?? 0);
    if (r.latency_ms != null) e.latencies.push(r.latency_ms);
    opMap.set(key, e);
  }
  const SERVICE_ORDER: Record<string, number> = { anthropic: 0, azure: 1, openai: 2 };
  const usageByOperation: UsageByOperation[] = [...opMap.values()]
    .sort((a, b) => (SERVICE_ORDER[a.service] ?? 9) - (SERVICE_ORDER[b.service] ?? 9) || a.operation.localeCompare(b.operation))
    .map(({ service, operation, calls, inputUnits, outputUnits, costGbp, latencies }) => {
      const sorted = [...latencies].sort((a, b) => a - b);
      return { service, operation, calls, inputUnits, outputUnits, costGbp, p50LatencyMs: percentile(sorted, 50), p95LatencyMs: percentile(sorted, 95) };
    });

  // ── Funnel & retention ─────────────────────────────────────────────────────
  type FunnelRow = { user_id: string; started_lesson: boolean };
  const funnel = (funnelRes.data ?? []) as FunnelRow[];
  type RetRow = { user_id: string; retained_day1?: boolean; retained_day7?: boolean };
  const day1 = (day1Res.data ?? []) as RetRow[];
  const day7 = (day7Res.data ?? []) as RetRow[];

  // ── DAU / WAU ──────────────────────────────────────────────────────────────
  type DauRaw = { day: string; active_users: number | string };
  const dau = ((dauRes.data ?? []) as DauRaw[]).map((r) => ({
    day: new Date(r.day).toLocaleDateString("en-GB", { month: "short", day: "numeric" }),
    active_users: Number(r.active_users),
  }));
  type WauRaw = { week_start: string; active_users: number | string };
  const wau = ((wauRes.data ?? []) as WauRaw[]).map((r) => ({
    week: new Date(r.week_start).toLocaleDateString("en-GB", { month: "short", day: "numeric" }),
    active_users: Number(r.active_users),
  }));

  // ── Cap hits ───────────────────────────────────────────────────────────────
  type CapRaw = { day: string; cap_hit_events: number | string; affected_users: number | string; by_cap_type: unknown };
  const capHits: CapHitRow[] = ((capHitsRes.data ?? []) as CapRaw[]).map((r) => ({
    day: new Date(r.day).toLocaleDateString("en-GB", { month: "short", day: "numeric" }),
    cap_hit_events: Number(r.cap_hit_events),
    affected_users: Number(r.affected_users),
    by_cap_type: (typeof r.by_cap_type === "object" && r.by_cap_type !== null) ? r.by_cap_type as Record<string, number> : null,
  }));

  // ── Grading latency ────────────────────────────────────────────────────────
  type LatRaw = { day: string; calls: number | string; p50_ms: string | null; p95_ms: string | null; pct_slow?: string | null };
  const mapLatency = (rows: LatRaw[]): LatencyRow[] => rows.map((r) => ({
    day: new Date(r.day).toLocaleDateString("en-GB", { month: "short", day: "numeric" }),
    calls: Number(r.calls),
    p50_ms: r.p50_ms != null ? Math.round(Number(r.p50_ms)) : null,
    p95_ms: r.p95_ms != null ? Math.round(Number(r.p95_ms)) : null,
    pct_slow: r.pct_slow != null ? Number(r.pct_slow) : null,
  }));
  const gradingLatency = mapLatency((gradingLatRes.data ?? []) as LatRaw[]);
  const pronunciationLatency = mapLatency((pronLatRes.data ?? []) as LatRaw[]);

  // ── Cost per learner ───────────────────────────────────────────────────────
  type CplRaw = { user_id: string; total_calls: string | number; total_cost_gbp: string | null };
  const emailMap = new Map<string, string>(
    ((emailsRes.data ?? []) as Array<{ id: string; email: string }>).map((r) => [r.id, r.email])
  );
  const costPerLearner: CostPerLearnerRow[] = ((costPerLearnerRes.data ?? []) as CplRaw[]).map((r) => ({
    user_id: r.user_id,
    email: emailMap.get(r.user_id) ?? null,
    total_calls: Number(r.total_calls),
    total_cost_gbp: Number(r.total_cost_gbp ?? 0),
  }));

  // ── CEFR bands ─────────────────────────────────────────────────────────────
  const cefrBands = countBy((cefrBandsRes.data ?? []) as Array<{ current_band: string }>, "current_band");

  // ── Vocab card states ──────────────────────────────────────────────────────
  const vocabCardStates = countBy((vocabStatesRes.data ?? []) as Array<{ state: string }>, "state");

  // ── Conversation stats ─────────────────────────────────────────────────────
  const convRows = (convSessionsRes.data ?? []) as Array<{ status: string }>;
  const conversationStats: ConversationStats = {
    total: convRows.length,
    completed: convRows.filter((r) => r.status === "completed").length,
    abandoned: convRows.filter((r) => r.status === "abandoned").length,
  };

  // ── Pronunciation scores ───────────────────────────────────────────────────
  type PronRow = { overall_accuracy: string | null; fluency_score: string | null; completeness_score: string | null; prosody_score: string | null };
  const pronRows = (pronScoresRes.data ?? []) as PronRow[];
  const pronScoreStats: PronunciationScoreStats = {
    count: pronRows.length,
    avgAccuracy: avg(pronRows.map((r) => Number(r.overall_accuracy)).filter((n) => !isNaN(n) && n > 0)),
    avgFluency: avg(pronRows.map((r) => Number(r.fluency_score)).filter((n) => !isNaN(n) && n > 0)),
    avgCompleteness: avg(pronRows.map((r) => Number(r.completeness_score)).filter((n) => !isNaN(n) && n > 0)),
    avgProsody: avg(pronRows.map((r) => Number(r.prosody_score)).filter((n) => !isNaN(n) && n > 0)),
  };

  // ── Organisations ──────────────────────────────────────────────────────────
  type OrgRaw = { id: string; name: string; slug: string; type: string; status: string };
  type MemberRaw = { organisation_id: string; role: string; status: string };
  const memberRows = (membershipsRes.data ?? []) as MemberRaw[];
  const membersByOrg = new Map<string, Record<string, number>>();
  for (const m of memberRows) {
    const roles = membersByOrg.get(m.organisation_id) ?? {};
    roles[m.role] = (roles[m.role] ?? 0) + 1;
    membersByOrg.set(m.organisation_id, roles);
  }
  const orgs: OrgRow[] = ((orgsRes.data ?? []) as OrgRaw[]).map((o) => ({
    ...o,
    membersByRole: membersByOrg.get(o.id) ?? {},
  }));

  // ── Referral codes ─────────────────────────────────────────────────────────
  type RefRaw = { code: string; campaign_name: string | null; max_redemptions: number | null; expires_at: string | null };
  const referralCodes = (referralCodesRes.data ?? []) as ReferralCodeRow[];

  // ── UTM sources ────────────────────────────────────────────────────────────
  const utmMap = countBy((attributionsRes.data ?? []) as Array<{ utm_source: string | null }>, "utm_source");
  const utmSources = Object.entries(utmMap)
    .map(([source, count]) => ({ source: source === "null" ? "(none)" : source, count }))
    .sort((a, b) => b.count - a.count);

  // ── Consent rates ──────────────────────────────────────────────────────────
  type ConsentRaw = { consent_type: string; granted: boolean };
  const consentRows = (consentsRes.data ?? []) as ConsentRaw[];
  const consentRates: ConsentRates = {};
  for (const r of consentRows) {
    const e = consentRates[r.consent_type] ?? { granted: 0, total: 0 };
    e.total++;
    if (r.granted) e.granted++;
    consentRates[r.consent_type] = e;
  }

  // ── Deletion requests ──────────────────────────────────────────────────────
  const deletionRequests = countBy((deletionReqRes.data ?? []) as Array<{ status: string }>, "status");

  // ── Phase B: skill mastery aggregation (from profiles.preferences JSONB) ──
  type PrefRow = { id: string; preferences: Record<string, unknown> | null };
  type SkillRec = { skillId: string; mastery: number; errorCount: number; evidenceCount: number; status: string };
  type ScenRec  = { scenarioId: string; mastery: number; completions: number };
  type ChunkRec = { scenarioChunkId: string; dueAt: string | null };

  const allPrefs = (allPrefsRes.data ?? []) as PrefRow[];
  const nowMs = Date.now();

  // Skill mastery
  const skillAccum = new Map<string, { totalMastery: number; totalError: number; evidenceSum: number; count: number }>();
  const statusCounts: Record<string, number> = {};
  let skillTotalRecords = 0;
  let learnersWithSkillData = 0;

  // Chunk SRS
  let chunkTotalCards = 0;
  let chunkDueNow = 0;
  const learnersWithDue = new Set<string>();

  // Scenario engagement
  const scenAccum = new Map<string, { totalMastery: number; completions: number; learnerCount: number }>();

  for (const row of allPrefs) {
    const prefs = row.preferences ?? {};
    const skillProgress = (prefs.learnerSkillProgress as SkillRec[] | undefined) ?? [];
    const scenProgress  = (prefs.learnerScenarioProgress as ScenRec[] | undefined) ?? [];
    const chunkProgress = (prefs.learnerChunkProgress as ChunkRec[] | undefined) ?? [];

    if (skillProgress.length > 0) learnersWithSkillData++;

    for (const s of skillProgress) {
      skillTotalRecords++;
      const key = s.skillId;
      const e = skillAccum.get(key) ?? { totalMastery: 0, totalError: 0, evidenceSum: 0, count: 0 };
      e.totalMastery += s.mastery;
      e.totalError += s.errorCount;
      e.evidenceSum += s.evidenceCount;
      e.count++;
      skillAccum.set(key, e);
      statusCounts[s.status] = (statusCounts[s.status] ?? 0) + 1;
    }

    for (const sc of scenProgress) {
      const e = scenAccum.get(sc.scenarioId) ?? { totalMastery: 0, completions: 0, learnerCount: 0 };
      e.totalMastery += sc.mastery;
      e.completions += sc.completions;
      e.learnerCount++;
      scenAccum.set(sc.scenarioId, e);
    }

    for (const c of chunkProgress) {
      chunkTotalCards++;
      if (c.dueAt !== null && new Date(c.dueAt).getTime() <= nowMs) {
        chunkDueNow++;
        learnersWithDue.add(row.id);
      }
    }
  }

  const hardestSkills = [...skillAccum.entries()]
    .map(([skillId, e]) => ({
      skillId,
      learnerCount: e.count,
      avgMastery: e.totalMastery / e.count,
      avgErrorRate: e.evidenceSum > 0 ? e.totalError / e.evidenceSum : 0,
    }))
    .sort((a, b) => a.avgMastery - b.avgMastery)
    .slice(0, 10);

  const skillMasteryStats: SkillMasteryStats = {
    totalRecords: skillTotalRecords,
    learnersWithData: learnersWithSkillData,
    byStatus: statusCounts,
    hardestSkills,
  };

  const scenarioEngagement: ScenarioEngagementRow[] = [...scenAccum.entries()]
    .map(([scenarioId, e]) => ({
      scenarioId,
      learnerCount: e.learnerCount,
      completionCount: e.completions,
      avgMastery: e.learnerCount > 0 ? e.totalMastery / e.learnerCount : 0,
    }))
    .sort((a, b) => b.learnerCount - a.learnerCount);

  const chunkSrsStats: ChunkSrsStats = {
    totalCards: chunkTotalCards,
    dueNow: chunkDueNow,
    learnersWithDueCards: learnersWithDue.size,
  };

  // ── Phase B: step attempt / repair stats ───────────────────────────────────
  type StepAttemptRow = { user_id: string; attempt_number: number; is_correct: boolean };
  const stepRows = (stepAttemptsRes.data ?? []) as StepAttemptRow[];
  const firstAttempts = stepRows.filter((r) => r.attempt_number === 1);
  const retryAttempts = stepRows.filter((r) => r.attempt_number > 1);
  const repairStats: RepairStats = {
    totalStepAttempts: stepRows.length,
    retriedAttempts: retryAttempts.length,
    retryRate: stepRows.length > 0 ? (100 * retryAttempts.length) / stepRows.length : null,
    firstAttemptSuccessRate: firstAttempts.length > 0
      ? (100 * firstAttempts.filter((r) => r.is_correct).length) / firstAttempts.length
      : null,
    retrySuccessRate: retryAttempts.length > 0
      ? (100 * retryAttempts.filter((r) => r.is_correct).length) / retryAttempts.length
      : null,
  };

  // ── Conversation cost analytics ────────────────────────────────────────────
  type ConvBillableRow = { user_id: string | null; operation: string; cost_estimate_gbp: string | null; occurred_at: string };
  const convRows2 = (convBillableRes.data ?? []) as ConvBillableRow[];

  let turnGbp = 0, gradingGbp = 0, realtimeGbp = 0;
  let totalTurnCalls = 0, totalGradingCalls = 0, totalRealtimeSessions = 0;

  const convByUser = new Map<string, { turnCalls: number; gradingCalls: number; costGbp: number }>();

  for (const r of convRows2) {
    const cost = Number(r.cost_estimate_gbp ?? 0);
    if (r.operation === BILLABLE_OPERATIONS.CONVERSATION_TURN) {
      turnGbp += cost; totalTurnCalls++;
    } else if (r.operation === BILLABLE_OPERATIONS.CONVERSATION_GRADING) {
      gradingGbp += cost; totalGradingCalls++;
    } else if (r.operation === BILLABLE_OPERATIONS.CONVERSATION_REALTIME_SESSION) {
      realtimeGbp += cost; totalRealtimeSessions++;
    }
    if (r.user_id) {
      const e = convByUser.get(r.user_id) ?? { turnCalls: 0, gradingCalls: 0, costGbp: 0 };
      e.costGbp += cost;
      if (r.operation === BILLABLE_OPERATIONS.CONVERSATION_TURN) e.turnCalls++;
      if (r.operation === BILLABLE_OPERATIONS.CONVERSATION_GRADING) e.gradingCalls++;
      convByUser.set(r.user_id, e);
    }
  }

  const totalConvGbp = turnGbp + gradingGbp + realtimeGbp;

  // Approximate: each grading call = 1 completed session; cost / sessions = avg cost per session
  const avgCostPerSession = totalGradingCalls > 0 ? totalConvGbp / totalGradingCalls : null;
  // Turns per session ≈ turn calls / grading calls (each session ends in one grading call)
  const avgTurnsPerSession = totalGradingCalls > 0 ? totalTurnCalls / totalGradingCalls : null;

  // This-month conversation spend across all users
  const nowIso = new Date().toISOString();
  const monthStartIso = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
  const thisMonthConvGbp = convRows2
    .filter(r => r.occurred_at >= monthStartIso && r.occurred_at <= nowIso)
    .reduce((s, r) => s + Number(r.cost_estimate_gbp ?? 0), 0);

  const topSpenders: ConversationCostStats["topSpenders"] = [...convByUser.entries()]
    .sort((a, b) => b[1].costGbp - a[1].costGbp)
    .slice(0, 15)
    .map(([userId, e]) => ({
      userId,
      email: emailMap.get(userId) ?? null,
      convCostGbp: e.costGbp,
      turnCalls: e.turnCalls,
      gradingCalls: e.gradingCalls,
    }));

  // Cap proximity — all users with ≥ 30% of monthly cost cap spent this month
  type MonthlyRow = { user_id: string | null; cost_estimate_gbp: string | null };
  const monthlyRows = (monthlyBillableRes.data ?? []) as MonthlyRow[];
  const monthlyCostByUser = new Map<string, number>();
  for (const r of monthlyRows) {
    if (!r.user_id) continue;
    monthlyCostByUser.set(r.user_id, (monthlyCostByUser.get(r.user_id) ?? 0) + Number(r.cost_estimate_gbp ?? 0));
  }
  const CAP_THRESHOLD_PCT = 30;
  const usersNearCap: ConversationCostStats["usersNearCap"] = [...monthlyCostByUser.entries()]
    .map(([userId, monthCostGbp]) => ({
      userId,
      email: emailMap.get(userId) ?? null,
      monthCostGbp,
      pctOfCap: (monthCostGbp / CAPS.MONTHLY_COST_GBP) * 100,
    }))
    .filter(r => r.pctOfCap >= CAP_THRESHOLD_PCT)
    .sort((a, b) => b.pctOfCap - a.pctOfCap);

  const conversationCostStats: ConversationCostStats = {
    totalGbp: totalConvGbp,
    turnGbp,
    gradingGbp,
    realtimeGbp,
    totalTurnCalls,
    totalGradingCalls,
    totalRealtimeSessions,
    avgTurnsPerSession,
    avgCostPerSession,
    thisMonthGbp: thisMonthConvGbp,
    topSpenders,
    usersNearCap,
  };

  return {
    totalUsers: profilesTotal.count ?? 0,
    newUsersLast7d: profilesNew.count ?? 0,
    totalCostGbp,
    lessonAttemptsTotal: lessonTotal.count ?? 0,
    lessonAttemptsCompleted: lessonCompleted.count ?? 0,
    lessonAttemptsLast7d: lesson7d.count ?? 0,
    dau,
    wau,
    conversationCostStats,
    usageByOperation,
    cohortReport: (cohortRes.data ?? []) as CohortReportRow[],
    funnelTotal: funnel.length,
    funnelStartedLesson: funnel.filter((r) => r.started_lesson).length,
    day1RetentionPct: day1.length > 0 ? Math.round((100 * day1.filter((r) => r.retained_day1).length) / day1.length) : null,
    day7RetentionPct: day7.length > 0 ? Math.round((100 * day7.filter((r) => r.retained_day7).length) / day7.length) : null,
    capHits,
    gradingLatency,
    pronunciationLatency,
    costPerLearner,
    cefrBands,
    vocabCardStates,
    conversationStats,
    pronunciationScoreStats: pronScoreStats,
    skillMasteryStats,
    scenarioEngagement,
    chunkSrsStats,
    repairStats,
    orgs,
    referralCodes,
    utmSources,
    consentRates,
    deletionRequests,
    generatedAt: new Date().toISOString(),
  };
}
