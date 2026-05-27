# ADR-012: Practice Room scenarios and chunk-based SRS

**Status:** Accepted
**Date:** 2026-05-27

## Context

The core A1→B1 curriculum is organised as a linear ladder of `standard` lessons that each target a specific skill (perfect tense, separable verbs, modals). This works well for explicit grammar acquisition but does not give learners practice handling whole **real-world communicative situations** — booking a doctor's appointment, settling in at a work borrel, answering "how long have you lived here?" at a family dinner. In SLA terms, the standard ladder is heavy on language-focused and meaning-input strands but light on the meaning-output and fluency strands needed for actual conversational competence.

Two further constraints shaped the design:

1. **Pedagogy-led attempt-first sequencing.** For scenario practice we wanted the learner to attempt the situation cold, then receive feedback, then drill the form they tripped on, then re-attempt — Swain's pushed-output sequence. This is structurally incompatible with the `standard` step order, which begins with comprehensible `input` and a `comprehension_task` *before* any production. Forcing scenarios into the standard order would require either revealing the model answer before the attempt (defeating the purpose) or special-casing the standard validator extensively.

2. **SRS must not be lesson-bound.** A learner who passes the huisarts lesson once should still see "Ik heb last van hoofdpijn" resurface for spaced review weeks later, even if they never re-enter that lesson. Tying SRS to lesson sessions (the model used for `standard` lessons via `ReviewSchedule` keyed on `LanguageItem.id`) wouldn't let scenario phrases drift across lessons or appear in cross-scenario review sets.

## Decision

We introduce a parallel content track for scenario practice:

**1. `scenario_attempt` lesson genre** — a third value on `Lesson.lessonGenre` alongside `standard` and `classroom_language`.

- Fixed 9-step arc defined once in `lib/types.ts:SCENARIO_ATTEMPT_STEP_ORDER`:
  `instruct → production → feedback → focus_on_form → controlled_practice → transfer → production (speaking) → conversation → reflection`
- The first `production` step is the cold attempt; `feedback` consumes the learner's first answer; the second `production` is the speaking re-attempt after drilling.
- `input` and `comprehension_task` are **forbidden** in this genre — they would reveal the model answer before the cold attempt.
- All standard-genre validator rules (canonical step order, four-strands balance, productive-ratio) are skipped; a dedicated `scenario_attempt_*` rule set applies instead (required steps, forbidden steps, production-before-feedback, step-order adherence).

**2. `Scenario` + `ScenarioChunk` content types** — independent of `Lesson`.

- A `Scenario` defines the communicative situation: id, label, description, `cefrTarget`, `communicativeFunctions[]`, `requiredSkills[]`.
- A `ScenarioChunk` is a reusable phrase / single word / opener with `vocabTier: 0|1|2|3`, `targetModes: { recognition, production }` (CEFR bands), and `dependsOn: string[]` listing prerequisite skill IDs or other chunk IDs.
- Authored in `content/nl/scenarios.ts`. A `scenario_attempt` lesson links into a scenario via `Lesson.scenarioId` and references specific chunks via `Exercise.targetItemIds`.

**3. Chunk-based SRS, parallel to vocabulary SRS.**

- `LearnerChunkProgress` tracks per-user `{ recognition, production, lastReviewedAt, dueAt }` per chunk, mirroring `ReviewSchedule` but keyed on `scenarioChunkId`.
- `scheduleChunkReview(progress, mode, fsrsGrade, now)` in `lib/logic.ts` is the single chunk scheduler. It is called from `computeMasteryUpdates` whenever an exercise's `targetItemIds` resolve to chunk IDs.
- The `/review` page reads due chunks via `getAppStateForUser` and renders them in `ChunkReviewPlayer` (production = type-the-Dutch; recognition = self-rate).
- `chooseNextExercise` returns `kind: "srs_review"` ahead of any other recommendation when chunks are overdue, so SRS is always-on.

**4. Vocab tier gating.**

- `getUnlockedVocabTier(state, userId, scenarioId)` returns the highest unlocked tier: 0–1 always unlocked, 2 unlocks when avg Tier-1 production ≥ 0.6, 3 when avg Tier-2 production ≥ 0.6.
- The validator enforces that Tier 3 chunks are never required for production at A1/A2, and that no production exercise references a Tier 3 chunk (`chunk-tier-1`, `chunk-tier-2`).

**5. Practice Room as the entry surface.**

- `app/(app)/practice-room/page.tsx` lists every published `scenario_attempt` lesson. It is the only entry surface for scenarios; standard lessons remain on the main `/lessons` ladder.
- Gated by `DEFAULT_FEATURES.scenarioMode`.

**6. Validator coverage.**

- Deterministic: `checkScenarioViolations()` in `scripts/validate-lessons.ts` validates the Scenario/ScenarioChunk schema (IDs, formats, refs, tier coverage, dependsOn).
- AI: `scripts/sense-check-scenarios.ts` Haiku-grades Dutch naturalness, gloss accuracy, tier assignment, chunk-type alignment, dependency logic, and communicative-function coverage. Run via `npm run validate:ai:scenarios`.

## Consequences

### Positive
- Real-world communicative practice exists as a first-class content type, not a hack over `standard` lessons.
- Chunks outlive any single lesson — SRS surfaces them cross-session, cross-lesson, cross-scenario.
- Vocab tier gating ensures specialist words are not drilled productively before the learner has the scaffolding.
- The 9-step arc enforces Swain's pushed-output loop without per-lesson scaffolding work.
- Practice Room is a self-contained surface that can be turned off via feature flag without affecting the main ladder.

### Negative / Trade-offs
- Two parallel content systems (LanguageItem + ReviewSchedule for standard lessons; ScenarioChunk + LearnerChunkProgress for scenarios) — the model is larger.
- `Exercise.targetItemIds` is now polymorphic: it may reference a `LanguageItem.id` OR a `ScenarioChunk.id`. Consumers must filter by what's present in `state.scenarioChunks`.
- Scenario authoring is heavier than standard lessons (9 hand-designed steps + chunk pool + dependsOn graph) and benefits less from cross-skill reuse.
- The four-strands balance check does not apply to scenario_attempt lessons — content authors must self-enforce strand coverage.

## Alternatives Considered

| Alternative | Why Rejected |
|---|---|
| Extend `standard` genre with an "attempt-first" flag | Would need to special-case every standard validator rule (step order, productive ratio, input requirement) — cleaner as a separate genre. |
| Reuse `ReviewSchedule` keyed by `LanguageItem` for chunks | Chunks need separate `recognition` and `production` mastery scores; `ReviewSchedule` has one. Adding fields would have bloated the standard-vocab path. |
| Generate scenarios from skill data at runtime | Loses authorial control over Dutch naturalness and pedagogy quality; sense-check would have nothing to anchor against. |
| Single "scenarios as super-lessons" without separate chunks | Loses cross-lesson SRS — a chunk practised in huisarts wouldn't transfer to other scenarios that need the same phrase. |

## Enforcement

- **Types:** `Lesson.lessonGenre`, `LessonGenre` union, `SCENARIO_ATTEMPT_STEP_ORDER`, `Scenario`, `ScenarioChunk` are all in `lib/types.ts` — TypeScript catches schema drift.
- **Validator rules** (`scripts/validate-lessons.ts`):
  - `scenario_attempt_missing_required_step` / `scenario_attempt_forbidden_step` / `scenario_attempt_feedback_before_production` / `scenario_attempt_step_order_violation`
  - `scenario_*` rules from `checkScenarioViolations`: empty text/gloss, ID format, duplicate IDs, invalid scenarioId ref, unknown `dependsOn`, missing low-tier entry chunk, missing communicative functions/required skills/description
  - `chunk-tier-1` / `chunk-tier-2` — Tier 3 cannot be required for production at A1/A2 nor referenced from a production exercise
- **AI sense-check:** `scripts/sense-check-scenarios.ts` with SHA256 hash-cache in `.sense-check-scenarios-cache.json`.
- **Architectural:** `pickScenarioVariant` and `scheduleChunkReview` live in `lib/logic.ts` (pure). API routes in `app/api/review/chunk/route.ts` are thin wrappers per ADR-003.
