// lib/limits.ts — pure cap definitions and enforcement helpers.
// No DB, no env, no fetch. All queries happen in lib/store.ts.

// ── Input size caps (A10.4) ───────────────────────────────────────────────────

/** Maximum characters accepted for a writing submission. */
export const WRITING_MAX_CHARS = 2_000;

/**
 * Maximum base64-encoded audio payload in bytes.
 * Approximately 60 seconds of 16kHz 16-bit mono WAV before base64 encoding,
 * allowing for some overhead from compressed formats.
 */
export const AUDIO_MAX_BASE64_BYTES = 3_500_000;

/** Maximum conversation history turns before the server rejects a new turn. */
export const CONVERSATION_MAX_TURNS = 20;

// ── Daily / monthly usage caps ────────────────────────────────────────────────

export const CAPS = {
  GRADING_DAILY: 25,       // rubric_grading calls per calendar day
  PRONUNCIATION_DAILY: 50, // pronunciation calls per calendar day
  CONVERSATION_DAILY: 10,  // conversation_grading calls per calendar day
  MONTHLY_COST_GBP: 5.00,  // cumulative cost ceiling per calendar month
} as const;

// ── Types ─────────────────────────────────────────────────────────────────────

export type CapKind =
  | "grading_daily"
  | "pronunciation_daily"
  | "conversation_daily"
  | "cost_monthly";

export type CapErrorCode =
  | "cap_grading_daily"
  | "cap_pronunciation_daily"
  | "cap_conversation_daily"
  | "cap_cost_monthly";

export type DailyUsage = {
  gradingCalls: number;
  pronunciationCalls: number;
  conversationCalls: number;
  costGbpToday: number;
  costGbpThisMonth: number;
};

// ── CapExceededError ──────────────────────────────────────────────────────────

export class CapExceededError extends Error {
  public readonly errorCode: CapErrorCode;
  public readonly learnerMessage: string;
  public readonly resetsAt: Date | undefined;

  constructor(errorCode: CapErrorCode, learnerMessage: string, resetsAt?: Date) {
    super(learnerMessage);
    this.name = "CapExceededError";
    this.errorCode = errorCode;
    this.learnerMessage = learnerMessage;
    this.resetsAt = resetsAt;
  }
}

// ── Pure cap check ────────────────────────────────────────────────────────────

function tomorrowMidnight(): Date {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Returns whether the action is allowed given current usage. Pure — no I/O. */
export function checkUserCap(
  usage: DailyUsage,
  kind: CapKind
): { allowed: boolean; resetsAt?: Date } {
  switch (kind) {
    case "grading_daily":
      return { allowed: usage.gradingCalls < CAPS.GRADING_DAILY, resetsAt: tomorrowMidnight() };
    case "pronunciation_daily":
      return { allowed: usage.pronunciationCalls < CAPS.PRONUNCIATION_DAILY, resetsAt: tomorrowMidnight() };
    case "conversation_daily":
      return { allowed: usage.conversationCalls < CAPS.CONVERSATION_DAILY, resetsAt: tomorrowMidnight() };
    case "cost_monthly":
      return { allowed: usage.costGbpThisMonth < CAPS.MONTHLY_COST_GBP };
  }
}
