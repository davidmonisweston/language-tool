# ADR-011: Provider Abstraction Layer

**Status:** Accepted  
**Date:** 2026-05-24

## Context

The app calls Anthropic, Azure Speech, and OpenAI directly from `lib/logic.ts` and API routes. This creates tight coupling: the cost of switching providers is high, mocking for CI is impossible without real API keys, and cost tracking has no single interception point.

## Decision

All AI/speech provider calls go through a capability layer under `lib/providers/`:

```
lib/providers/
  grading.ts       — gradeWithRubric, explainFeedback, gradeConversation
  tts.ts           — synthesizeSpeech
  pronunciation.ts — assessPronunciation
  conversation.ts  — getConversationOpening, submitConversationTurn
  adapters/
    anthropic.ts   — Anthropic fetch implementation
    azure-speech.ts — Azure TTS + pronunciation implementation
    openai.ts      — OpenAI audio conversation implementation
    mock.ts        — Deterministic mock (PROVIDER_MOCK=true)
```

Capability files select the adapter based on env vars, return a normalised result type, and will write `billable_usage` rows in A10.

## Consequences

- `lib/anthropic.ts`, `lib/azure/*`, `lib/openai/conversation.ts` may only be imported from within `lib/providers/adapters/`. Enforced by struct-check rules (ADR-011).
- `PROVIDER_MOCK=true` runs the whole app with deterministic AI responses — no real API calls in CI.
- Swapping a provider (e.g. Anthropic → Gemini for grading) requires adding one adapter file and changing one env var.
- Billable usage tracking is centrally enforceable at the capability layer.
