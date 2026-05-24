# ADR-001: `Exercise.requiredTerms` as the Single Source of Truth for Learner Chip Data

**Status:** Accepted  
**Date:** 2026-05-23

## Context

The app shows learners "chip" indicators for vocabulary/phrases they should use in an exercise. Two parallel systems had grown independently:

- `ConversationConfig.requiredWords` — used by `ConversationPlayer` to drive chip display and grading API payloads
- `Exercise.requiredTerms` — introduced for transfer/production steps in `LessonPlayer`

`getConversationTargetPhrases` (from `lib/conversation-targets.ts`) also supplied SRS scheduling item IDs that were incorrectly mixed into chip display in the conversation player.

This divergence meant the same concept was defined in two places with inconsistent wildcard support (no wildcards in `requiredWords`, `...` wildcards in `requiredTerms`).

## Decision

`Exercise.requiredTerms: string[]` is the single source of truth for all learner-facing chip data across all exercise types (transfer, production, conversation). `ConversationConfig.requiredWords` has been removed.

`getConversationTargetPhrases` results are SRS scheduling items only — they must not appear in chip display.

The `matchesTerm` / `termToRegex` utilities live in `lib/types.ts` and are imported by all consumers.

The `<TermChips>` component in `components/term-chips.tsx` is the single chip renderer used by all exercise players.

## Consequences

### Positive
- One place to edit chip data per exercise
- Wildcard matching (`"eerst...maar nu"`) works uniformly across all exercise types
- `<TermChips>` ensures consistent visual behaviour
- Grader receives `requiredTerms` from the exercise object, not from a separate config field

### Negative / Trade-offs
- `ConversationPlayer` no longer receives `lesson` as a prop (it was only needed for `unitVocabulary` chip display)

## Alternatives Considered

| Alternative | Why Rejected |
|---|---|
| Keep `requiredWords` and alias to `requiredTerms` | Perpetuates two sources; TS would allow both |
| Derive chips from `targetItemIds` | SRS items != pedagogically salient learner chips; different granularity |

## Enforcement

- TypeScript: `ConversationConfig` no longer has `requiredWords`; any re-addition is a type error
- `scripts/check-architecture.ts`: grep rule `no_requiredwords_in_conversation_config` fails if `requiredWords` appears in any component file
- `<TermChips>` must be used for all chip rendering — the arch-check also detects inline chip-style patterns outside that file
