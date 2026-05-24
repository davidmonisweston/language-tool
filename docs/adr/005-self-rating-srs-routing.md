# ADR-005: Self-Rating Drives SRS Only for Retrieval Step Types

**Status:** Accepted  
**Date:** 2026-05-23

## Context

Not all exercise types involve retrieving a known item from memory. For input, comprehension, and conversation steps the learner is processing new or partially-known material — their self-rating reflects comprehension ease, not recall effort. Using self-ratings from these steps to drive FSRS stability updates would produce misleading schedules.

## Decision

`SELF_RATING_STEP_TYPES` (defined in `lib/types.ts`) lists the step types whose self-rating should override auto-grading for SRS scheduling:

```
retrieval, controlled_practice, production, transfer
```

For all other step types (input, comprehension_task, noticing, focus_on_form, feedback, conversation, reflection), the auto-grade from `evaluateExercise` is used for SRS, and the self-rating is recorded for analytics only.

The step-level rating UI (`STEP_RATING_CONFIGS`, `getStepRatingConfig`) selects appropriate question phrasing and button labels per step type:
- `recall` mode for retrieval/controlled_practice
- `freeProduction` mode for production/transfer  
- `reading` mode for input/comprehension_task
- `general` mode for everything else

## Consequences

### Positive
- SRS schedules reflect genuine memory retrieval effort
- Rating UI wording matches the actual cognitive demand of each step type
- Step types can be added or reclassified without touching SRS logic — just update `SELF_RATING_STEP_TYPES`

### Negative / Trade-offs
- Conversation steps do not feed retrieval-based SRS, which means vocabulary encountered in conversation is scheduled based on prior exposures only

## Alternatives Considered

| Alternative | Why Rejected |
|---|---|
| Use self-rating for all step types | Would conflate comprehension ease with recall effort |
| No self-rating at all | Loses valuable learner signal for production/transfer steps |

## Enforcement

- `SELF_RATING_STEP_TYPES` is the single definition; `lib/logic.ts` references it via import
- `lib/logic.test.ts`: test `"SELF_RATING_STEP_TYPES matches..."` verifies the set contents
