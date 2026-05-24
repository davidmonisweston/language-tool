# ADR-007: LLM Rubric Grading with Structured Tool Use

**Status:** Accepted  
**Date:** 2026-05-23

## Context

Dutch open-ended exercises (rubric scoring mode) cannot be graded deterministically. An LLM grader is needed, but free-text LLM responses are hard to parse reliably and can drift in format.

The grader needs to return a structured result covering: correctness score, communicative success, error classification, hints, explanation, specific error tokens, and confirmed required terms.

## Decision

The Anthropic API is called with `tool_choice: { type: "tool", name: "submit_rubric_grade" }`, forcing the model to return a structured JSON tool-use block rather than free text. The tool schema is defined in `lib/anthropic.ts` as `RUBRIC_TOOL`.

The system prompt instructs the grader through four explicit steps: spell-check, grammar-check, scoring, and required-terms confirmation.

If the API key is absent, the app falls back to deterministic grading (`hasAnthropicRubricSupport()` returns false). This allows development without an API key.

`parseRubricToolResponse` is exported for unit testing without mocking `fetch`.

## Consequences

### Positive
- Structured tool-use eliminates format drift
- `parseRubricToolResponse` is independently testable
- Graceful degradation when API key is absent
- `confirmedTerms` from the grader feeds directly into chip state on the feedback screen

### Negative / Trade-offs
- Each rubric call has ~400ms latency and costs API tokens
- Grader quality is bounded by the model; rare hallucinations in error detection are possible
- Temperature is fixed at 0 to maximise consistency

## Alternatives Considered

| Alternative | Why Rejected |
|---|---|
| Free-text response + regex parsing | Brittle; any format change breaks parsing |
| Deterministic-only grading | Insufficient for open-ended production tasks |
| Streaming response | Not needed; 400ms acceptable for grading UX |

## Enforcement

- `lib/anthropic.ts` is the only file that calls the Anthropic API
- `lib/anthropic.test.ts`: `parseRubricToolResponse` is unit tested for score clamping, error parsing, and confirmedTerms extraction
