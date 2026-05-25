// Centralised auth + error-envelope wrapper for protected API routes.
//
// Every route that requires an authenticated learner should use this wrapper
// instead of repeating the `getCurrentUserId() + 401` pattern. The single
// source of truth makes auth boundaries auditable and uniform.

import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserId } from "@/lib/auth/session";
import { handleApiError } from "@/app/_lib/api";
import { errorEnvelope } from "@/lib/errors";

export type AuthedRouteContext<P = Record<string, never>> = {
  params: P;
  userId: string;
};

type AuthedHandler<P> = (
  request: NextRequest,
  context: AuthedRouteContext<P>
) => Promise<NextResponse>;

type NextRouteHandlerContext<P> = { params: Promise<P> };

/**
 * Wrap a route handler so it only runs for authenticated requests.
 * Unauthenticated requests get a standard 401 envelope and the handler
 * never runs. Thrown errors flow through `handleApiError`.
 *
 * Usage:
 * ```ts
 * export const POST = withApiAuth(async (request, { userId }) => { ... });
 *
 * // For dynamic routes:
 * export const POST = withApiAuth<{ sessionId: string }>(
 *   async (request, { params, userId }) => { ... }
 * );
 * ```
 */
export function withApiAuth<P = Record<string, never>>(
  handler: AuthedHandler<P>
): (request: NextRequest, context: NextRouteHandlerContext<P>) => Promise<NextResponse> {
  return async (request, routeContext) => {
    try {
      const userId = await getCurrentUserId();
      if (!userId) {
        return NextResponse.json(
          errorEnvelope("unauthorized", "Please sign in to continue."),
          { status: 401 }
        );
      }
      // Next.js 15 routes receive `params` as a Promise; await once here so
      // every handler sees a resolved value.
      const params = (await routeContext.params) ?? ({} as P);
      return await handler(request, { params, userId });
    } catch (error) {
      return handleApiError(error);
    }
  };
}
