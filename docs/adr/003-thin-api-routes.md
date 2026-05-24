# ADR-003: API Routes Are Thin Orchestrators

**Status:** Accepted  
**Date:** 2026-05-23

## Context

Next.js API routes under `app/api/` could accumulate business logic over time, making them hard to test and causing the same logic to be duplicated across routes.

## Decision

API routes are thin orchestrators. They:
1. Parse and validate the incoming request
2. Delegate all business logic to functions in `lib/logic.ts` or `lib/anthropic.ts`
3. Persist state via helpers in `lib/data.ts`
4. Return a JSON response

No scoring, scheduling, or feedback-building logic lives in an API route. Routes do not import from other routes.

## Consequences

### Positive
- All business logic is unit-testable without HTTP
- Logic is reusable across routes (e.g. `buildFeedback` called from both lesson advance and review attempt routes)
- Routes stay small and readable

### Negative / Trade-offs
- Requires discipline; easy to slip logic into a route handler "just this once"

## Alternatives Considered

| Alternative | Why Rejected |
|---|---|
| Route-local helper functions | Would fragment logic and make cross-route reuse impossible |
| Service layer separate from `lib/logic.ts` | Unnecessary indirection at current scale |

## Enforcement

- `depcruise`: API routes are not allowed to import from other API routes
- Code review: PRs adding non-trivial logic directly to route handlers should move it to `lib/logic.ts`
