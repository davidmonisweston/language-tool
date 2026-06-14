// Typed learner-safe errors and the standard API error envelope.
// Every API route returns this shape on failure — never a raw stack trace.

import type { CapErrorCode } from "@/lib/limits";

// ── Error codes ───────────────────────────────────────────────────────────────

export type LearnerErrorCode =
  | CapErrorCode
  | "ai_unavailable"
  | "pronunciation_unclear"
  | "audio_too_large"
  | "input_too_long"
  | "not_found"
  | "unauthorized"
  | "consent_required"
  | "unknown";

// ── Standard envelope ─────────────────────────────────────────────────────────

export type ErrorEnvelope = {
  ok: false;
  errorCode: LearnerErrorCode;
  learnerMessage: string;
  retryAfter?: string;
};

export function errorEnvelope(
  errorCode: LearnerErrorCode,
  learnerMessage: string,
  retryAfter?: Date
): ErrorEnvelope {
  return {
    ok: false,
    errorCode,
    learnerMessage,
    retryAfter: retryAfter?.toISOString(),
  };
}

// ── Typed error classes ────────────────────────────────────────────────────────

export class AiUnavailableError extends Error {
  readonly errorCode = "ai_unavailable" as const;
  readonly learnerMessage =
    "Feedback is temporarily unavailable. You can continue, or come back to this step later.";

  constructor(cause?: unknown) {
    super("AI provider unavailable", { cause });
    this.name = "AiUnavailableError";
  }
}

export class PronunciationUnclearError extends Error {
  readonly errorCode = "pronunciation_unclear" as const;
  readonly learnerMessage =
    "I couldn't analyse the audio clearly. Try again in a quieter place, or continue with text practice.";

  constructor(cause?: unknown) {
    super("Pronunciation audio unclear", { cause });
    this.name = "PronunciationUnclearError";
  }
}
