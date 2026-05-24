# ADR-002: All Shared Types, Constants, and Pure Utilities in `lib/types.ts`

**Status:** Accepted  
**Date:** 2026-05-23

## Context

TypeScript types, constants, and pure utility functions that are shared between the server (API routes, `lib/logic.ts`) and the client (React components) need to live somewhere both sides can import. Next.js enforces that server-only modules cannot be imported by client components, so these shared artefacts cannot live in `lib/logic.ts` or any server-only file.

Early in the codebase, constants like `GRADE_COLORS` and functions like `matchesTerm` were duplicated in multiple component files.

## Decision

`lib/types.ts` is the canonical home for:
- All TypeScript interfaces and type aliases
- Shared constants (`GRADE_COLORS`, `SELF_RATING_STEP_TYPES`, `STEP_RATING_CONFIGS`, `CANONICAL_LESSON_STEP_ORDER`)
- Pure utilities shared between server and client (`matchesTerm`, `termToRegex`, `getStepRatingConfig`)

`lib/types.ts` must remain side-effect free and must not import from any other project file.

## Consequences

### Positive
- Components import from one place; no duplication
- `depcruise` can enforce the boundary: components → types ✓, types → components ✗

### Negative / Trade-offs
- The file may grow large; mitigate by keeping it focused on shared contract types and utilities only

## Alternatives Considered

| Alternative | Why Rejected |
|---|---|
| Separate `lib/constants.ts` and `lib/utils.ts` | Adds indirection with little benefit at current scale |
| Inline in each component | Already caused `GRADE_COLORS` duplication that this ADR resolves |

## Enforcement

- `scripts/check-architecture.ts`: grep rule `no_grade_colors_redefinition` fails if `GRADE_COLORS` is defined outside `lib/types.ts`
- `.dependency-cruiser.cjs`: `lib/types.ts` is not allowed to import from any other local module
