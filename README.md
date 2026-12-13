# Dutch Practice Lab

*Turn passive Dutch into usable Dutch.*

A pre-beta, partner-aware adaptive Dutch tutor for post-Duolingo / A2-wall learners. Learners complete structured scenario-led sessions across 19 curriculum sections (41 lessons, 417 exercises, and 3 live conversation scenarios), receive Claude-graded writing feedback, and practise spoken Dutch with Azure Pronunciation Assessment — scheduled by FSRS-5 spaced repetition.

---

## What this project demonstrates

- **Structured Claude grading & regression evals** — Open-ended writing is graded via tool use (`submit_rubric_grade`) on Claude Haiku, with reading-comprehension answers and reflections on Claude Sonnet ([`lib/providers/adapters/anthropic.ts`](lib/providers/adapters/anthropic.ts), [ADR-007](docs/adr/007-llm-rubric-grading.md)), backed by live Anthropic grader evals ([`tests/grader/grader.test.ts`](tests/grader/grader.test.ts)), prompt snapshot tests ([`prompts/prompts.test.ts`](prompts/prompts.test.ts)), and a deterministic mock mode (`PROVIDER_MOCK=true`) for offline CI.
- **Evidence-grounded pedagogy & human-in-the-loop governance** — Grounded in a 160-item learner pain-point study ([`research/final_report.md`](research/final_report.md)) and second-language acquisition research, lessons follow a seven-stage loop with prompt-first repair and FSRS-5 scheduling ([`docs/PEDAGOGY.md`](docs/PEDAGOGY.md)). The [Chief Learning Engineer Charter](docs/CLE_CHARTER.md) defines explicit boundaries on where AI assists versus where calibrated humans sign off, and [curriculum decision 0002](docs/curriculum-decisions/0002-ontology-lessons-from-oak.md) benchmarks the progression ontology against Oak National Academy's open curriculum ontology.
- **Multi-provider capability abstraction** — All AI and speech calls sit behind a capability layer ([ADR-011](docs/adr/011-provider-abstraction.md), [`lib/providers/models.ts`](lib/providers/models.ts)) that uses Claude for structured rubric grading and learner explanations, OpenAI Realtime/Audio for live voice conversation and transcription, and Azure Speech for phoneme-level pronunciation assessment and TTS.
- **Institutional governance, security, and cost controls** — Built for cohort and partner pilots ([`docs/PARTNER_PILOT_RUNBOOK.md`](docs/PARTNER_PILOT_RUNBOOK.md)) with Supabase Row Level Security + automated RLS auditing (`npm run audit-rls`), GDPR consent capture and a 30-day audio retention purge cron ([`docs/SECURITY_NOTES.md`](docs/SECURITY_NOTES.md)), per-user spend caps ([`lib/limits.ts`](lib/limits.ts)), and `next-intl` i18n enforced by AST lint.
- **Automated quality gates & Claude Code workflow** — `npm run check` runs TypeScript, ESLint (including a no-hardcoded-UI-strings rule), a build-time pedagogical content validator ([`scripts/validate-lessons.ts`](scripts/validate-lessons.ts)), dependency-cruiser boundary checks, structural ADR checks, and 666 unit tests (including billing-cap invariants in [`lib/providers/billing-coverage.test.ts`](lib/providers/billing-coverage.test.ts)), alongside Playwright E2E (`tests/e2e/`) and Supabase RLS isolation suites (`tests/rls/`). Project conventions are documented in [`CLAUDE.md`](CLAUDE.md), with a two-stage adversarial review skill in [`.claude/skills/adversarial-review/SKILL.md`](.claude/skills/adversarial-review/SKILL.md).

---

## Author & context

Built by **David Monis-Weston** ([informededucation.com](https://www.informededucation.com)) — former secondary maths, physics, and ICT teacher (MEng Engineering & Computing Science, Oxford), founder and former CEO of the Teacher Development Trust, Department for Education adviser on teacher development and national frameworks, co-lead of the *Maths Horizons* national review, and Head of EdTech at Purposeful Ventures.

This is an independent, pre-beta project exploring what it takes to build an adaptive AI tutor that holds up to pedagogical, evaluation, and institutional governance standards rather than engagement metrics.

---

## Architecture overview

```
content/nl/          — Dutch curriculum data, scenarios, skills, misconceptions, versioned prompts
lib/types.ts         — shared types and constants (single source of truth)
lib/logic.ts         — domain logic: scoring, FSRS-5 SRS, sequencing, attempt handling
lib/providers/       — provider capability layer + adapters (Anthropic, Azure Speech, OpenAI, Mock)
lib/store.ts         — Supabase read/write adapter (all DB access here)
app/api/             — thin HTTP handlers (validate input → call logic → return)
app/                 — Next.js App Router pages and layouts (no business logic)
components/          — UI components (receive data as props, no direct API calls)
scripts/             — build-time content validators, architecture checks, ops scripts
docs/adr/            — 15 Architecture Decision Records
docs/INFRA.md        — Supabase projects, Vercel deployments, migration discipline
```

Full module map, canonical locations, boundary rules, and data-flow diagram: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

**Key invariants (enforced in CI):**
- `lib/logic.ts` never calls Supabase directly: it reaches storage and AI services only through `lib/store` and `lib/providers`. Scoring, scheduling and sequencing are pure functions with unit tests.
- API routes are thin — business logic lives in `lib/logic.ts`, not route handlers.
- `content/nl/data.ts` is data only — no scoring or sequencing.
- `lib/types.ts` is the single source of truth for all shared types and constants.
- Components receive props — no component fetches data or calls logic directly.

---

## Key decisions

Architecture decisions are recorded in [`docs/adr/`](docs/adr/). Highlights:

| ADR | Decision |
|---|---|
| 001 | `Exercise.requiredTerms` is the single chip-data source |
| 002 | `lib/types.ts` owns all shared types and constants |
| 003 | API routes are thin orchestrators — all logic in `lib/logic.ts` |
| 004 | FSRS-5 default weights, Grade enum (Hard/Good/Easy) |
| 006 | Build-time content validator runs in CI |
| 007 | Claude Haiku with forced tool use for rubric grading |
| 008 | `classroom_language` lesson genre with `instruct` step type |
| 011 | Provider abstraction layer (`lib/providers/`) + deterministic CI mock |
| 014 | `next-intl` UI i18n with AST lint enforcement |
| 015 | Item-centric, varied deterministic review sessions |

---

## Local setup

### Prerequisites

- **Node.js 20+** — `node -v` should show `v20.x` or later
- **Supabase CLI** — `npm install -g supabase` (or see [supabase.com/docs/guides/cli](https://supabase.com/docs/guides/cli))
- **Docker** — required by the Supabase CLI for local Postgres

### Quick start

```bash
# 1. Clone and install
git clone <repo-url> dutch-practice-lab
cd dutch-practice-lab
npm install

# 2. Configure environment
cp .env.example .env.local
# Edit .env.local — fill in ANTHROPIC_API_KEY, AZURE_SPEECH_KEY, and
# the Supabase local keys printed by `supabase start` in the next step.

# 3. Start local Supabase (Postgres + Studio)
supabase start
# Copy the anon key and URL printed to terminal into .env.local.

# 4. Apply migrations
npm run db:reset

# 5. Start the dev server
npm run dev          # http://localhost:3000
# or
npm run dev:https    # https://localhost:3000 (self-signed HTTPS for mobile mic testing)
```

Studio (database UI) is at `http://localhost:54323` once `supabase start` is running. All environment variables are documented in [`.env.example`](.env.example); staging and production values are covered in [`docs/INFRA.md`](docs/INFRA.md).

---

## Development & checks

```bash
npm run check          # typecheck + lint + content validator + arch checks + unit tests
npm run validate       # lesson content validator only
npm run test           # vitest unit tests
npm run test:grader    # live Anthropic grader evals (requires ANTHROPIC_API_KEY)
npm run audit-rls      # verify RLS coverage on all public tables
npm run db:push        # push pending migrations to the linked Supabase project
npm run db:reset       # reset local Supabase and replay all migrations from scratch
npm run db:dump        # regenerate supabase/schema.sql from the live local schema
```

**Bug discipline:** if a bug surfaces through live testing, add a failing test or validator rule first, confirm it fails, then fix it and confirm it passes. See [`CLAUDE.md`](CLAUDE.md).

---

## Deployment

Vercel deploys `main` to production. See the [deployment and recovery guide](docs/DEPLOYMENT.md).

---

## License

Copyright © 2026 David Monis-Weston. All rights reserved. See [`LICENSE`](LICENSE).
