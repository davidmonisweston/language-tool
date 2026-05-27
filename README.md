# Dutch Practice Lab

*Turn passive Dutch into usable Dutch.*

A hosted, partner-aware practice app for post-Duolingo / A2-wall learners. Learners complete structured scenario-led sessions, get AI-graded writing feedback, and speak with Azure Pronunciation Assessment — all scheduled by FSRS-5 spaced repetition.

---

## Prerequisites

- **Node.js 20+** — `node -v` should show `v20.x` or later
- **Supabase CLI** — `npm install -g supabase` (or see [supabase.com/docs/guides/cli](https://supabase.com/docs/guides/cli))
- **Docker** — required by the Supabase CLI for local Postgres

---

## 30-minute setup (local dev)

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
npm run dev          # https://localhost:3000 (HTTPS, for mobile testing)
# or
npm run dev:local    # http://localhost:3001 (plain HTTP)
```

Studio (database UI) is at http://localhost:54323 once `supabase start` is running.

---

## Environment variables

Copy `.env.example` to `.env.local` and fill in values. All variables are documented in that file. For staging and production values, see [`docs/INFRA.md`](docs/INFRA.md).

---

## Development

```bash
npm run check        # typecheck + lint + content validator + arch checks + tests
npm run validate     # lesson content validator only
npm run test         # vitest unit tests
npm run db:push      # push pending migrations to the linked Supabase project
npm run db:reset     # reset local Supabase and replay all migrations from scratch
npm run db:dump      # regenerate supabase/schema.sql from the live local schema
```

**Before committing any change to `lib/data.ts`, `lib/logic.ts`, `lib/anthropic.ts`, or `app/api/`**, run `npm run check`.

**Bug discipline**: if a bug surfaces through live testing, add a failing test or validator rule first, confirm it fails, then fix it and confirm it passes. See `CLAUDE.md`.

---

## Architecture overview

```
lib/data.ts          — all lesson content (no logic)
lib/types.ts         — all shared types and constants (single source of truth)
lib/logic.ts         — domain logic: scoring, SRS, sequencing (pure, no I/O)
lib/anthropic.ts     — Claude API integration for grading and feedback
lib/azure/           — Azure pronunciation assessment + TTS
lib/openai/          — OpenAI conversation simulation
lib/store.ts         — Supabase read/write adapter (all DB access here)
app/api/             — thin HTTP handlers (validate input → call logic → return)
app/                 — Next.js pages and layouts (no business logic)
components/          — UI components (receive data as props, no direct API calls)
scripts/             — build-time validators and architecture checks
docs/adr/            — Architecture Decision Records
docs/INFRA.md        — Supabase projects, Vercel deployments, migration discipline
```

Full module map, canonical locations, boundary rules, and data-flow diagram: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

**Key invariants:**
- `lib/logic.ts` is pure — no I/O, no `process.env`. Fully unit-testable.
- API routes are thin — business logic lives in `lib/logic.ts`, not route handlers.
- `lib/data.ts` is data only — no scoring or sequencing.
- `lib/types.ts` is the single source of truth for all shared types and constants.
- Components receive props — no component fetches data or calls logic directly.

---

## Pedagogy

Lessons follow a seven-stage loop: retrieval → comprehensible input → noticing → form focus → controlled practice → free production → transfer. Feedback uses a prompt-first repair sequence (hint → retry → model → explain). Spaced repetition uses **FSRS-5**.

Full algorithm details: [`docs/PEDAGOGY.md`](docs/PEDAGOGY.md).

---

## Deployment

Staging deploys automatically on every push to `main`. Production deploys on tag `v*`. See [`docs/INFRA.md`](docs/INFRA.md).

---

## Key decisions

Architecture decisions are recorded in `docs/adr/`. Highlights:

| ADR | Decision |
|---|---|
| 001 | `Exercise.requiredTerms` is the single chip-data source |
| 002 | `lib/types.ts` owns all shared types and constants |
| 003 | API routes are thin orchestrators — all logic in `lib/logic.ts` |
| 004 | FSRS-5 default weights, Grade enum (Hard/Good/Easy) |
| 006 | Build-time content validator runs in CI |
| 007 | Claude Haiku for rubric grading |
| 008 | `classroom_language` lesson genre with `instruct` step type |

---

## Running on a local network (iPhone / tablet testing)

The dev script (`npm run dev`) starts an HTTPS server on `192.168.0.106:3000` using a mkcert certificate. To trust it from another device, install the mkcert root CA (`C:\Users\David\AppData\Local\mkcert\rootCA.pem`) on that device.
