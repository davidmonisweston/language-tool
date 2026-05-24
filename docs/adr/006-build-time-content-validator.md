# ADR-006: Build-Time Content Validator for Lesson Data

**Status:** Accepted  
**Date:** 2026-05-23

## Context

`lib/data.ts` contains all lesson content as TypeScript objects. TypeScript checks structural types (required fields, correct types) but cannot enforce pedagogical rules such as:
- Transfer exercises must have `requiredTerms`
- Conversation exercises must have a `conversationConfig`
- Controlled practice prompts must not repeat the noticing prompt verbatim
- Register-switch conversations must budget enough turns

These rules were discovered through live testing rather than caught at development time, causing regressions.

## Decision

`scripts/validate-lessons.ts` runs at build/check time (part of `npm run check`) and enforces a growing set of lesson content rules. Each rule has a unique string ID. Violations are reported with the exercise ID and rule ID.

New rules are added whenever a bug is found through live testing that existing checks did not catch — see `CLAUDE.md` "Testing discipline" section.

## Consequences

### Positive
- Pedagogical regressions caught before they reach learners
- Rules accumulate as institutional knowledge in code (not in someone's head)
- Validator test suite in `scripts/validate-lessons.test.ts` keeps rules from having false positives

### Negative / Trade-offs
- Validator must be kept up to date as exercise structure evolves
- Some rules require nuanced regex matching to avoid false positives on legitimate content

## Alternatives Considered

| Alternative | Why Rejected |
|---|---|
| Only TypeScript types | Cannot enforce cross-field semantic rules |
| Manual review checklist | Doesn't scale; not automated |
| Runtime validation | Too late; learners see errors first |

## Enforcement

- `npm run check` runs `tsx scripts/validate-lessons.ts`; CI fails on any violation
- `scripts/validate-lessons.test.ts` tests each rule for correct detection and non-false-positive behaviour
