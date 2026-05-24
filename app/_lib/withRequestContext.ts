// Per-request context helper for analytics event emission.
// Resolves userId, cohortId, organisationId, and requestId once per request.

import type { NextRequest } from "next/server";
import { getCurrentUserId } from "@/lib/auth/session";
import { getActiveCohortContext } from "@/lib/auth/context";
import type { EventContext } from "@/lib/analytics/events";

export type RequestContext = EventContext & { userId?: string };

/**
 * Resolves the full request context (userId, cohort, requestId).
 * Returns undefineds for unauthenticated requests.
 */
export async function getRequestContext(request?: NextRequest): Promise<RequestContext> {
  const requestId = request?.headers.get("x-request-id") ?? crypto.randomUUID();
  const userId = await getCurrentUserId();

  if (!userId) {
    return { userId: undefined, organisationId: null, cohortId: null, requestId };
  }

  const cohortCtx = await getActiveCohortContext(userId);
  return {
    userId,
    organisationId: cohortCtx.organisationId,
    cohortId: cohortCtx.cohortId,
    requestId,
  };
}
