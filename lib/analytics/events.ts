// lib/analytics/events.ts — typed event taxonomy and emit function.
// All event emission goes through here; the store layer handles persistence.

import { writeUsageEvent } from "@/lib/store";

// ── Event names ───────────────────────────────────────────────────────────────

export type EventName =
  // Auth / onboarding
  | "signup"
  | "onboarding_complete"
  // Lessons
  | "lesson_started"
  | "lesson_completed"
  // Steps
  | "step_started"
  | "step_completed"
  // Writing / AI
  | "writing_submitted"
  | "ai_feedback_received"
  // Pronunciation
  | "pronunciation_submitted"
  | "pronunciation_feedback_received"
  // Vocab review
  | "vocab_review_completed"
  // Conversation
  | "conversation_started"
  | "conversation_turn_completed"
  | "conversation_graded"
  // Limits
  | "cap_hit";

// ── Context ───────────────────────────────────────────────────────────────────

export type EventContext = {
  userId?: string;
  organisationId?: string | null;
  cohortId?: string | null;
  requestId?: string;
};

// ── emit ─────────────────────────────────────────────────────────────────────

/**
 * Fire-and-forget analytics event. Never throws — a write failure must not
 * interrupt the learning experience.
 */
export async function emit(
  eventName: EventName,
  context: EventContext,
  metadata?: Record<string, unknown>
): Promise<void> {
  try {
    await writeUsageEvent({
      userId: context.userId,
      organisationId: context.organisationId,
      cohortId: context.cohortId,
      eventName,
      context: context.requestId ? { requestId: context.requestId } : {},
      metadata,
    });
  } catch {
    // Fire-and-forget: event write failure must never interrupt the learning experience.
  }
}
