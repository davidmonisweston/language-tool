# Dutch Practice Lab — Build Plan

> A working spec for Claude Code to turn into PRs against the current codebase.
> Source: condensed from ~6000 lines of strategy / schema / pedagogy notes.

---

## 0. Context

**Current state.** Personal Dutch tutor running locally. Stack: Next.js, Supabase, Vercel, Anthropic, Azure Speech. Lesson content lives in `lib/data.ts`, pure domain logic in `lib/logic.ts`, tests in Vitest, with build-time content validation. Features built or in flight: AI grading, pronunciation, FSRS, structured pedagogy, conversation simulation, CEFR progression. No users, no auth, no hosting, no analytics.

**Target state at end of this plan.** A hosted, partner-aware, single-language (Dutch) practice app that:

1. A stranger can sign up, complete one polished 10–15-minute scenario loop, and come back tomorrow.
2. Every learner attempt is tagged with stable content IDs, versions, and (nullable) organisation/cohort context.
3. Every AI/speech call is cost-tracked and capped.
4. The codebase quietly supports many organisations, cohorts, languages, content versions — without exposing any of that to the learner UI yet.
5. The pedagogical engine has moved from "lesson list" to "scenario surface → skill spine → mastery overlay" with prioritised, single-issue feedback.

**Two phases.**

- **Phase A — Foundations:** the boring infrastructure entrepreneurs wish they had done first. Roughly 6–8 weeks.
- **Phase B — Pedagogical pivot:** scenario-led, curriculum-backed, adaptive tutor with a basic knowledge graph. Begins once A is stable, runs in parallel with the private beta.

**Naming.** Internal product name for this build: **Dutch Practice Lab** (`dutch-practice-lab`). Positioning: *"Turn passive Dutch into usable Dutch."* Not a course. Not a Duolingo clone. Not a teacher replacement. A **practice layer** for post-Duolingo / A2-wall learners.

---

## 1. Cross-cutting architectural principles

These show up in almost every task below. State them once, apply everywhere.

1. **No hardcoded language.** Every learner-state row, content item, and event carries `language_id` (`'nl'`). Dutch is the first language, not the only one.
2. **Users are not tied to one partner.** Never put `partner_id` on `profiles`. Partner context comes from `cohort_enrolments`. A user can pass through multiple organisations.
3. **Nullable organisation/cohort context everywhere.** Every learner-event table has nullable `organisation_id` and `cohort_id`. Solo users have nulls; pilot users have values. Same schema serves both.
4. **Stable content IDs and content versions.** Lessons, steps, vocab items, scenarios, rubrics, prompts — all keyed by string IDs like `nl-a1-word-order-main-clause-001` with an integer `version`. Attempts store the ID and version at the time of attempt.
5. **Separate item definitions from learner state.** `vocab_items` is content; `user_vocab_cards` is FSRS state. Same pattern for skills, scenarios, rubrics.
6. **Provider abstraction.** No part of the app should know it is calling Anthropic vs Azure vs anything else. Domain calls are `gradeWritingSubmission`, `assessPronunciation`, `synthesizeSpeech`, `generateConversationTurn`. Providers are swappable.
7. **Prompts and rubrics are versioned product assets.** Stored as code under `prompts/<category>/<id>-v<n>.ts`, with metadata. Never silently mutate a prompt — bump the version.
8. **LLMs suggest; deterministic systems decide.** Scoring, progression, billing, permissions, and SRS scheduling are deterministic. The model proposes feedback; pure functions in `lib/logic.ts` make decisions.
9. **Pure domain logic, thin API routes.** API routes parse, authorise, persist, and call providers. They contain no scoring or pedagogy. That stays in `lib/logic.ts`.
10. **RLS from day one.** Every table that contains learner data has Row Level Security policies. No "we'll add it later".
11. **Cost is a product concern, not a side-effect.** Every paid provider call writes a `billable_usage` row and respects a per-user/per-cohort cap.
12. **Soft delete + audit.** `created_at`, `updated_at`, optional `deleted_at` on user-content tables. `audit_logs` for sensitive admin actions.
13. **Neutral naming.** `organisations`, `cohorts`, `enrolments`, `learners` — not `partners`, `classes`, `students`, `schools`.
14. **No browser storage of secrets, no client-side calls to paid providers.** All Anthropic/Azure calls go through server routes.

---

# Phase A — Foundations

The deliverables in this phase together produce a hosted private beta the user is not embarrassed to share with 20 strangers.

## A1. Repository, environments, hosting

**Goal.** Move from localhost to a stable hosted beta with separate environments.

**Deliverables.**
- Three Supabase projects: `dpl-local`, `dpl-staging`, `dpl-production`.
- Two Vercel deployments: `staging` (deploys from `main`) and `production` (deploys from tagged releases or a protected `prod` branch — pick one and document it).
- `.env.example` listing every required variable; `.env.local` gitignored.
- Separate Anthropic and Azure API keys per environment.
- `README.md` with: prerequisites, install, env setup, local dev, run tests, deploy. A new contributor must be able to get to a working app in under 30 minutes from a clean machine.
- A `docs/` folder containing the documents listed in A18.

**Acceptance.** A fresh clone + 30 minutes → running local app talking to `dpl-local`. A push to `main` → deploys to staging. A release → deploys to production. No secrets in git history (verify with a secret scanner).

---

## A2. Auth and the profile/auth split

**Goal.** Real users can sign up, sign in, and resume where they left off, without coupling the application data model to Supabase Auth internals.

**Deliverables.**
- Supabase Auth enabled (email + magic link to start; defer OAuth and SSO).
- A `profiles` table separate from `auth.users`:
  ```text
  profiles
    id uuid pk references auth.users(id)
    email text
    display_name text
    timezone text                  -- default 'Europe/London', user-editable
    ui_locale text                 -- default 'en-GB'
    native_language_code text nullable
    created_at, updated_at, deleted_at timestamptz
  ```
- A trigger or post-signup hook that creates the `profiles` row on auth signup.
- Session resume: returning users land on their current lesson/path.
- A `data_deletion_requests` row creation route and a manual-execution runbook.

**Acceptance.** Sign-up → email confirmation → onboarding → lesson started → close browser → return → resume at the same step. Profile editable. Account deletion path exists (even if executed manually).

---

## A3. Languages, locales, learner language profile

**Goal.** Dutch is the first language, not the only one. Avoid hardcoding `nl` in product logic.

**Deliverables.**
```text
languages
  id text pk                  -- 'nl'
  name text                   -- 'Dutch'
  default_locale text         -- 'nl-NL'
  cefr_supported boolean
  is_active boolean

language_locales
  id uuid pk
  language_id text fk
  locale text                 -- 'nl-NL'
  label text
  default_tts_voice_male text
  default_tts_voice_female text
  azure_pronunciation_locale text
  is_default boolean

learner_language_profiles
  id uuid pk
  user_id uuid fk -> profiles
  language_id text fk
  current_band text           -- 'intro' | 'a1_review' | 'a2_consolidation' | 'b1_bridge'
  self_assessed_level text nullable
  target_level text nullable
  goal text nullable          -- 'speaking' | 'inburgering' | 'work' | 'relocation' | ...
  active_course_track_id uuid nullable
  created_at, updated_at
  unique(user_id, language_id)
```

Seed `languages` with only `nl` and `language_locales` with only `nl-NL`.

**Acceptance.** Code that previously assumed Dutch — TTS voice selection, pronunciation locale, FSRS card language — reads from these tables. A grep for `'nl-NL'` and `"Dutch"` outside seed files returns nothing in product code.

---

## A4. Organisations, cohorts, enrolments

**Goal.** Multi-tenancy primitives in the schema, without any multi-tenant UI yet.

**Deliverables.**
```text
organisations
  id uuid pk
  name text, slug text unique
  type text                   -- 'creator' | 'language_school' | 'employer' | 'university' | 'publisher' | 'expat_platform' | 'internal'
  status text                 -- 'prospect' | 'pilot' | 'active' | 'paused' | 'archived'
  primary_contact_name text nullable
  primary_contact_email text nullable
  website_url text nullable
  country_code text nullable
  created_at, updated_at

organisation_configs
  organisation_id uuid pk fk
  display_name text
  logo_url text nullable
  primary_color text nullable
  custom_welcome_text text nullable
  default_language_id text default 'nl'
  feature_flags jsonb default '{}'
  settings jsonb default '{}'

organisation_memberships
  id uuid pk
  organisation_id uuid fk
  user_id uuid fk -> profiles
  role text                   -- 'owner' | 'admin' | 'teacher' | 'coach' | 'analyst' | 'learner'
  status text                 -- 'invited' | 'active' | 'suspended' | 'removed'
  invited_by uuid nullable
  joined_at, created_at

cohorts
  id uuid pk
  organisation_id uuid fk
  name text, slug text
  type text                   -- 'private_beta' | 'creator_pilot' | 'class' | 'community' | 'employer_group' | 'school_course'
  language_id text fk
  status text                 -- 'draft' | 'active' | 'completed' | 'archived'
  starts_at, ends_at timestamptz nullable
  max_learners int nullable
  default_course_track_id uuid nullable
  unique(organisation_id, slug)

cohort_enrolments
  id uuid pk
  cohort_id uuid fk, user_id uuid fk
  role text                   -- 'learner' | 'teacher' | 'assistant' | 'observer'
  status text                 -- 'invited' | 'active' | 'completed' | 'withdrawn'
  source text nullable        -- 'invite_link' | 'coupon' | 'manual' | 'import' | 'self_signup'
  enrolled_at, completed_at timestamptz
  unique(cohort_id, user_id)

referral_codes
  id uuid pk
  code text unique
  organisation_id uuid nullable
  cohort_id uuid nullable
  campaign_name text nullable
  discount_type text nullable
  discount_value numeric nullable
  starts_at, expires_at timestamptz nullable
  max_redemptions int nullable

user_attributions
  id uuid pk
  user_id uuid fk
  organisation_id uuid nullable
  cohort_id uuid nullable
  referral_code_id uuid nullable
  utm_source, utm_medium, utm_campaign text nullable
  landing_page text nullable
  first_seen_at timestamptz
```

Seed one organisation (`Dutch Practice Lab Internal`, type `internal`) and one cohort (`Private Beta`, type `private_beta`). All early users auto-enrol into this cohort.

**Acceptance.** Every new learner is enrolled in a cohort. `cohort_id` is available in app context whenever a learner event is created. Adding a second cohort and routing some signups to it via `/c/<slug>` or `?ref=<code>` requires no schema changes — only seed data.

---

## A5. Content identity and versioning

**Goal.** Stop using lesson titles or array indexes as identity. Every piece of content has a stable string ID and an integer version. Attempts reference the ID + version at the time of attempt.

**Deliverables.**
- Audit `lib/data.ts`. Every lesson, step, vocab item, rubric, prompt, scenario gets:
  ```ts
  {
    id: "nl-a1-word-order-main-clause-001",
    contentVersion: 1,
    languageId: "nl",
    trackId: "nl-a1-review",
    cefrBand: "a1",
    lessonGenre: "standard",
    // ...
  }
  ```
- A content-lint check (extend the existing validator) that fails CI on:
  - missing `id`, missing `contentVersion`, missing `languageId`;
  - duplicate IDs;
  - ID format violations (regex enforced);
  - lesson references to non-existent step/vocab/rubric IDs;
  - vocab item without IPA, translation, or audio source (configurable);
  - free-production step without `rubricId`;
  - deterministic step without `answerVariants`;
  - TTS item without locale and voice;
  - duplicate prompt-version pairs.
- A lightweight DB-side `content_bundles` and `content_items` registry, populated at deploy time from `lib/data.ts` so the DB always knows which versions are live:
  ```text
  content_bundles
    id uuid pk
    language_id text
    bundle_key text             -- 'nl-core-a1-v1'
    version int
    source text                 -- 'code' | 'db' | 'partner_import'
    git_commit_sha text nullable
    published_at timestamptz
    status text                 -- 'draft' | 'published' | 'archived'

  content_items
    id uuid pk
    bundle_id uuid fk
    content_type text           -- 'lesson' | 'step' | 'vocab_item' | 'scenario' | 'rubric' | 'prompt'
    external_id text            -- the stable string ID from code
    version int
    checksum text nullable
    metadata jsonb
  ```

**Acceptance.** A lesson can be edited, its version bumped, and historical learner attempts still resolve to the version they originally saw. Renaming a lesson title does not orphan any data.

---

## A6. Attempts, writing, speaking, conversation

**Goal.** A consistent record of what every learner did, what the AI said, and what it cost.

**Deliverables.**
```text
lesson_attempts
  id uuid pk
  user_id uuid fk
  learner_language_profile_id uuid fk
  language_id text fk
  organisation_id uuid nullable
  cohort_id uuid nullable
  lesson_id text                -- stable content ID
  lesson_version int
  status text                   -- 'started' | 'completed' | 'abandoned'
  total_score numeric nullable
  started_at, completed_at timestamptz
  metadata jsonb default '{}'

step_attempts
  id uuid pk
  lesson_attempt_id uuid fk
  user_id uuid
  step_id text
  step_type text                -- 'retrieval' | 'input' | 'noticing' | 'form_focus' | 'controlled_practice' | 'free_production' | 'transfer' | 'instruct' | 'scenario_attempt'
  attempt_number int
  prompt_hash text nullable
  user_response text nullable
  deterministic_score numeric nullable
  is_correct boolean nullable
  feedback_summary text nullable
  completed_at, created_at

writing_submissions
  id uuid pk
  step_attempt_id uuid fk
  user_id uuid
  language_id text
  prompt text
  submission_text text
  rubric_id text
  rubric_version int
  cefr_target text nullable

ai_feedback
  id uuid pk
  writing_submission_id uuid fk
  provider text                 -- 'anthropic'
  model text                    -- 'claude-haiku' | 'claude-sonnet'
  prompt_version text
  rubric_id text
  rubric_version int
  score numeric nullable
  cefr_estimate text nullable
  feedback_json jsonb
  feedback_text text nullable
  input_tokens int nullable
  output_tokens int nullable
  cost_estimate_gbp numeric nullable
  created_at

speaking_attempts
  id uuid pk
  step_attempt_id uuid fk
  user_id uuid
  language_id text
  prompt_text text
  expected_text text nullable
  audio_storage_path text nullable
  audio_retention_policy text default 'delete_after_30_days'
  created_at

pronunciation_assessments
  id uuid pk
  speaking_attempt_id uuid fk
  provider text                 -- 'azure'
  locale text                   -- 'nl-NL'
  overall_accuracy numeric nullable
  fluency_score numeric nullable
  completeness_score numeric nullable
  prosody_score numeric nullable
  word_scores jsonb nullable
  phoneme_scores jsonb nullable
  raw_provider_json jsonb nullable
  cost_estimate_gbp numeric nullable
  created_at

conversation_sessions
  id uuid pk
  user_id, language_id, organisation_id (nullable), cohort_id (nullable)
  scenario_id text
  lesson_id text nullable
  model text, prompt_version text
  status text                   -- 'active' | 'completed' | 'abandoned'
  started_at, ended_at

conversation_turns
  id uuid pk
  conversation_session_id uuid fk
  turn_index int
  speaker text                  -- 'user' | 'assistant'
  text text
  feedback_json jsonb nullable
  input_tokens, output_tokens int nullable
  cost_estimate_gbp numeric nullable
  created_at
```

**Acceptance.** Every AI grading call writes one `ai_feedback` row referencing one `writing_submission`. Every pronunciation call writes one `pronunciation_assessment`. Conversation cost is queryable per session, per user, per cohort. Raw audio is deletable independently of the assessment (so retention policy is enforceable without losing learning signal).

---

## A7. Vocabulary and FSRS

**Goal.** SRS state lives in the DB and survives content changes. Definitions live in code (for now).

**Deliverables.**
```text
vocab_items                      -- definitions (often code-mirrored)
  id text pk                     -- 'nl-vocab-gemeente'
  language_id text
  lemma text, display_form text
  part_of_speech text nullable
  translation_en text nullable
  ipa text nullable
  audio_url text nullable
  tags text[] nullable

user_vocab_cards                 -- per-user FSRS state
  id uuid pk
  user_id uuid, language_id text
  vocab_item_id text fk
  state text                     -- 'new' | 'learning' | 'review' | 'relearning' | 'suspended'
  stability numeric nullable
  difficulty numeric nullable
  due_at timestamptz nullable
  last_reviewed_at timestamptz nullable
  review_count int default 0
  lapse_count int default 0
  unique(user_id, vocab_item_id)

vocab_review_logs                -- append-only audit
  id uuid pk
  user_vocab_card_id uuid fk, user_id uuid
  rating text                    -- 'again' | 'hard' | 'good' | 'easy'
  elapsed_days, scheduled_days numeric nullable
  stability_before/after, difficulty_before/after numeric nullable
  due_before/after timestamptz nullable
  reviewed_at timestamptz
```

`lib/logic.ts` contains the pure FSRS update function. The DB stores state and logs.

**Acceptance.** A pure-function FSRS test suite (Vitest) covers the standard transitions. Reviewing in the app updates the card and writes a log row. Due-today logic respects `profile.timezone`.

---

## A8. Provider abstraction

**Goal.** Anthropic and Azure are implementation details, not architectural assumptions.

**Deliverables.**
- `lib/providers/` with one file per capability and one adapter per backend:
  ```
  lib/providers/
    grading.ts                    // gradeWritingSubmission(input): GradingResult
    pronunciation.ts              // assessPronunciation(input): PronunciationResult
    tts.ts                        // synthesizeSpeech(input): TtsResult
    conversation.ts               // generateConversationTurn(input): TurnResult
    adapters/
      anthropic.ts
      azure-speech.ts
  ```
- Each capability function returns a normalised shape that does not leak provider fields.
- A `provider` and `model` field is included in every normalised result and written to the DB.
- A feature-flagged "deterministic mock" adapter for tests and demos.

**Acceptance.** Search for `Anthropic` or `azure` outside `lib/providers/adapters/` returns nothing. Swapping the grading adapter to the mock changes no other file.

---

## A9. Prompt and rubric versioning

**Goal.** Every AI judgement is reproducible to the exact prompt and rubric used.

**Deliverables.**
```
prompts/
  grading/
    nl-writing-a1-v1.ts
    nl-writing-a1-v2.ts
  conversation/
    nl-a2-gemeente-v1.ts
  feedback/
    repair-sequence-v1.ts
rubrics/
  writing/
    nl-a1-basic-v1.ts
    nl-a2-extended-v1.ts
```
Each prompt and rubric exports:
```ts
{
  id: "nl-writing-a1-rubric",
  version: 2,
  modelFamily: "claude",
  targetLanguage: "nl",
  cefrBand: "a1",
  template: "...",
}
```
The grading call records `prompt_version` and `rubric_version` on the `ai_feedback` row.

**Acceptance.** A snapshot test fails CI if a prompt or rubric body changes without a version bump. A query "show me all submissions graded with rubric v1 vs v2" returns a clean result.

---

## A10. Cost tracking and caps

**Goal.** Know what every learner costs. Stop accidental spend before it happens.

**Deliverables.**
```text
usage_events                     -- learner behaviour, free or costly
  id uuid pk
  user_id uuid nullable
  organisation_id, cohort_id nullable
  event_type text                -- 'lesson_started' | 'lesson_completed' | 'ai_grade_requested' | 'pronunciation_requested' | 'conversation_turn' | ...
  language_id text nullable
  metadata jsonb default '{}'
  occurred_at timestamptz

billable_usage                   -- costed provider calls
  id uuid pk
  user_id, organisation_id, cohort_id nullable
  provider text                  -- 'anthropic' | 'azure' | 'vercel' | 'supabase'
  service text                   -- 'llm_grading' | 'llm_conversation' | 'tts' | 'pronunciation'
  quantity numeric
  unit text                      -- 'tokens' | 'chars' | 'seconds' | 'request'
  cost_estimate_gbp numeric
  related_entity_type text nullable, related_entity_id uuid nullable
  occurred_at timestamptz
```

Caps, enforced server-side:
- per-user daily AI grading requests (default e.g. 25);
- per-user daily pronunciation requests (default e.g. 25);
- per-user conversation turns per session and per day (defaults e.g. 20 / 60);
- per-user monthly cost ceiling (default e.g. £5);
- per-cohort monthly cost ceiling (configurable);
- max writing length (chars), max audio duration (seconds), max conversation session length.

When a cap is hit, return a learner-safe message ("you've reached today's free-grading limit; come back tomorrow or save for later") — never a stack trace. Log the event. Alert on abnormal-spend patterns.

**Acceptance.** A SQL query returns cost per active learner for any date range, per cohort. Hitting a cap is gracefully handled in the UI. A synthetic test that spams the grading endpoint is rate-limited within the cap.

---

## A11. Privacy, consent, retention

**Goal.** A privacy-by-design spine before partner data exists.

**Deliverables.**
```text
user_consents
  id uuid pk
  user_id uuid fk
  consent_type text              -- 'terms' | 'privacy' | 'ai_processing' | 'speech_processing' | 'marketing' | 'research'
  version text                   -- e.g. 'privacy-2026-05'
  granted boolean
  granted_at, revoked_at timestamptz nullable

data_deletion_requests
  id uuid pk
  user_id uuid fk
  status text                    -- 'requested' | 'processing' | 'completed' | 'rejected'
  requested_at, completed_at

audit_logs
  id uuid pk
  actor_user_id uuid nullable
  organisation_id uuid nullable
  action text, target_type text, target_id text
  metadata jsonb default '{}'
  occurred_at
```

Decisions to lock in now:
- **Raw audio**: delete after 30 days unless explicit research consent. Store `pronunciation_assessments` results indefinitely.
- **Writing submissions**: keep, deletable on request.
- **Conversation transcripts**: keep summaries; full text retained per session, deletable.
- **AI feedback**: keep, tied to prompt/model version.
- **Partner reporting**: aggregate by default; individual learner data only with consent.

Documents to draft (templates fine; `docs/legal/`):
- privacy policy;
- terms of use;
- beta disclaimer;
- AI feedback disclaimer ("guidance, not certification");
- data-processing addendum template;
- pilot agreement template.

**Acceptance.** Signup flow surfaces consent checkpoints with versioned text. A "delete my data" route creates a `data_deletion_requests` row and triggers a manual runbook. A scheduled job purges audio older than 30 days unless flagged.

---

## A12. Row-level security

**Goal.** No user can ever read another user's data. Period.

**Deliverables.**
- RLS enabled on every table containing user data.
- Default-deny policies, then explicit allow policies per role.
- A test suite (`tests/rls/`) that authenticates as user A and verifies access to user B's lesson_attempts, writing_submissions, speaking_attempts, user_vocab_cards, conversation_sessions, etc. is denied.
- Service-role keys never reach the client. Server-only modules read from `process.env`.

**Acceptance.** The RLS test suite passes in CI. A penetration sanity check (try to read by guessing UUIDs) returns nothing.

---

## A13. Analytics event taxonomy

**Goal.** Deliberate, consistent events that survive product changes.

**Deliverables.**
- A canonical event list in `lib/analytics/events.ts`:
  ```
  user_signed_up
  onboarding_completed
  lesson_started
  lesson_completed
  step_started
  step_completed
  writing_submitted
  ai_feedback_received
  pronunciation_submitted
  pronunciation_feedback_received
  vocab_review_completed
  conversation_started
  conversation_turn_completed
  paywall_viewed
  subscription_started
  cap_hit
  ```
- Every event carries a standard context object:
  ```ts
  {
    userId, languageId, uiLocale,
    organisationId, cohortId,
    lessonId, lessonVersion, stepId,
    cefrBand, partnerSlug,
    requestId
  }
  ```
- Events are persisted in `usage_events` (single source of truth) and optionally forwarded to a hosted analytics tool later. Start with DB only.

**Acceptance.** A dashboard query returns the funnel: signup → onboarding complete → first lesson started → first lesson completed → first AI feedback → day-7 return.

---

## A14. Feature flags and brand config

**Goal.** Toggle features per environment, per cohort, per organisation. Avoid hardcoded brand strings.

**Deliverables.**
- `lib/config/features.ts` with a typed flag set:
  ```ts
  type Features = {
    pronunciation: boolean;
    conversation: boolean;
    payments: boolean;
    partnerBranding: boolean;
    teacherDashboard: boolean;
    scenarioMode: boolean;       // Phase B kill-switch
    misconceptionEngine: boolean;
  }
  ```
- Flags resolved in this precedence: organisation config (`organisation_configs.feature_flags`) → cohort overrides → environment default.
- `lib/config/brand.ts`:
  ```ts
  type BrandConfig = {
    productName: string;
    logoUrl?: string;
    primaryColor?: string;
    supportEmail: string;
    welcomeMessage?: string;
  }
  ```
  Default brand: `Dutch Practice Lab`. Co-branded pilots compose with partner config.
- Replace every hardcoded `"Dutch Practice Lab"` in JSX with `{brand.productName}`. Grep returns clean.

**Acceptance.** Flipping `pronunciation: false` in staging removes pronunciation UI without errors. Setting `organisation_configs.feature_flags = { partnerBranding: true }` for a cohort changes the brand on its co-branded landing page.

---

## A15. i18n / locale layer

**Goal.** Avoid hardcoded UI strings; keep three language layers separate.

**Three layers, never conflated:**
- **UI locale** (`uiLocale`, e.g. `en-GB`) — language of the interface.
- **Target language** (`targetLanguage`, `nl`) — the language being learned.
- **Content locale** (`targetLocale`, `nl-NL`) — regional variant of target.

**Deliverables.**
- `messages/en-GB.ts` with all UI strings.
- `t(key)` helper used everywhere in JSX.
- Formatting helpers: `formatDate`, `formatDuration`, `formatCurrency`, `formatPercentage` — all locale-aware.
- No `£${amount}` or ad-hoc date strings remain in JSX.

**Acceptance.** Adding `messages/nl-NL.ts` (one day) does not require touching any JSX file. A grep for `'£'` outside helpers returns nothing.

---

## A16. Error handling and graceful degradation

**Goal.** Learner failures must never feel like product failures.

**Deliverables.**
- Standard error envelope for API routes:
  ```ts
  { ok: false, errorCode, learnerMessage, retryAfter? }
  ```
- Learner-facing messages by category:
  - AI grading unavailable → "Feedback is temporarily unavailable. You can continue, or come back to this step later."
  - Pronunciation unclear → "I couldn't analyse the audio clearly. Try again in a quieter place, or continue with text practice."
  - Cap hit → "You've reached today's free practice limit. Come back tomorrow."
  - Microphone denied → "Pronunciation is unavailable in this browser. You can continue with writing practice."
- Speech path degrades gracefully when mic permission is denied or TTS fails — the lesson does not block.
- All deterministic feedback (e.g. grading-failed-fallback colour state) carries a label too, not just colour.

**Acceptance.** Pulling the network mid-lesson does not produce a stack trace; the user sees a sensible message and can continue offline-ish where the feature allows.

---

## A17. Observability

**Goal.** When a learner says "it marked me wrong but I was right," you can reconstruct what happened.

**Deliverables.**
- Structured logging with a per-request `requestId`. Every log line carries the relevant subset of: `userId`, `lessonAttemptId`, `stepAttemptId`, `providerRequestId`, `model`, `promptVersion`.
- Error tracking (Sentry or equivalent) on Next.js routes and client.
- Provider call wrapper logs request shape (sans PII), latency, token counts, and outcome.
- A minimal `ops/` dashboard view (SQL views are fine):
  - active users (DAU, WAU);
  - signup → first lesson completed conversion;
  - day-1 and day-7 retention;
  - AI grading p50/p95 latency, error rate;
  - pronunciation latency and error rate;
  - cost per active learner;
  - cap-hit rate.

**Acceptance.** Given a learner complaint with the timestamp, the relevant `lesson_attempt`, `step_attempts`, `ai_feedback`, and provider logs can be pulled in under five minutes.

---

## A18. Release discipline and content validation

**Goal.** A partner pilot does not break because of a Friday afternoon change.

**Deliverables.**
- CI required to pass before merge:
  - typecheck;
  - lint;
  - unit + integration tests;
  - RLS tests;
  - content validator (A5);
  - prompt/rubric snapshot tests (A9);
  - secret scan;
  - dependency scan.
- Preview deployment per branch.
- A `RELEASE_CHECKLIST.md` runbook covering: auth works, onboarding works, lesson path works, AI grading works, pronunciation works, SRS review works, analytics events fire, caps enforced, partner attribution works, support link works.
- Documentation in `docs/`:
  ```
  ARCHITECTURE.md
  PEDAGOGY.md
  CONTENT_GUIDE.md
  PROMPTS.md
  PARTNER_PILOT_RUNBOOK.md
  DATA_RETENTION.md
  SECURITY_NOTES.md
  RELEASE_CHECKLIST.md
  ```

**Acceptance.** A new contributor can deploy a small change end-to-end using only the docs.

---

## A19. Partner attribution and the first co-branded surface

**Goal.** Minimum infrastructure to support a single co-branded pilot, without building a full white-label system.

**Deliverables.**
- Route shape: `/c/<cohort_slug>` and `/o/<organisation_slug>` for co-branded landings. Pulls `organisation_configs` for brand fields.
- Self-signup via referral code: `/?ref=<code>` writes a `user_attributions` row and (if cohort scoped) auto-enrols the user into the cohort.
- A cohort report SQL view returning: invited count, signed-up count, activated count, completion rate, day-1 return, day-7 return, writing/speaking attempts, average cost per learner, qualitative feedback link.
- A `scripts/` directory with idempotent admin scripts:
  ```
  scripts/create_partner.ts
  scripts/create_cohort.ts
  scripts/invite_users.ts
  scripts/export_cohort_report.ts
  scripts/grant_beta_access.ts
  ```

**Acceptance.** A new cohort can be spun up from scripts in under 10 minutes, with a co-branded landing page, a referral code, and a working cohort report.

---

# Phase B — Pedagogical pivot

Phase B reshapes the product from a linear lesson list into a **scenario-led, curriculum-backed, adaptive** practice loop with a small but real knowledge graph. Begin after A1–A8 are live; can run in parallel with A12–A19 and the private beta.

The product promise becomes:

> **Turn passive Dutch into usable Dutch.**

The atomic unit of value is one repetition of:

> Real situation → learner attempts Dutch → app corrects one or two high-value things → learner retries → app gives a natural model → learner says it aloud → app asks one follow-up → useful chunks enter spaced review.

## B1. Core learner loop ("Practice Room")

**Goal.** Replace the linear lesson home with a scenario-driven entry that funnels into the structured curriculum underneath.

**The loop, in code:**

```text
Step 1  situation: "What did you want to say in Dutch?"
Step 2  attempt-first: learner tries before seeing any model
Step 3  prioritised feedback: at most 2 issues, with brief why
Step 4  retry
Step 5  micro form focus: one pattern, 2-3 examples
Step 6  controlled drill: 3 transformations
Step 7  free production: 3 sentences they would actually say
Step 8  speaking: one sentence aloud, intelligibility feedback
Step 9  follow-up: Dutch interlocutor asks one realistic question
Step 10 save & schedule: 3-5 chunks into SRS
```

**Deliverables.**
- A new lesson genre `scenario_attempt` in `lib/data.ts` with this 10-step skeleton.
- The first 3 scenarios authored end-to-end (see B4 for which).
- A feature flag (`scenarioMode`) so the old lesson home remains accessible while testing.

**Acceptance.** A new user can pick a scenario, do the full loop, and reach the save step with at least 3 chunks queued for SRS. Beta interviews confirm the attempt-first ordering does not feel punishing.

---

## B2. The three-layer learning model

Phase B introduces three layers that interact for every learner attempt.

```
Layer A — Scenario surface (what pulls the learner in)
  scenarios, communicative functions, situational chunks
       │
       ▼
Layer B — Skill spine (what the app actually teaches)
  general Dutch grammar/lexis/pronunciation skills
       │
       ▼
Layer C — Mastery overlay (what this learner needs next)
  per-user state on every skill, scenario, vocab item
```

Every learner attempt fires the **diagnostic layer** (B6), which writes to the mastery overlay (C) and chooses the next exercise (B8) by combining scenario goals (A) with skill priorities (B).

---

## B3. General skill graph v0

**Goal.** A small, opinionated map of the Dutch skills the app actually teaches. Not all of Dutch.

**Deliverables.**

```text
skills
  id text pk                 -- 'nl.grammar.perfect.auxiliary_zijn_motion'
  language_id text fk
  label text                 -- 'Use zijn in perfect tense with motion/change-of-state verbs'
  category text              -- 'grammar' | 'lexis' | 'pronunciation' | 'function' | 'register' | 'discourse'
  cefr_band text             -- 'A1' | 'A2' | 'B1'
  description text
  examples jsonb             -- ["Ik ben naar huis gegaan.", ...]
  prerequisites text[]       -- ['nl.grammar.perfect.participle_basic', ...]
  metadata jsonb
  version int
```

Seed with **30–50 nodes**, including at least:
- main clause word order (V2)
- inversion
- subordinate clauses (omdat, als, dat)
- present tense regular verbs
- perfect tense basics
- perfect tense with zijn (motion / change-of-state)
- separable verbs
- modal verbs (kunnen, moeten, willen, mogen)
- de/het high-frequency nouns
- polite requests (kunt u, zou u, mag ik)
- negation (niet, geen)
- pronouns
- question formation
- pronunciation: `g/ch`, `ui`, `ij/ei`, vowel length, `sch`, stress
- functional language: clarification, disagreement, softening, explanation, narrative
- interaction repair: "Sorry, kunt u dat herhalen?", "Ik bedoel…"

**Acceptance.** Skills load into a typed registry at boot. Every lesson step in `lib/data.ts` is tagged with one primary `skillId` and zero or more secondary skills. The content validator (A5) fails on unknown skill IDs.

---

## B4. Scenario graph v0

**Goal.** A small library of real-life Dutch situations, each with the chunks, vocab, and skill dependencies needed to function in them.

**Deliverables.**

```text
scenarios
  id text pk                 -- 'nl.scenario.huisarts'
  language_id text fk
  label text
  description text
  cefr_target text           -- entry-level expectation
  communicative_functions jsonb -- ['explain symptom', 'make appointment', ...]
  required_skills text[]     -- skills.id references
  metadata jsonb
  version int

scenario_chunks
  id text pk                 -- 'nl.scenario.huisarts.chunk.naar_de_huisarts_geweest'
  scenario_id text fk
  type text                  -- 'phrase_chunk' | 'domain_vocab' | 'communicative_frame'
  text text
  english_gloss text
  vocab_tier int             -- 0..3 (see B9)
  target_modes jsonb         -- { recognition: 'A1', production: 'A2' }
  depends_on text[]          -- skills.id and other scenario_chunks.id
```

Author the first **3 scenarios** end-to-end. Suggested set (highest emotional-pain + commonest expat need):

1. **Partner / family dinner** — emotionally rich, identity pain.
2. **Huisarts (GP) appointment** — high anxiety, practical value.
3. **Work small-talk / borrel** — common expat pain.

Each scenario carries: 10–20 essential phrases, 20–40 useful vocab items, 5–10 communicative functions, 3–5 grammar dependencies, 5–10 common learner errors (see B5).

Defer for v0: gemeente, landlord, shop/service, neighbour, inburgering speaking prompt.

**Acceptance.** Each of the 3 scenarios powers a complete B1 loop. A learner can complete any one in 10–15 minutes.

---

## B5. Misconception taxonomy

**Goal.** Predictable English-speaker transfer errors are first-class objects, not surprises.

**Deliverables.**

```text
misconceptions
  id text pk                  -- 'nl.transfer.en.have_gone_heb_gegaan'
  language_id text fk
  pattern text                -- regex or normalised pattern to match
  target_skill_id text fk -> skills
  likely_cause text           -- 'English transfer: have gone'
  repair_prompt text          -- learner-facing one-liner
  examples jsonb              -- ['ik heb gegaan', 'hij heeft gefietst', ...]
  severity text               -- 'high' | 'medium' | 'low'
  cefr_band text
  metadata jsonb
  version int
```

Seed v0 with **20–30 misconceptions**, including the high-frequency ones:
- `heb|hebt|heeft + <motion_participle>` → `zijn` auxiliary
- `het + <de-noun>`
- literal `voor` for time duration (`ik woon hier voor twee jaar`)
- negation-placement transfer (`ik heb honger niet`)
- adjective inflection on indefinite neuter
- separable verb non-separation
- `mis jou` for "I miss you"
- omission of dummy subject `er`
- `omdat` without verb-final
- `want` vs `omdat` confusion

**Acceptance.** When a learner submits text matching a misconception pattern, the diagnostic layer (B6) flags it with high confidence and surfaces the misconception's `repair_prompt`. A test fixture of 30 known-buggy sentences produces the expected misconception tags.

---

## B6. Diagnostic and prioritisation layer

**Goal.** Turn each learner attempt into a structured list of detected issues, then choose at most one or two to teach.

**Deliverables.**

A diagnostic pipeline in `lib/diagnostics/` that, given a learner attempt:
1. Runs deterministic checks first (misconception regex matches, de/het lookup, perfect-tense auxiliary check).
2. Runs the LLM grader with a structured-output prompt (see A9) that returns:
   ```json
   {
     "issues": [
       {
         "errorTag": "wrong_auxiliary_perfect",
         "skillId": "nl.grammar.perfect.auxiliary_zijn_motion",
         "confidence": 0.95,
         "severity": "high",
         "communicativeImpact": "medium",
         "suggestedCorrection": "ik ben ... gegaan"
       },
       ...
     ],
     "naturalModel": "Ik ben gisteren naar de huisarts gegaan."
   }
   ```
3. Merges deterministic and LLM-detected issues, deduplicating by `skillId` + `errorTag`.
4. Selects 1–2 issues to surface, using the prioritisation function in `lib/logic.ts`:

   ```ts
   priorityScore = (
       0.30 * communicativeImpactWeight(issue) +
       0.25 * scenarioRelevanceWeight(issue, scenario) +
       0.15 * recurrenceWeight(issue, learnerHistory) +
       0.10 * prerequisiteWeight(issue, plannedTrack) +
       0.10 * srsDueWeight(issue, srsState) +
       0.10 * teachabilityAtCurrentLevel(issue, learnerLevel)
   )
   ```

   Then take top-N (default 2), subject to `maxCognitiveLoad`.

5. Writes a `diagnostic_results` row tying the attempt to the selected focus issues. Other detected issues are logged but not surfaced.

```text
diagnostic_results
  id uuid pk
  step_attempt_id uuid fk
  user_id, scenario_id, lesson_id
  issues jsonb                -- full list with confidence/severity
  selected_focus text[]       -- skill IDs surfaced to the learner
  natural_model text nullable
  created_at
```

**Acceptance.** A fixture set of 20 buggy sentences produces stable, expected `selected_focus` arrays (snapshot tested). Surfacing more than 2 issues to the learner is impossible by construction.

---

## B7. Learner mastery overlay

**Goal.** Per-user, per-skill mastery state that drives "next best exercise".

**Deliverables.**

```text
learner_skill_progress
  id uuid pk
  user_id uuid, language_id text
  skill_id text fk -> skills
  mastery numeric              -- 0..1
  evidence_count int
  error_count int
  last_evidence_at timestamptz nullable
  status text                  -- 'unseen' | 'unstable' | 'developing' | 'stable' | 'mastered'
  updated_at
  unique(user_id, skill_id)

learner_scenario_progress
  id uuid pk
  user_id, language_id, scenario_id
  attempts int, completions int
  mastery numeric
  last_practised_at timestamptz nullable
  updated_at
  unique(user_id, scenario_id)

learner_chunk_progress       -- recognition vs production tracked separately
  id uuid pk
  user_id, scenario_chunk_id
  recognition numeric, production numeric
  last_reviewed_at timestamptz nullable
  due_at timestamptz nullable
  updated_at
  unique(user_id, scenario_chunk_id)
```

Update rules live in `lib/logic.ts` as pure functions:
- A successful repair raises `mastery` toward 1 with a small step; an unrepaired error nudges it down.
- `status` transitions are deterministic thresholds on `mastery` + `evidence_count`.
- All updates emit a `usage_events` row for analytics.

**Acceptance.** A learner who repairs the same misconception three times across two scenarios sees their `learner_skill_progress` transition from `unstable` → `developing`. The transition is reproducible from logs.

---

## B8. Adaptive "next best exercise"

**Goal.** After every step, the engine returns a concrete next exercise, combining scenario continuation, skill repair, and SRS due items.

**Deliverables.**

A `chooseNextExercise(userId, context)` pure function in `lib/logic.ts` that returns one of:

```ts
type NextExercise =
  | { kind: 'scenario_continue', scenarioId, stepId }
  | { kind: 'repair_drill', skillId, drillSpec }
  | { kind: 'srs_review', cardIds }
  | { kind: 'transfer_task', scenarioId, sourceSkillId }
  | { kind: 'free_production', scenarioId, frame }
```

Selection rules (deterministic, well-tested):
1. If any cards are critically overdue → `srs_review`.
2. Else if `selected_focus` from the most recent attempt is high-severity and not yet drilled → `repair_drill`.
3. Else if scenario has more steps → `scenario_continue`.
4. Else if the just-practised skill has matured → `transfer_task` into a different scenario.
5. Else → `free_production`.

The endpoint `GET /api/next` returns this object. The UI renders the appropriate component.

**Acceptance.** A scripted learner journey through one full huisarts scenario produces the expected sequence of `NextExercise` kinds, snapshot-tested.

---

## B9. Vocabulary tiers and recognition-vs-production targets

**Goal.** Stop overloading learners with niche scenario vocab. Distinguish what they need to recognise from what they need to produce.

**Deliverables.**
- Tiering (assigned at content authoring time, validated in CI):
  - **Tier 0** — function words and grammar glue (`ik`, `ben`, `naar`, `omdat`).
  - **Tier 1** — core everyday vocabulary (`werken`, `gaan`, `afspraak`).
  - **Tier 2** — scenario-functional (`huisarts`, `klacht`, `pijn`, `koorts`).
  - **Tier 3** — specialised (`verwijzing`, `eigen risico`, `ontsteking`).
- Every `scenario_chunk` and `vocab_item` carries `target_modes: { recognition: 'A1' | 'A2' | 'B1', production: same }`.
- The diagnostic layer (B6) never penalises a learner for failing to produce a chunk whose production target is above their current level. It can flag recognition failures.
- The SRS scheduler treats `recognition` and `production` as separate cards with separate due dates.

**Acceptance.** A beginner in the huisarts scenario sees `huisarts`, `afspraak`, `pijn`, `ziek`, `koorts` requested productively, but only sees `verwijzing`, `eigen risico` requested receptively. Validator fails on a Tier 3 item with production target A1.

---

## B10. The repair sequence as the core UX

**Goal.** The product's distinct feel is the repair sequence. It is not a "show the answer" tool.

**Sequence, enforced in the scenario_attempt lesson genre:**

```
1. Learner attempts (no model shown).
2. App flags 1–2 issues with brief why (B6 output).
3. Learner retries.
4. App confirms or flags once more.
5. App reveals natural model only after effort.
6. Learner uses the pattern in a new sentence (transfer micro-task).
```

**Deliverables.**
- A `RepairSequence` component (React) wired to the diagnostic API.
- A prompt template `prompts/feedback/repair-sequence-v1.ts` enforcing the structured-output contract from B6.
- Copy decisions documented in `docs/PEDAGOGY.md`:
  - feedback always names what was right before what was wrong;
  - error explanations are one sentence max;
  - "natural model" appears only after retry, never before.

**Acceptance.** The component cannot reveal the model before the learner attempts. Beta interviews confirm learners find the sequence "useful, not punishing."

---

## B11. SRS for chunks, not just words

**Goal.** Spaced repetition over the things that actually help production — phrase frames and grammar patterns — alongside vocabulary.

**Deliverables.**
- `vocab_items` keeps single-word entries.
- `scenario_chunks` of type `phrase_chunk` and `communicative_frame` are eligible for SRS via `learner_chunk_progress` (B7).
- The FSRS update function in `lib/logic.ts` handles both `vocab_item` and `scenario_chunk` cards.
- The "Today" review screen interleaves vocab and chunk reviews. Chunk reviews ask for productive recall ("complete the sentence" / "say it aloud") not just recognition.

Examples of chunks added to SRS from a single huisarts attempt:
- `Ik ben naar de huisarts gegaan.`
- `Ik had koorts.`
- `Ik moet wennen aan …`
- `Waarom ben je …?`
- `Het gebeurt vooral als …`

**Acceptance.** A learner who completes one scenario has 3–5 new chunk cards scheduled. Day-3 review surfaces them with productive prompts.

---

## B12. Phase B explicit non-goals

Do not build in Phase B:
- A full formal knowledge graph of Dutch. The v0 ontology in B3–B5 is enough.
- A scenario-authoring CMS. Author in code, validated by CI.
- A teacher dashboard for reviewing individual learner submissions.
- Multi-language scenarios.
- Accent-simulation TTS.
- Inburgering exam-prep mode (treat as a separate later vertical).
- A community / social layer.

---

# Phase C — Defer

These belong to a later phase, once a paid pilot has worked at least once.

- True white label (custom domains, configurable themes, per-partner admin).
- SSO / SAML.
- Teacher dashboards and individual learner review UI.
- Complex billing (multi-plan, multi-currency, tax handling).
- Full A1 → B1 content library.
- Native mobile app.
- Certification / proctored CEFR claims.
- Enterprise security review (SOC 2, ISO).
- Multi-language UI authoring tools.
- Partner marketplace.
- Heavy gamification (XP, streaks, leaderboards).

The principle: every item here is built when a real, paying partner has asked for it twice.

---

# Suggested 12-week execution sequence

Working evenings and weekends around a day job. Adjust to reality.

| Weeks  | Focus                                                                                  | Phase A items          | Phase B items |
|--------|----------------------------------------------------------------------------------------|------------------------|---------------|
| 1      | Repo, environments, hosting, auth/profile split, RLS skeleton                          | A1, A2, A12 (start)    | —             |
| 2      | Languages/locales tables, organisations/cohorts/enrolments, attribution, referral codes | A3, A4, A19 (schema)   | —             |
| 3      | Content IDs + versioning, content validator extension, content bundles                  | A5                     | —             |
| 4      | Attempts/writing/speaking/conversation schema, provider abstraction                    | A6, A8                 | —             |
| 5      | Vocabulary + FSRS schema, prompt/rubric versioning, cost tracking + caps                | A7, A9, A10            | —             |
| 6      | Privacy/consent/retention, RLS finalised, error handling, observability, analytics taxonomy | A11, A12, A13, A16, A17 | —             |
| 7      | Feature flags + brand config, i18n layer, release discipline + docs, partner attribution UI | A14, A15, A18, A19 (UI) | —             |
| 8      | **Private beta opens** (10–20 learners). Fix top 10 issues from real usage.            | —                      | B1 (scaffold) |
| 9      | First scenario authored end-to-end (family dinner). Skills graph v0.                    | —                      | B3, B4 (1/3)  |
| 10     | Misconception taxonomy + diagnostic layer + prioritisation                              | —                      | B5, B6        |
| 11     | Learner mastery overlay + adaptive next-best-exercise                                   | —                      | B7, B8        |
| 12     | Vocabulary tiers + chunk SRS + repair sequence polish. Pilot proposal pack ready.       | —                      | B9, B10, B11  |

By end of week 12 you should have: a hosted, partner-attribution-ready, cost-capped, privacy-aware product with one scenario running the new pedagogical loop end-to-end, evidence from 20 real learners, and a pilot proposal pack for a first design partner.

---

# Open questions — decisions only you can make

Claude Code cannot infer these. Resolve before Phase B starts.

1. **Pilot pricing.** Free, £19, or £49 for the first cohort? Pick one.
2. **Audio retention.** 30 days the right default? Some pilots may want longer for teacher review.
3. **Conversation feature in beta.** Enabled or behind flag? Cost risk is real.
4. **First scenario set.** Confirm the three from B4 (family dinner, huisarts, work borrel) or substitute.
5. **Misconception authoring.** Curated by hand (recommended for v0) or LLM-suggested with human review?
6. **Mastery thresholds.** Pick concrete numbers (`mastery >= 0.7` for `stable`, etc.) before B7 ships, since they affect every adaptive choice downstream.
7. **Inburgering positioning.** Treat as a separate later vertical, or fold one inburgering scenario into v0?
8. **Beta recruitment channel.** Reddit r/learndutch, expat groups, LinkedIn — pick one to start.
9. **First design partner profile.** Mid-sized Dutch creator (5K–50K followers) or boutique school? Different deliverables required.
10. **Naming.** Keep "Dutch Practice Lab" or change before any external use.

---

# How to use this plan

For each Phase A task: open as a tracking issue, paste the section into the issue body, branch from `main`, implement against acceptance criteria, open PR.

For each Phase B task: same, but additionally check Section 1 (cross-cutting principles) compliance and update `docs/PEDAGOGY.md` with any decisions made.

The plan is opinionated about *what* but mostly silent on *how*. Where Claude Code has a strong opinion about a library, pattern, or implementation choice that doesn't conflict with Section 1, prefer Claude Code's local-codebase reading over this document.

When in doubt, the regret to avoid is not "I wish I had built enterprise infrastructure earlier." It is:

> *"I spent a year building a sophisticated Dutch AI platform before proving which learner segment, partner type, and pricing model actually pulled it into the market."*
