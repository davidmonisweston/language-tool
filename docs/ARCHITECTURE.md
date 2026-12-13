# Architecture

A Dutch language learning app built on Next.js 15 / TypeScript. Learners progress through structured lessons (A1→B1), complete exercises graded deterministically or via Claude, and build vocabulary through spaced repetition.

---

## Module map

Where to find things:

| Module | Responsibility |
|---|---|
| `lib/types.ts` | All shared TypeScript interfaces, domain types, constants (`GRADE_COLORS`, `SELF_RATING_STEP_TYPES`), and pure utilities (`matchesTerm`, `getStepRatingConfig`). Single source of truth for shared data shapes. |
| `lib/data.ts` | All lesson content: lessons, exercises, vocabulary, grammar patterns, course structure. No logic. |
| `lib/logic.ts` | Domain logic: scoring, SRS scheduling, lesson sequencing, session management. No I/O. |
| `lib/anthropic.ts` | Claude API integration for rubric-based grading and feedback generation. |
| `lib/azure/` | Azure Pronunciation Assessment integration. |
| `lib/supabase.ts` | Supabase client factory. **Only file** that imports `@supabase/supabase-js`. Exports `supabase` (anon client) and `serviceClient()` (service-role, server-only). |
| `lib/auth/` | Server-only auth helpers. `profile.ts` — read/write `profiles` table. `deletion.ts` — data deletion requests. Never import in client components or `lib/logic.ts`. |
| `lib/languages.ts` | Server-only language/locale config accessor. **Single source of truth** for TTS voice IDs, Azure pronunciation locale, and default locale strings — the learner's **target** language. Reads from `languages` + `language_locales` tables; cached at module load. Never hardcode `nl-NL` elsewhere. |
| `messages/en-GB/*` + `lib/i18n/request.ts` | **UI-chrome** strings via next-intl (ADR-014), distinct from the target language above. Per-namespace catalogs merged in `index.ts`; locale resolved from the `locale` cookie (default `en-GB`). User-facing copy in `.tsx` must go through `getTranslations`/`useTranslations` — the `i18next/no-literal-string` lint enforces it. |
| `lib/store.ts` | Application state read/write adapter. Imports from `lib/supabase.ts`. All learner-state DB access goes through here. |
| `app/api/` | Thin API route handlers. Validate input, call `lib/logic.ts`, return responses. No business logic. |
| `app/` (pages) | Next.js pages and layouts. No business logic or direct data access. |
| `components/` | UI components. Receive data as props. No API calls or business logic. |
| `components/term-chips.tsx` | Single chip renderer for all exercise types. Accepts `terms`, `inputText`, `confirmedTerms`. |
| `scripts/validate-lessons.ts` | Build-time content validator. Enforces pedagogical rules on `lib/data.ts`. |
| `scripts/check-architecture.ts` | Structural anti-pattern checks (grep-based). Detects duplicated constants, banned patterns. |
| `docs/adr/` | Architecture Decision Records. One file per decision. See `docs/adr/000-adr-template.md`. |

---

## Canonical locations — if you need X, look here

| What you need | Where it lives | Notes |
|---|---|---|
| Grade button colours | `lib/types.ts` → `GRADE_COLORS` | Import, never redefine |
| Term matching with wildcards | `lib/types.ts` → `matchesTerm`, `termToRegex` | `...` = `.+` regex |
| Step rating mode (question, buttons) | `lib/types.ts` → `STEP_RATING_CONFIGS`, `getStepRatingConfig()` | |
| Which step types drive SRS via self-rating | `lib/types.ts` → `SELF_RATING_STEP_TYPES` | |
| Chip display for learner terms | `components/term-chips.tsx` → `<TermChips>` | Only place chips are rendered |
| Learner chip data per exercise | `Exercise.requiredTerms` | Set on exercise object, not on `conversationConfig` |
| Grader-confirmed terms | `FeedbackEvent.confirmedTerms` | Populated by `lib/anthropic.ts` rubric grader |
| FSRS scheduling logic | `lib/logic.ts` → `computeNextSchedule`, `updateReviewSchedule` | |
| Lesson content rules | `scripts/validate-lessons.ts` + `memory/lesson-content-quality-rules.md` | |
| Lesson genre (standard / classroom_language / scenario_attempt) | `lib/types.ts` → `LessonGenre`, `Lesson.lessonGenre` | Defaults to `"standard"` when absent |
| Instruct card structure | `lib/types.ts` → `InstructCard` | Used by `instruct` step type in classroom_language and scenario_attempt genres |
| Scenario + scenario chunk types | `lib/types.ts` → `Scenario`, `ScenarioChunk`, `LearnerScenarioProgress`, `LearnerChunkProgress` | Chunks drive SRS independently of lessons |
| Authored scenarios + chunks | `content/nl/scenarios.ts` | One `Scenario` per real-world situation; shared chunk pool |
| Fixed step order for scenario_attempt lessons | `lib/types.ts` → `SCENARIO_ATTEMPT_STEP_ORDER` | `instruct → production → feedback → focus_on_form → controlled_practice → transfer → production → conversation → reflection` |
| Scenario variant family selection | `lib/logic.ts` → `pickScenarioVariant()` | Returns the variantOrder a learner should attempt next |
| Variant ladder bookkeeping | `Lesson.scenarioVariantOrder`, `ScenarioChunk.introducedInVariant` | Both optional; absence = legacy single-variant scenario |
| Chunk SRS scheduling | `lib/logic.ts` → `scheduleChunkReview()` | Called from `computeMasteryUpdates` when an exercise targets a chunk |
| Practice room page | `app/(app)/practice-room/page.tsx` | Groups scenario_attempt lessons into families; one tile per family |
| Why a decision was made | `docs/adr/` | |

---

## Boundaries that must not be crossed

These are the invariants the architecture depends on. Violations create untestable code and leaking concerns.

**1. API routes are thin.**
Routes handle HTTP: parse the request, call a `lib/logic.ts` function, return the result. Business logic does not live in route handlers.

**2. `lib/logic.ts` holds the domain logic, behind adapters.**
No direct Supabase calls (enforced by dependency-cruiser). Storage and AI services are reached only through `lib/store` and `lib/providers`, so the attempt handlers can be tested with those mocked. Scoring, scheduling and sequencing are pure functions: state comes in as parameters and new state is returned.

**3. `lib/data.ts` is data, not logic.**
Lesson content definitions only. No scoring, sequencing, or grading logic. The `LessonSeed → Lesson` expansion at the bottom of the file is the only permitted transformation.

**4. `lib/types.ts` owns all shared types and constants.**
If two modules need to agree on a type or constant (e.g. `CANONICAL_LESSON_STEP_ORDER`), it lives in `lib/types.ts` and is imported by both. Never duplicate.

**5. Components receive data as props.**
Components do not fetch data or call `lib/logic.ts` directly. Data flows down from pages via server components or API calls.

**6. The validator enforces content rules; logic enforces runtime rules.**
`scripts/validate-lessons.ts` catches content mistakes at commit time. `lib/logic.ts` enforces runtime constraints. Do not duplicate a rule across both.

---

## Data flow

```
User action
  → Next.js page / component
  → POST to app/api/...
  → lib/logic.ts (domain logic)
    → lib/anthropic.ts  (if rubric grading needed)
    → lib/store.ts      (read/write Supabase)
  → JSON response
  → Component re-renders
```

Lesson content is loaded once from `lib/data.ts` into the in-memory `AppState` object. It does not come from the database.

---

## Third-party dependencies

| Vendor | Used for | Adapter |
|---|---|---|
| Supabase | Auth + persistent state (attempts, schedules, sessions) | `lib/store.ts` |
| Anthropic (Claude Haiku, Sonnet) | Rubric grading (Haiku); reading-comprehension grading, reflection replies and feedback questions (Sonnet) | `lib/providers/adapters/anthropic.ts` |
| Azure Cognitive Services | Pronunciation assessment | `lib/azure/pronunciation.ts` |

All vendor calls are wrapped behind a single module. Business logic does not import from `@supabase/supabase-js`, `anthropic`, or Azure SDKs directly — it calls the adapter. The Supabase client is created only in `lib/supabase.ts`; `lib/store.ts` and `lib/auth/*` import from there.

---

## Enforcement tools

Three layers of automated enforcement run in `npm run check`:

| Tool | What it catches |
|---|---|
| `tsc --noEmit` | Type errors, missing imports, removed fields used by other files |
| `depcruise` (`npm run arch-check`) | Module-boundary violations (e.g. components importing from `lib/store.ts`) |
| `scripts/check-architecture.ts` (`npm run struct-check`) | Grep-based anti-patterns: redefined constants, banned field names, inline chip rendering outside `<TermChips>` |
| `i18next/no-literal-string` (`eslint .`) | Hardcoded user-facing strings in `app`/`components` `.tsx` (JSX text + `placeholder`/`aria-label`/`alt`/`title`) — must go through next-intl (ADR-014) |
| `scripts/validate-lessons.ts` (`npm run validate`) | Lesson content rule violations (pedagogical invariants) |
| `vitest run` (`npm run test`) | Unit test failures |

When adding a new structural invariant, add a check to `scripts/check-architecture.ts` and an ADR to `docs/adr/`.

### Lesson genres

| Genre | Description | Validator behaviour |
|---|---|---|
| `standard` | All existing A1–B1 lessons. Fixed canonical step order enforced. | Full rule set applied |
| `classroom_language` | Lessons that explicitly teach Dutch instructional vocabulary. Must have at least one `instruct` step. | Canonical step order and productive-ratio rules skipped |
| `scenario_attempt` | Practice-room lessons that drop the learner into a real-world communicative situation (huisarts call, work borrel, family dinner). Fixed 9-step arc; learner attempts the situation before receiving any model text. | `SCENARIO_ATTEMPT_STEP_ORDER` enforced; `input` and `comprehension_task` forbidden (would reveal model text pre-attempt); standard-genre rules skipped |

`instruct` step type is valid in both `classroom_language` and `scenario_attempt` lessons. It renders as a card carousel (no attempt submission).

### Practice Room: scenarios, chunks, and variant ladders

Scenarios are real-world communicative situations (e.g. `nl.scenario.huisarts` — calling the GP). Each scenario has:

- A `Scenario` definition (communicative functions, required skills, CEFR target).
- A shared pool of `ScenarioChunk` items — reusable phrases/words tagged with `vocabTier` 0–3. Chunks are the SRS unit for scenarios; they outlive any single lesson and resurface in `/review` based on learner-specific `dueAt`.
- One or more `scenario_attempt` lessons. When a scenario has multiple authored difficulty levels, each lesson sets `scenarioVariantOrder: 1..N` and forms a **scenario family**. Chunks can be tagged with `introducedInVariant` so harder vocabulary only enters the pool at the matching variant.

`pickScenarioVariant(state, userId, scenarioId)` is the single decision point for "which variant should this learner attempt next?" — it advances a learner up the ladder only when they have **both** completed the current variant **and** mastered (production ≥ 0.6) the chunks introduced up to it. Both the Practice Room tile router and the `scenario_continue` branch of `chooseNextExercise` call it; nothing else picks variants. See ADR-012 for the scenario/chunk model and ADR-013 for the variant ladder.

---

## Lesson content rules

Content rules are enforced by `scripts/validate-lessons.ts` at commit time (via `npm run check`). The human-readable version lives in `memory/lesson-content-quality-rules.md`. When adding a new rule, add it to the validator first — the memory doc is a summary, not the source of truth.

Key invariants baked into the content schema:

- Canonical step order is defined once in `lib/types.ts` (`CANONICAL_LESSON_STEP_ORDER`). Import it; never restate it.
- Every lesson that has a conversation exercise must be listed in `LESSONS_WITH_CONVERSATION` in `lib/data.ts`.
- `REQUIRED_TERM_GROUPS` in `lib/logic.ts` defines multi-word scoring targets. These are semantic content decisions — if the list grows unwieldy, move it to `lib/data.ts`.

---

## What belongs in this file vs. elsewhere

| Concern | Where it lives |
|---|---|
| Why a specific architectural decision was made | ADR in `docs/adr/` |
| How to run the app locally | `README.md` |
| What `npm run check` runs | `CLAUDE.md` |
| Lesson content quality rules | `memory/lesson-content-quality-rules.md` + `scripts/validate-lessons.ts` |
| Type definitions | `lib/types.ts` |

This file documents structure and invariants. It does not document implementation.
