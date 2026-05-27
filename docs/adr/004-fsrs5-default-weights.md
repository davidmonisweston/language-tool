# ADR-004: FSRS-5 with Hard < Easy < Good Grade Ordering and Default Weights

**Status:** Accepted  
**Date:** 2026-05-23

## Context

The app uses FSRS-5 (Free Spaced Repetition Scheduler version 5) for review scheduling. FSRS-5 maps four grade labels to stability/difficulty updates. The standard FSRS-5 grade ordering is Again < Hard < Good < Easy, which is counterintuitive for learners ("Easy" appearing after "Good" in a difficulty-ordered UI).

We also needed a decision on whether to use fixed FSRS-5 default weights or allow per-user calibration.

## Decision

Grade labels use the order: **Again (1) < Hard (2) < Good (3) < Easy (4)**, displayed left to right in grade buttons.

Default FSRS-5 weights (`W` array, 17 values) are the published FSRS-5 defaults from the paper. No per-user calibration is implemented; all users share the same weights.

Grades map to FSRS operations:
- Grade 1 (Again): lapses the card, resets stability
- Grade 2 (Hard): applies "hard" stability multiplier
- Grade 3 (Good): applies "good" stability multiplier  
- Grade 4 (Easy): applies "easy" stability multiplier with bonus interval

## Consequences

### Positive
- Grade button order matches learner mental model (hardest → easiest)
- Default weights are well-calibrated across millions of FSRS users
- No calibration machinery needed at current scale

### Negative / Trade-offs
- Default weights may not optimally fit Dutch language learning; revisit if retention data is collected

## Alternatives Considered

| Alternative | Why Rejected |
|---|---|
| Easy < Good < Hard ordering | Standard but counterintuitive in UI |
| Per-user weight calibration | Requires substantial review history; overkill at current scale |

## Enforcement

- `lib/logic.ts` is the single FSRS implementation; no other file should contain stability/interval calculations
- `docs/PEDAGOGY.md` documents the grade semantics for content authors
