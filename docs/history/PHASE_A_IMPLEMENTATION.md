# Phase A Implementation Plan — Sonnet handoff

> Hand-off doc for executing Phase A from `BUILD_PLAN.md` step by step.
> Read `BUILD_PLAN.md` §0–§1 (context + cross-cutting principles) and `ARCHITECTURE.md` before starting any work unit.
> Each work unit below is a **single PR** unless flagged otherwise. Do not bundle.

---

## 0. Starting state — what already exists vs. what is missing

| Area | Today | Phase A target |
|---|---|---|
| Storage | `lib/store.ts` → JSON file at `data/app-state.json`. `supabase/schema.sql` exists but is not the source of truth. | Supabase is the only persistence layer; JSON store deleted. |
| Auth | None — single implicit user. | Supabase Auth (email + magic link). `profiles` row per user. |
| User model | `users` table in `schema.sql` mixes auth + profile fields. | Split: `auth.users` (Supabase) + `profiles` (app). |
| Multi-tenancy | None. | `organisations`, `cohorts`, `cohort_enrolments`, `user_attributions`, `referral_codes`. Seeded with one internal cohort. |
| Content IDs | Mostly present (`lesson.id`, `exercise.id`, `item.id`) but no `contentVersion`, no `languageId`. | Every content object carries `contentVersion: number` and `languageId: 'nl'`. Validator enforces. |
| Attempts | `attempts` + `feedback_events` (single shape). | Split into `lesson_attempts`, `step_attempts`, `writing_submissions`, `ai_feedback`, `speaking_attempts`, `pronunciation_assessments`, `conversation_sessions`, `conversation_turns`. |
| FSRS | Already in `lib/logic.ts`. State currently in `ReviewSchedule` (JSON-file). | Same pure logic, persisted to `user_vocab_cards` + `vocab_review_logs`. |
| Provider abstraction | `lib/anthropic.ts`, `lib/azure/`, `lib/openai/conversation.ts` — each called directly. | `lib/providers/{grading,pronunciation,tts,conversation}.ts` capability layer; adapters under `lib/providers/adapters/`. |
| Prompts/rubrics | Inline in `lib/anthropic.ts`. | `prompts/<category>/<id>-v<n>.ts`, `rubrics/<category>/<id>-v<n>.ts`. Snapshot-tested. |
| Cost tracking | None. | `usage_events`, `billable_usage`, server-enforced caps. |
| Privacy | None. | `user_consents`, `data_deletion_requests`, `audit_logs`, audio purge job. |
| RLS | None. | Default-deny on every user-data table, `tests/rls/` suite. |
| i18n | English-only inline strings. | `messages/en-GB.ts` + `t()` helper. |
| Feature flags | Ad-hoc. | `lib/config/features.ts` + `lib/config/brand.ts`. |
| Observability | None beyond console. | `requestId`, Sentry, structured logs, SQL ops views. |
| Hosting | Local dev only. | 3 Supabase projects + 2 Vercel envs. |

The existing in-memory `AppState` model in `lib/data.ts` / `lib/store.ts` is the single biggest thing being dismantled. Plan around its replacement.

---

## 1. Branching and PR conventions

- Branch from `main`. One work unit per PR.
- PR title: `[A<n>.<sub>] <verb> <object>` — e.g. `[A2.1] Add Supabase Auth + profiles table`.
- Required CI: `npm run check` plus any new test suites introduced by the work unit. Add to `package.json` scripts in the same PR that introduces them.
- Every PR that adds a schema change ships a Supabase migration file under `supabase/migrations/<timestamp>_<slug>.sql`. `schema.sql` becomes the post-migration snapshot, regenerated from `supabase db dump --schema public`.
- Every PR that introduces a structural invariant (new boundary, new banned pattern) adds an ADR under `docs/adr/` and a check in `scripts/check-architecture.ts`.
- Do not delete `data/app-state.json` until A6 lands and the Supabase path is verified end-to-end. Until then, both paths coexist behind a `USE_SUPABASE_STORE` env flag (default `false` locally, `true` in staging/prod).

---

## 2. Cross-cutting rules (apply to every work unit)

These come from `BUILD_PLAN.md §1`. Restated as enforceable rules:

1. **No hardcoded `'nl'` outside seed files.** Read `languageId` from the row. Add a `struct-check` grep: `'nl-NL'|"Dutch"` outside `lib/data.ts`, seed SQL, and `messages/`.
2. **No `partner_id` on `profiles`.** Partner context is derived from `cohort_enrolments`.
3. **Every learner-event insert sets nullable `organisation_id` and `cohort_id`.** Helper: `getActiveCohortContext(userId): { organisationId?: string; cohortId?: string }` in `lib/logic.ts`.
4. **Content references store ID + version.** When writing any attempt row, persist `<thing>_id` AND `<thing>_version`. Never resolve "current version" at read time for historical rows.
5. **All Anthropic/Azure/OpenAI calls go through `lib/providers/*` only.** Add a `struct-check` rule: imports from `anthropic`, `@azure/*`, `openai` outside `lib/providers/adapters/` fail CI.
6. **`lib/logic.ts` stays pure.** No DB, no env, no fetch. The new DB-bound code lives in `lib/store.ts` (or its successor module(s)).
7. **API routes are thin.** Parse → authorise → call `lib/logic.ts` and/or providers → persist via store → return. No grading or sequencing logic in routes.
8. **RLS is part of the same PR as the table.** Never land a user-data table without policies and an RLS test.
9. **Every provider call writes a `billable_usage` row before returning.** Wrapping happens inside `lib/providers/*`, not at the call site.

---

# Build order

Work units are numbered to match `BUILD_PLAN.md §A<n>`, then `.<sub>` for PR-sized chunks. Dependencies are explicit.

---

## A1. Repo, environments, hosting

### A1.1 — Supabase project provisioning (manual + docs)
**Deps:** none.
**What:** create three Supabase projects (`dpl-local`, `dpl-staging`, `dpl-production`). Record project refs in `docs/INFRA.md` (new file). Add `.env.example` listing every var: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ANTHROPIC_API_KEY`, `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`, `OPENAI_API_KEY`, `SENTRY_DSN` (added later), `USE_SUPABASE_STORE`.
**Acceptance:** `cp .env.example .env.local`, fill values, `npm run dev` boots without warnings. Three projects exist in the Supabase dashboard.

### A1.2 — Vercel deployments
**Deps:** A1.1.
**What:** two Vercel projects pointing at this repo. `staging` deploys from `main`. `production` deploys from tag pattern `v*` (decide: tag-based, not protected-branch — simpler). Each Vercel env links to the matching Supabase project. Document in `docs/INFRA.md`.
**Acceptance:** push to `main` → staging deploys. Tag `v0.1.0` → production deploys. Preview deployments on every PR.

### A1.3 — Migrations harness
**Deps:** A1.1.
**What:** introduce `supabase/migrations/` directory. Add `supabase/config.toml`. Move current `supabase/schema.sql` contents into `supabase/migrations/0001_legacy_baseline.sql` (as-is). Add `npm run db:push` (calls `supabase db push`), `npm run db:reset` (calls `supabase db reset` against local). README updated.
**Acceptance:** `npm run db:reset` on a fresh `dpl-local` reproduces the current schema exactly.

### A1.4 — README + 30-minute setup
**Deps:** A1.1–A1.3.
**What:** rewrite `README.md` with prerequisites (Node 20, Supabase CLI), `.env.local` setup, `npm install`, `npm run db:reset`, `npm run dev`, `npm run check`. Add a `docs/` index file listing all docs.
**Acceptance:** a fresh teammate (or fresh VM) reaches a running app in ≤ 30 min using only the README.

---

## A2. Auth and profile/auth split

### A2.1 — Migration: `profiles` table + Auth trigger
**Deps:** A1.3.
**What:**
- Migration `0010_auth_profiles.sql`:
  - Drop the legacy `users` table from `0001_legacy_baseline.sql` is **not** done here — leave it alongside; we will retire it in A6.5.
  - Create `profiles` with shape per `BUILD_PLAN.md §A2`. PK = `auth.users.id`.
  - Trigger `on_auth_user_created` populates `profiles` row with email and defaults.
  - RLS: select/update own row only.
- `lib/auth/profile.ts`: `getProfile(userId)`, `updateProfile(userId, patch)`. Both server-only.

**Acceptance:** create a user via Supabase Studio → row appears in `profiles` automatically. RLS test (placeholder until A12) verifies user B cannot read user A's profile.

### A2.2 — Auth UI: sign-in, sign-up, sign-out, magic link
**Deps:** A2.1.
**What:**
- Add `@supabase/ssr` to dependencies. Use server components + cookies pattern.
- Routes: `app/(auth)/sign-in/page.tsx`, `app/(auth)/sign-up/page.tsx`, `app/(auth)/callback/route.ts`, `app/(auth)/sign-out/route.ts`.
- Middleware (`middleware.ts`) gates `/app/**` behind an authenticated session and redirects to `/sign-in` otherwise. The single-user implicit-anonymous mode is removed.
- Use `t()` placeholder strings — they will be wired to `messages/en-GB.ts` in A15. Mark with `// i18n:` comments.

**Acceptance:** sign-up flow with magic link works end-to-end on staging. Closing the browser and returning lands on the last visited app route.

### A2.3 — Session resume, account deletion request
**Deps:** A2.1, A2.2.
**What:**
- `data_deletion_requests` table (subset of A11 schema — just this one table is fine here):
  ```sql
  id uuid pk, user_id uuid fk, status text, requested_at, completed_at
  ```
- Route `POST /api/account/delete` writes a `data_deletion_requests` row with status `requested`.
- `docs/runbooks/data-deletion.md`: manual execution steps (revoke session, anonymise rows, hard-delete after 30-day window).
- Settings page (`app/(app)/settings/page.tsx`) with editable display name, timezone, ui_locale, and a "Delete my data" button.

**Acceptance:** "Delete my data" → row exists with `status='requested'`. Profile edits persist across sessions.

---

## A3. Languages, locales, learner language profile

### A3.1 — Schema
**Deps:** A1.3.
**What:** migration `0020_languages.sql` creating `languages`, `language_locales`, `learner_language_profiles` per `BUILD_PLAN.md §A3`. Seed file `supabase/seeds/languages.sql` (idempotent `insert ... on conflict do nothing`) loads `nl` and `nl-NL`. `learner_language_profiles` RLS: select/insert/update only for `auth.uid() = user_id`.

**Acceptance:** seeded rows visible. RLS denies cross-user read.

### A3.2 — Code reads from tables, not constants
**Deps:** A3.1.
**What:**
- New module `lib/languages.ts` (server-only) exposing typed accessors: `getLanguage(id)`, `getDefaultLocale(languageId)`, `getTtsVoice(languageId, gender)`, `getAzurePronunciationLocale(languageId)`. Cached at module load.
- Replace every `'nl-NL'`, `'Dutch'`, hardcoded voice IDs, and Azure locale literals in product code with these accessors.
- Existing files to touch (non-exhaustive): `lib/azure/pronunciation.ts`, `lib/azure/tts.ts`, `lib/openai/conversation.ts`, `lib/anthropic.ts`, anywhere TTS/grading is invoked.
- Add `struct-check` grep: `'nl-NL'|"Dutch"|"Dutch Practice Lab"` outside `lib/data.ts`, `supabase/seeds/`, `messages/`, ADRs, docs.

**Acceptance:** `npm run struct-check` passes. Manual TTS still plays Dutch.

### A3.3 — Learner language profile creation
**Deps:** A3.1, A2.1.
**What:**
- On first sign-in, server creates `learner_language_profiles` row with `language_id='nl'`, `current_band='intro'`. Replaces the current `users.current_band` field as the source of truth.
- Existing `current_band` logic in `lib/logic.ts` now reads `language_profile.current_band` (param passed in by API layer). Pure functions remain pure.

**Acceptance:** new user → row created automatically. Band progression continues to work.

---

## A4. Organisations, cohorts, enrolments

### A4.1 — Schema
**Deps:** A2.1, A3.1.
**What:** migration `0030_orgs_cohorts.sql` creating `organisations`, `organisation_configs`, `organisation_memberships`, `cohorts`, `cohort_enrolments`, `referral_codes`, `user_attributions` per `BUILD_PLAN.md §A4`. RLS:
- `organisations`, `organisation_configs`, `cohorts`: readable by members of the org; writable by `role in ('owner','admin')`.
- `cohort_enrolments`: a user reads own enrolments; teachers/admins of the cohort read all.
- `user_attributions`: user reads own; org admins read for their org.

Seed file `supabase/seeds/internal_cohort.sql`: organisation `Dutch Practice Lab Internal` (type `internal`), cohort `Private Beta` (type `private_beta`).

### A4.2 — Auto-enrolment on signup
**Deps:** A4.1, A2.1.
**What:** extend the Auth signup trigger (A2.1) to also insert a `cohort_enrolments` row into the internal Private Beta cohort with `role='learner'`, `status='active'`, `source='self_signup'`. Resolved with: did the user arrive via `?ref=<code>`? If so, swap to the referral's cohort instead.

**Acceptance:** new signup → enrolled in Private Beta (or referral-target cohort). Verifiable in SQL.

### A4.3 — Cohort context helper
**Deps:** A4.1.
**What:** `lib/auth/context.ts` exposes `getActiveCohortContext(userId): Promise<{ organisationId: string | null; cohortId: string | null }>`. Resolution rule: most recent active enrolment; null if none. This helper is called wherever a learner event is written (A6, A10, A13).

**Acceptance:** unit test covers (a) no enrolments → nulls, (b) one active enrolment → that pair, (c) multiple active → most recently enrolled.

---

## A5. Content identity and versioning

### A5.1 — Add `contentVersion` + `languageId` to content types
**Deps:** none (code-only).
**What:**
- Update interfaces in `lib/types.ts`: `Lesson`, `Exercise`, `LanguageItem`, `GrammarPattern`, `LessonIntro`, `CourseSection`, `InstructCard`, scenario types (forward-compatible) gain:
  ```ts
  contentVersion: number; // integer ≥ 1
  languageId: 'nl';        // typed to LanguageId, currently union of 'nl'
  ```
- Update `lib/data.ts`: every item gets `contentVersion: 1` and `languageId: 'nl'`. Mass edit.
- Adopt the ID format from `BUILD_PLAN.md §A5`: `nl-<band>-<topic>-<slug>-<nnn>`. New regex const in `lib/types.ts`. Existing IDs that don't fit format are listed in `docs/content-id-migration.md` and renamed in a follow-up PR (A5.2).

### A5.2 — ID rename pass
**Deps:** A5.1.
**What:** rename existing IDs to the new format. Provide a `idAliases: Record<string,string>` map in `lib/data.ts` so any persisted state still resolving the old ID gets mapped. The migration sub-system (A6) will translate old IDs at read time.

### A5.3 — Validator extensions
**Deps:** A5.1.
**What:** extend `scripts/validate-lessons.ts` with the rules from `BUILD_PLAN.md §A5`:
- missing `id`, `contentVersion`, `languageId`;
- duplicate IDs across the whole content set;
- ID format regex violation;
- lesson references to non-existent step/vocab/rubric IDs;
- vocab item without IPA, translation, or audio_url (configurable per item via a `validatorExceptions` tag);
- free-production step without `rubricId` (placeholder field — set up in A9);
- deterministic step without `expectedOutputs`;
- TTS item without locale/voice (resolved via `lib/languages.ts`);
- duplicate `(promptId, version)` pairs (works once A9 lands).
For each rule: add a failing-fixture test in `scripts/validate-lessons.test.ts`.

### A5.4 — `content_bundles` + `content_items` registry
**Deps:** A5.1, A1.3.
**What:**
- Migration `0040_content_bundles.sql` creating `content_bundles` and `content_items` per spec.
- New script `scripts/publish-content-bundle.ts`: reads `lib/data.ts`, computes checksums (SHA-256 of canonical JSON for each item), upserts one `content_bundles` row (`bundle_key = 'nl-core-${gitShortSha}'`, `version = autoincrement`) and N `content_items`. Idempotent on `(bundle_id, content_type, external_id, version)`.
- Wire into deploy: `npm run db:push && npm run content:publish`.
- `lib/logic.ts` resolves "current version of content X" via in-memory map from `lib/data.ts`; the DB registry exists for history, not for read path.

**Acceptance:** running publish twice with no changes inserts zero new rows. Editing one lesson and bumping its `contentVersion` produces exactly one new `content_items` row.

---

## A6. Attempts, writing, speaking, conversation

> This is the biggest single chunk. Split into 6 PRs.

### A6.1 — Schema
**Deps:** A2.1, A3.1, A4.1, A5.4.
**What:** migration `0050_learning_events.sql` creating `lesson_attempts`, `step_attempts`, `writing_submissions`, `ai_feedback`, `speaking_attempts`, `pronunciation_assessments`, `conversation_sessions`, `conversation_turns` per `BUILD_PLAN.md §A6`. RLS on all: select/insert only for `auth.uid() = user_id`. Add helpful indexes: `(user_id, created_at)`, `(lesson_id, lesson_version)`, `(cohort_id, created_at)`.

### A6.2 — `lib/store.ts` rewrite (Supabase-backed)
**Deps:** A6.1.
**What:**
- Replace JSON-file storage entirely.
- `lib/store.ts` exposes a typed API matching the operations `lib/logic.ts` already calls today: `getAppStateForUser(userId): AppState` (synthesises the in-memory state from DB rows), `saveLessonSession`, `recordAttempt`, etc.
- Behind `USE_SUPABASE_STORE` flag during transition; default true on staging, false locally until A6.5.

### A6.3 — Persist lesson + step attempts
**Deps:** A6.2.
**What:** when a user submits an exercise, the API route calls `lib/logic.ts` for grading, then `lib/store.ts.recordStepAttempt(...)`. One `lesson_attempts` row per session (created on first step), one `step_attempts` row per submission, one `writing_submissions` row when applicable. `prompt_hash` is `sha256(promptText)` for dedupe.

### A6.4 — Persist AI grading + pronunciation + conversation
**Deps:** A6.2, A8 (provider abstraction) — coordinate ordering; can land in parallel.
**What:** every `gradeWritingSubmission` call writes one `ai_feedback` row before returning. Every `assessPronunciation` call writes one `pronunciation_assessments` row. Every `generateConversationTurn` call writes a `conversation_turns` row, creating the parent `conversation_sessions` lazily. Token counts and cost estimates fed in by the provider layer (A8 normalises this).

### A6.5 — Retire JSON store + legacy `users`/`attempts` tables
**Deps:** A6.2–A6.4 stable on staging for ≥ 5 days with real usage.
**What:** delete `data/app-state.json` migration logic in `lib/store.ts`. Delete the `USE_SUPABASE_STORE` flag. Migration `0051_drop_legacy_tables.sql` drops the old `users`, `attempts`, `feedback_events`, `lesson_sessions`, `review_schedules`, `error_profiles` tables introduced by `0001_legacy_baseline.sql`. Anything still needed is re-modelled in the new tables.

**Acceptance for A6 overall:** complete one lesson → exactly one `lesson_attempts` row + N `step_attempts` rows + ≥ 1 `ai_feedback` row. SQL query "cost per lesson per learner" returns sensible numbers.

---

## A7. Vocabulary and FSRS

### A7.1 — Schema
**Deps:** A3.1, A2.1.
**What:** migration `0060_vocab_fsrs.sql` creating `vocab_items` (mirror of code), `user_vocab_cards`, `vocab_review_logs` per `BUILD_PLAN.md §A7`. RLS on the latter two: own rows only. `vocab_items` is public-read.

### A7.2 — Seed `vocab_items` from `lib/data.ts`
**Deps:** A7.1, A5.4.
**What:** extend `scripts/publish-content-bundle.ts` to upsert every `LanguageItem` into `vocab_items`. ID convention: `nl-vocab-<lemma-slug>`.

### A7.3 — Persist FSRS state + write log rows
**Deps:** A7.1, A6.2.
**What:**
- `lib/logic.ts` FSRS update function is unchanged (already pure).
- `lib/store.ts` gains `getCard(userId, vocabItemId)`, `upsertCard(...)`, `appendReviewLog(...)`. Each review = one upsert + one log.
- Migration code: at first read after deploy, for users with legacy `ReviewSchedule` data still in JSON (only relevant pre-A6.5), derive `stability` from `intervalDays` per existing FSRS migration guard. After A6.5, this code is deleted.
- Due-today logic in `lib/logic.ts` accepts `now: Date` and `timezone: string` (from `profiles.timezone`) — already mostly there. Add unit test for timezone edge cases.

**Acceptance:** review → card row updated → log row appended. The 213-test FSRS unit suite still passes. Due-today honours user timezone.

---

## A8. Provider abstraction

### A8.1 — Capability layer scaffolding
**Deps:** none (refactor).
**What:**
- Create `lib/providers/grading.ts`, `pronunciation.ts`, `tts.ts`, `conversation.ts` with normalised input/output types.
- Capability output shape (illustrative):
  ```ts
  type GradingResult = {
    provider: 'anthropic';
    model: string;
    promptVersion: string;
    rubricId: string;
    rubricVersion: number;
    score: number;
    cefrEstimate?: string;
    feedbackJson: Record<string, unknown>;
    feedbackText?: string;
    inputTokens: number;
    outputTokens: number;
    costEstimateGbp: number;
  };
  ```
- Move existing implementations into `lib/providers/adapters/anthropic.ts`, `lib/providers/adapters/azure-speech.ts`, `lib/providers/adapters/openai.ts` (conversation lives here for now; revisit when Anthropic-only).
- Each capability function:
  1. selects an adapter (`process.env`-driven, default per capability);
  2. calls adapter;
  3. **writes `billable_usage` row** (A10) before returning.
- Migrate every existing call site (`lib/anthropic.ts` consumers, `lib/azure/*` consumers, `lib/openai/conversation.ts` consumers) to the capability function.
- Mark `lib/anthropic.ts`, `lib/azure/*`, `lib/openai/*` adapter-only — exported only inside `lib/providers/adapters/`.

### A8.2 — Mock adapter
**Deps:** A8.1.
**What:** `lib/providers/adapters/mock.ts` provides deterministic responses keyed by input hash. Enabled via `PROVIDER_MOCK=true` env. Used by integration tests (no real API calls in CI) and for offline demos.

### A8.3 — Lockdown rule
**Deps:** A8.1.
**What:** add `struct-check` rule: imports from `@anthropic-ai/*`, `microsoft-cognitiveservices-speech-sdk`, `openai` outside `lib/providers/adapters/` fail.

**Acceptance:** grep returns clean; swapping `PROVIDER_MOCK=true` runs the whole app with stubbed AI; one `billable_usage` row per real call.

---

## A9. Prompt and rubric versioning

### A9.1 — Directory + format
**Deps:** A8.1.
**What:**
- `prompts/grading/nl-writing-a1-v1.ts`, etc., each exporting:
  ```ts
  export const prompt = {
    id: 'nl-writing-a1',
    version: 1,
    modelFamily: 'claude',
    targetLanguage: 'nl' as const,
    cefrBand: 'a1',
    template: '...',
  } as const;
  ```
- `rubrics/writing/nl-a1-basic-v1.ts` analogous.
- Index file `prompts/index.ts` exports a typed registry. Capability calls resolve `(id, version)`; no string interpolation outside the file.

### A9.2 — Move existing inline prompts
**Deps:** A9.1.
**What:** extract all prompt strings currently in `lib/anthropic.ts`, `lib/openai/conversation.ts` into the registry. Each becomes a v1. Existing exercise definitions in `lib/data.ts` that reference rubrics inline are updated to use `rubricId` + `rubricVersion`.

### A9.3 — Snapshot tests
**Deps:** A9.1.
**What:** `prompts/__snapshots__/`. A test (`prompts/prompts.test.ts`) hashes each prompt's `template` and asserts against a checked-in snapshot. Editing a template without bumping the version fails the test.

**Acceptance:** changing a template body without `version: 2` → CI red. Bumping version + adding new snapshot → green. `ai_feedback.prompt_version` field is populated for every grading call.

---

## A10. Cost tracking and caps

### A10.1 — Schema
**Deps:** A2.1, A4.1.
**What:** migration `0070_usage_billable.sql` creating `usage_events` and `billable_usage` per spec. Indexes on `(user_id, occurred_at)`, `(cohort_id, occurred_at)`, `(service, occurred_at)`. RLS: users read own; org admins read for own org.

### A10.2 — Capability layer writes `billable_usage`
**Deps:** A10.1, A8.1.
**What:** the wrapper introduced in A8.1 now actually writes. Compute `cost_estimate_gbp` per-provider with a small pricing table in `lib/providers/pricing.ts` (Anthropic per-1k tokens by model; Azure per-second audio; OpenAI per-1k tokens). Documented in `docs/PRICING.md` with last-updated date.

### A10.3 — Caps enforcement
**Deps:** A10.2.
**What:**
- `lib/limits.ts` (pure) with: `checkUserCap(usage, kind): { allowed: boolean; resetsAt?: Date }` for daily grading, daily pronunciation, conversation turns per session/day, monthly cost ceiling. Defaults per spec.
- Each capability function calls `checkUserCap` before the provider call; on `allowed: false`, throws a typed `CapExceededError` carrying `errorCode: 'cap_grading_daily' | ...` and a `learnerMessage`.
- API route catches `CapExceededError` and returns the standard error envelope (A16) with HTTP 429.
- Per-user/per-cohort caps configurable via `organisation_configs.settings.caps` (jsonb).

### A10.4 — Length / duration caps
**Deps:** A10.3.
**What:** server-side rejection (HTTP 400) of writing >N chars, audio >N seconds, conversation session >N turns. Constants in `lib/limits.ts`. Surfaced in API contract.

**Acceptance:** spam the grading endpoint → 26th call → HTTP 429 with `errorCode: 'cap_grading_daily'`. `select cost_estimate_gbp from billable_usage where user_id=...` totals match an independently computed estimate from `ai_feedback`.

---

## A11. Privacy, consent, retention

### A11.1 — Schema
**Deps:** A2.1.
**What:** migration `0080_privacy.sql` creating `user_consents`, `data_deletion_requests` (extends A2.3), `audit_logs`. RLS: user reads own consents and deletion requests; `audit_logs` is service-role-only.

### A11.2 — Consent capture in signup
**Deps:** A11.1, A2.2.
**What:**
- Onboarding flow shows checkpoints: terms, privacy, ai_processing, speech_processing (separate), marketing (opt-in), research (opt-in). Each writes a `user_consents` row with `version` matching the versioned text in `docs/legal/`.
- Legal docs created as templates: `docs/legal/privacy-policy.md`, `terms-of-use.md`, `beta-disclaimer.md`, `ai-feedback-disclaimer.md`, `dpa-template.md`, `pilot-agreement-template.md`.

### A11.3 — Audio retention job
**Deps:** A6.1, A11.1.
**What:**
- `speaking_attempts.audio_storage_path` points at Supabase Storage bucket `audio-attempts/<user>/<attemptId>.wav`.
- Cron job (Supabase Edge Function or Vercel cron) `purge-audio-30d` deletes objects whose parent attempt is >30 days old AND the user has no `consent_type='research'` consent. Always retains the `pronunciation_assessments` row.
- Log every purge batch to `audit_logs`.

### A11.4 — Data deletion runbook
**Deps:** A11.1, A2.3.
**What:** flesh out `docs/runbooks/data-deletion.md`: SQL queries for anonymisation, listed user-data tables in delete order, audio bucket purge command, status transitions, communication template. Add a smoke test that the script runs against a test user without errors.

**Acceptance:** sign-up flow shows versioned consents and stores them. A user with no research consent and a 31-day-old audio file → object gone, assessment row retained.

---

## A12. Row-level security

> Each prior migration ships its own RLS policies. A12 is the dedicated audit + test PR.

### A12.1 — RLS audit
**Deps:** A6.1, A7.1, A10.1, A11.1.
**What:** `scripts/audit-rls.ts` queries `pg_policies` and asserts every table in a `USER_DATA_TABLES` list has `enable row level security` + at least one policy each for `select`, `insert`, `update`. Failing → CI red.

### A12.2 — `tests/rls/` suite
**Deps:** A12.1.
**What:**
- Two Supabase service-role test users (A, B) created by a setup fixture.
- For each user-data table: A inserts a row → B authenticated client tries to `select`/`update`/`delete` → expects 0 rows / permission denied. Tables to cover at minimum: `profiles`, `learner_language_profiles`, `lesson_attempts`, `step_attempts`, `writing_submissions`, `ai_feedback`, `speaking_attempts`, `pronunciation_assessments`, `conversation_sessions`, `conversation_turns`, `user_vocab_cards`, `vocab_review_logs`, `usage_events`, `billable_usage`, `user_consents`, `data_deletion_requests`, `user_attributions`, `cohort_enrolments`.
- Suite runs against `dpl-local` in CI via a dedicated job.

### A12.3 — Service-role hygiene
**Deps:** A12.1.
**What:** `lib/supabase.ts` exports two clients: `serverClient(cookies)` (anon, RLS-respecting) and `serviceClient()` (service role, server-only). Add `struct-check` rule that `serviceClient` is imported only inside `lib/store.ts`, `lib/auth/*`, and `scripts/`.

**Acceptance:** RLS test suite runs and passes in CI. Service-role import grep is clean.

---

## A13. Analytics event taxonomy

### A13.1 — `lib/analytics/events.ts`
**Deps:** A4.3, A10.1.
**What:**
- Typed enum of event names per spec.
- Function `emit(event: EventName, context: EventContext, metadata?: object)` writes one `usage_events` row.
- `EventContext` resolved per call via `getActiveCohortContext` + current request context.
- Per-route helper: `app/_lib/withRequestContext.ts` populates `requestId`, `userId`, etc., once per request.

### A13.2 — Wire events
**Deps:** A13.1.
**What:** emit events at every spec'd point: signup, onboarding complete, lesson_started/completed, step_started/completed, writing_submitted, ai_feedback_received, pronunciation_submitted/feedback_received, vocab_review_completed, conversation_started/turn_completed, cap_hit. Add a unit test that grading flow emits both `writing_submitted` and `ai_feedback_received` in order.

### A13.3 — Funnel SQL view
**Deps:** A13.2.
**What:** `supabase/migrations/0090_views_funnel.sql` defines `v_funnel_signup_to_first_lesson`, `v_day1_retention`, `v_day7_retention`. Documented in `docs/OPS_VIEWS.md`.

**Acceptance:** running through onboarding + a lesson populates exactly the spec'd events. Funnel view returns expected counts.

---

## A14. Feature flags and brand config

### A14.1 — `lib/config/features.ts`
**Deps:** A4.1.
**What:** typed `Features` interface per spec. Resolver `resolveFeatures(ctx): Features` evaluates in order: env defaults → cohort overrides (`cohorts.settings.feature_flags`) → organisation overrides (`organisation_configs.feature_flags`). Cached per request.

### A14.2 — `lib/config/brand.ts`
**Deps:** A4.1, A14.1.
**What:** `BrandConfig` type per spec. Default brand (`Dutch Practice Lab`) defined in code. Cohort/org overrides merged. JSX uses `useBrand()` / `getBrand()` (server). Replace every literal `"Dutch Practice Lab"` in JSX.

### A14.3 — Toggle a feature in staging
**Deps:** A14.1.
**What:** set `pronunciation: false` in `dpl-staging`'s internal cohort → verify pronunciation UI hidden, no broken links.

**Acceptance:** `struct-check` grep `"Dutch Practice Lab"` outside config/seeds/docs is clean. Flipping a flag changes UI without redeploy.

---

## A15. i18n / locale layer

### A15.1 — `messages/en-GB.ts`
**Deps:** A2.2.
**What:**
- All UI strings in one TS file as a nested object. Type the keys.
- `lib/i18n/t.ts` exports `t(key, params?)`. Server + client compatible.
- Formatting helpers in `lib/i18n/format.ts`: `formatDate`, `formatDuration`, `formatCurrency`, `formatPercentage`, all locale-aware (read `profiles.ui_locale`).

### A15.2 — Migrate JSX
**Deps:** A15.1.
**What:** replace every inline string in JSX with `t('...')`. Replace every `£${x}` with `formatCurrency`. Replace every `new Date().toLocaleString()` ad-hoc with `formatDate`. Add `struct-check` greps for `'£'` and bare quoted strings as JSX children (heuristic; tune as needed).

**Acceptance:** dropping in `messages/nl-NL.ts` and toggling `ui_locale` translates the whole UI with no code changes.

---

## A16. Error handling and graceful degradation

### A16.1 — Standard error envelope
**Deps:** A2.2.
**What:** `lib/errors.ts` defines `AppError` base + typed subclasses (`CapExceededError`, `ProviderUnavailableError`, `ValidationError`, `AuthError`). `app/_lib/api.ts` exports `withErrorHandling(handler)` that catches and serialises to `{ ok: false, errorCode, learnerMessage, retryAfter? }`. Adopt across all `app/api/**` routes.

### A16.2 — Learner-safe messages
**Deps:** A16.1, A15.1.
**What:** map every `errorCode` to a learner-facing message via `messages/en-GB.ts`. Replace stack-trace-revealing toasts.

### A16.3 — Graceful degradation paths
**Deps:** A16.1.
**What:**
- If TTS or pronunciation provider down → UI shows `errorMessage('pronunciation_unavailable')` and the lesson allows skip-to-writing.
- If mic permission denied → step skip path enabled; lesson does not block.
- Network drop mid-lesson → in-progress step held in client state with a "retry" CTA; no stack trace.

**Acceptance:** disable network mid-lesson → user sees a sensible message, can continue when network returns. Cap-exceeded response renders as a learner-safe banner.

---

## A17. Observability

### A17.1 — Structured logging + requestId
**Deps:** none (refactor).
**What:**
- `lib/log.ts` with `logger.info({...}, msg)` style. Always include `requestId` (from headers or generated), `userId`, `lessonAttemptId` (when in scope).
- Middleware sets a `x-request-id` header on every request.
- Provider wrappers log: request shape (PII-stripped), latency, tokens, outcome.

### A17.2 — Sentry
**Deps:** A1.1.
**What:** add `@sentry/nextjs`. Init in `instrumentation.ts`. Env-keyed DSN. Set `requestId` and `userId` on every captured event. Verify a thrown error in staging reaches Sentry.

### A17.3 — Ops SQL views
**Deps:** A13.2, A10.1.
**What:** `supabase/migrations/0091_views_ops.sql` defines: DAU, WAU, signup→first-lesson conversion, day-1/day-7 retention, AI grading p50/p95 latency, pronunciation latency + error rate, cost per active learner, cap-hit rate. Documented in `docs/OPS_VIEWS.md`.

**Acceptance:** "find what happened to learner X at 19:42 last Tuesday" → trace `requestId` from Sentry through provider logs to DB rows in ≤ 5 min.

---

## A18. Release discipline and docs

### A18.1 — CI gates
**Deps:** A12.2, A9.3, A5.3.
**What:** GitHub Actions workflow `ci.yml` runs (in parallel where possible): typecheck, lint, content validator, prompt/rubric snapshots, RLS tests, struct-check, arch-check (depcruise), unit tests, secret scan (`gitleaks`), dependency scan (`npm audit --omit=dev`). Required to merge.

### A18.2 — RELEASE_CHECKLIST.md
**Deps:** all of A2, A6, A7, A8, A10.
**What:** runbook covering: auth works, onboarding writes consents, lesson path works, AI grading + cost logged, pronunciation works, SRS review writes log row, analytics events fire, caps enforced, partner attribution path works, support link works. Used as a smoke test against staging before every tag.

### A18.3 — Docs sweep
**Deps:** rolling.
**What:** ensure `docs/` contains: `ARCHITECTURE.md` (existing — update), `PEDAGOGY.md` (existing), `CONTENT_GUIDE.md`, `PROMPTS.md`, `PARTNER_PILOT_RUNBOOK.md`, `DATA_RETENTION.md`, `SECURITY_NOTES.md`, `RELEASE_CHECKLIST.md`, `INFRA.md`, `OPS_VIEWS.md`, `PRICING.md`.

**Acceptance:** a new contributor deploys a one-line change end-to-end using only `docs/`.

---

## A19. Partner attribution + first co-branded surface

### A19.1 — Referral landing routes
**Deps:** A4.1.
**What:** `app/c/[cohortSlug]/page.tsx` and `app/o/[orgSlug]/page.tsx` render a co-branded landing using `organisation_configs`. Sign-up CTA carries the cohort/org in a signed URL param consumed at signup.

### A19.2 — Referral code redemption
**Deps:** A4.2.
**What:** `/?ref=<code>` middleware writes `user_attributions` row pre-signup (anonymous), then on signup links to user. If `referral_codes.cohort_id` is set, A4.2's auto-enrolment swaps to that cohort. Edge cases tested: expired, max-redeemed, unknown code → fall back to default.

### A19.3 — Cohort report view + admin scripts
**Deps:** A4.1, A6.1, A10.1, A13.2.
**What:**
- SQL view `v_cohort_report(cohort_id)` returning: invited, signed-up, activated, completion rate, day-1/day-7 return, writing/speaking attempts, average cost per learner.
- `scripts/create_partner.ts`, `scripts/create_cohort.ts`, `scripts/invite_users.ts`, `scripts/export_cohort_report.ts`, `scripts/grant_beta_access.ts`. All idempotent. All ESM TypeScript via `tsx`.

**Acceptance:** stand up a brand new cohort + landing + referral code + report in under 10 min using only the scripts.

---

# Execution sequence and parallelisation

Follow `BUILD_PLAN.md` §"Suggested 12-week execution sequence" with these refinements:

- **Weeks 1–2** can run A1, A2, A3, A4 close to in parallel — they touch disjoint files. A12 (RLS) is *included with* each migration as policy, not a later phase.
- **Week 3 (A5)** unblocks every later schema PR that needs content IDs.
- **Weeks 4–5 (A6, A7, A8, A9, A10)** are the hardest. Strict order: A8 → A9 → (A6, A7, A10 in parallel) → A6.5 retirement after staging soak.
- **Week 6 (A11, A12 audit, A13, A16, A17)** is sequenceable in any order; assign to whoever has bandwidth.
- **Week 7 (A14, A15, A18, A19)** depends on A4 being live.
- **Week 8** — beta opens. Phase B work starts only after A1–A8 are stable in production and the smoke-test runbook (A18.2) passes against staging.

---

# Common pitfalls to avoid

These are not in `BUILD_PLAN.md` but bite on this codebase specifically:

1. **The in-memory `AppState` is treated as the world** by `lib/logic.ts`. Do not try to make `lib/logic.ts` aware of Supabase — invert the dependency by hydrating `AppState`-shaped objects from DB rows inside `lib/store.ts` until A6.5 is done. After A6.5, decide whether `AppState` survives at all.
2. **`migrateState` in `lib/store.ts`** silently fixes legacy data shapes. Each migration step here corresponds to a code-version that wrote that shape. As schemas move to Supabase, write proper SQL migrations — do not port `migrateState` heuristics into runtime queries.
3. **The existing single-user assumption** leaks into many places (default user ID in `lib/data.ts` seed, hardcoded review queue, etc.). A grep for `default-user` / `single-user` should be done after A2 to find stragglers.
4. **Validator counts** matter — there are currently 213 tests. Every PR should report the new total in the PR description, and the number should monotonically increase.
5. **Do not let provider abstraction (A8) lag** behind A6.4. If A6.4 lands first, the new tables get populated with un-normalised data that A8 then needs to clean up. Order matters.
6. **RLS test debt compounds.** Add the RLS test for a table in the same PR as the table. Do not "circle back."
7. **Do not silently change a prompt** (A9.3). If a prompt feels wrong mid-Phase-A, bump to v2 in a dedicated PR and migrate consumers explicitly.

---

# Definition of done for Phase A

All true at once:

- A stranger can sign up on the production URL, complete one lesson with AI feedback and pronunciation, return tomorrow, and resume.
- Every AI/Azure call produces one `billable_usage` row; a per-user monthly cost ceiling has been hit at least once in testing and surfaced as a learner-safe message.
- `tests/rls/` passes in CI. `npm run check` passes with ≥ 300 unit tests.
- A second cohort can be created with `scripts/create_cohort.ts` and routed to a co-branded landing in < 10 min.
- `data/app-state.json` is gone from the repo and `.gitignore`.
- 20 real learners have used the staging or production deployment.
