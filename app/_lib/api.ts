// API route helpers: standard error envelope and withErrorHandling wrapper.

import { NextRequest, NextResponse } from "next/server";
import { CapExceededError } from "@/lib/limits";
import {
  AiUnavailableError,
  PronunciationUnclearError,
  errorEnvelope,
  type LearnerErrorCode,
} from "@/lib/errors";

// ── handleApiError ────────────────────────────────────────────────────────────

/**
 * Convert any thrown value into a standard { ok: false, errorCode, learnerMessage }
 * response. Call this in the catch block of any route handler.
 */
export function handleApiError(error: unknown): NextResponse {
  // Cap exceeded — 429
  if (error instanceof CapExceededError) {
    return NextResponse.json(
      errorEnvelope(error.errorCode, error.learnerMessage, error.resetsAt),
      { status: 429 }
    );
  }

  // AI temporarily unavailable — 503
  if (error instanceof AiUnavailableError) {
    return NextResponse.json(
      errorEnvelope(error.errorCode, error.learnerMessage),
      { status: 503 }
    );
  }

  // Pronunciation unclear — 422
  if (error instanceof PronunciationUnclearError) {
    return NextResponse.json(
      errorEnvelope(error.errorCode, error.learnerMessage),
      { status: 422 }
    );
  }

  // Not-found signals embedded in error messages (transitional — remove once store throws typed errors)
  const msg = error instanceof Error ? error.message : String(error);
  if (msg.includes("not found") || msg.includes("Not found")) {
    return NextResponse.json(
      errorEnvelope("not_found", "The requested resource was not found."),
      { status: 404 }
    );
  }

  // Generic 500 — never expose internals to the learner
  return NextResponse.json(
    errorEnvelope(
      "unknown",
      "Something went wrong. Please try again or come back to this step later."
    ),
    { status: 500 }
  );
}

// ── withErrorHandling ─────────────────────────────────────────────────────────

type RouteHandler<C = unknown> = (
  request: NextRequest,
  context: C
) => Promise<NextResponse>;

/**
 * Wraps a route handler so all unhandled throws produce a standard error envelope.
 * Use for routes without complex params; for dynamic routes use handleApiError directly.
 */
export function withErrorHandling<C = unknown>(
  handler: RouteHandler<C>
): RouteHandler<C> {
  return async (request, context) => {
    try {
      return await handler(request, context);
    } catch (error) {
      return handleApiError(error);
    }
  };
}

// ── Input validation helpers ───────────────────────────────────────────────────

export function badRequest(errorCode: LearnerErrorCode, learnerMessage: string): NextResponse {
  return NextResponse.json(errorEnvelope(errorCode, learnerMessage), { status: 400 });
}
