# Dutch Language Tutor

A personalised Dutch A1→B1 learning app. Learners complete structured lessons, get AI-graded feedback, and have vocabulary scheduled by a spaced repetition algorithm. Built for learners who have finished Duolingo Dutch and want to develop productive competence — writing and speaking — rather than recognition alone.

---

## What it does

- **Structured lessons** following a seven-stage pedagogical loop: retrieval → comprehensible input → noticing → form focus → controlled practice → free production → transfer
- **Two grading paths**: deterministic (exact/variant matching, Levenshtein) for form exercises; Claude-graded rubric for open production and free writing
- **Azure pronunciation assessment** with word-level accuracy scores and phoneme-level feedback
- **FSRS-5 spaced repetition** scheduling vocabulary reviews using research-backed stability/difficulty tracking
- **Conversation exercises** — multi-turn dialogue simulation with a Dutch interlocutor
- **Classroom language lessons** — a dedicated lesson genre that explicitly teaches the Dutch metalanguage used in exercise prompts (instruct card format with TTS audio)
- **Progress tracking** across CEFR bands (Intro → A1 Review → A2 Consolidation → B1 Bridge)

---

## Tech stack

| Layer | Technology |
|---|---|
| Framework | Next.js 15 (App Router), TypeScript |
| UI | React, plain CSS (no component library) |
| Database | Supabase (Postgres) |
| LLM grading | Anthropic Claude (Haiku for rubric grading, Sonnet for conversation) |
| Pronunciation | Azure Cognitive Services — Speech to Text + Pronunciation Assessment |
| TTS | Azure Cognitive Services — Neural TTS (nl-NL-MaartenNeural, nl-NL-FennaNeural) |
| Testing | Vitest (unit), build-time lesson validator |
| Hosting | Vercel (paused) / local dev |

---

## Architecture overview

The codebase follows a strict layered architecture. Each layer has one responsibility; no layer reaches into another's concern.

```
lib/data.ts          — all lesson content (no logic)
lib/types.ts         — all shared types and constants (single source of truth)
lib/logic.ts         — domain logic: scoring, SRS, sequencing (pure, no I/O)
lib/anthropic.ts     — Claude API integration for grading and feedback
lib/azure/           — Azure pronunciation assessment
lib/store.ts         — Supabase read/write adapter (all DB access here)
app/api/             — thin HTTP handlers (validate input → call logic → return)
app/                 — Next.js pages and layouts (no business logic)
components/          — UI components (receive data as props, no direct API calls)
scripts/             — build-time validators and architecture checks
docs/adr/            — Architecture Decision Records
```

**Key invariants:**

- `lib/logic.ts` is pure — no I/O, no `process.env`. Takes state in, returns new state. Fully unit-testable.
- API routes are thin — all business logic lives in `lib/logic.ts`, not in route handlers.
- `lib/data.ts` is data only — lesson definitions, no scoring or sequencing logic.
- `lib/types.ts` is the single source of truth for all shared types and constants (e.g. `GRADE_COLORS`, `CANONICAL_LESSON_STEP_ORDER`). Never duplicate.
- Components receive props — no component fetches data or calls logic directly.

For the full module map, canonical locations table, boundary rules, and data-flow diagram see [`ARCHITECTURE.md`](ARCHITECTURE.md).

---

## Pedagogy

Lessons are designed around **Nation's four-strands model** (meaning-focused input, meaning-focused output, language-focused learning, fluency development) and produce a seven-stage loop:

1. **Retrieval warm-up** — recall older items under time pressure
2. **Comprehensible input** — dialogue, email, article, or audio at i+1 (Krashen)
3. **Noticing task** — identify one grammar or form feature (Schmidt's Noticing Hypothesis)
4. **Form focus** — manipulate the target form explicitly (conjugation, matching, cloze)
5. **Controlled practice** — constrained production with the target form
6. **Free production** — semi-free writing or speaking; Claude grades via rubric
7. **Transfer** — same language, new context; must differ from production prompt by ≥5 content words

Feedback follows a **prompt-first repair sequence**: hint → retry → model → explain. Revision is required; correct answers are never simply revealed. Incorrect attempts must be retried before advancing (Lyster & Ranta 1997).

**Spaced repetition** uses **FSRS-5** (Ye et al. 2024) with default pre-trained weights. Each vocabulary item tracks stability (S, days to 90% recall) and difficulty (D, 1–10). Reviews are always prioritised over new content the moment an item is due — there is no session-count gate.

**Classroom language lessons** are a separate lesson genre (`lessonGenre: "classroom_language"`) for teaching Dutch metalanguage — the words used in exercise prompts (e.g. "schrijven", "vul in", "welke"). They use an `instruct` step type that renders a mini card carousel with native-speaker TTS audio and IPA pronunciation notes.

Full algorithm details, FSRS formulas, the grading decision tree, and the evidence base are in [`PEDAGOGY.md`](PEDAGOGY.md).

---

## Getting started

```bash
npm install
npm run dev          # https://localhost:3000
```

**Environment variables** (`.env.local`):

```
ANTHROPIC_API_KEY=
AZURE_SPEECH_KEY=
AZURE_SPEECH_REGION=westeurope
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
```

All external services degrade gracefully if keys are absent: Claude falls back to deterministic grading; Azure Pronunciation Assessment returns a mock result; TTS returns an error (audio buttons silently fail).

---

## Development

```bash
npm run check        # typecheck + lint + lesson validator + architecture checks + tests
npm run validate     # lesson content rules only
npm run test         # vitest unit tests
```

**Before committing any change to `lib/data.ts`, `lib/logic.ts`, `lib/anthropic.ts`, or `app/api/`**, run `npm run check`.

**Bug discipline**: if a bug is found through live testing, add a failing test or validator rule first, confirm it fails, then fix it and confirm it passes. See `CLAUDE.md`.

### Running on a local network (iPhone testing)

The dev server is configured for HTTPS on `192.168.0.106:3000` using a mkcert certificate. To access from another device, install the mkcert root CA (`C:\Users\David\AppData\Local\mkcert\rootCA.pem`) in that device's trust store.

---

## Content authoring

Lessons are authored in `lib/data.ts`. New lessons run through `npm run validate` at commit time. The validator enforces ~15 pedagogical rules including:

- No answer revealed in prompt parentheses (e.g. `(u)`, `(kantoor/thuis)`)
- Transfer prompt must differ from production prompt
- Comprehension tasks must have a readable passage
- Every lesson needs a conversation exercise (where applicable)
- `instruct` exercises must have at least one card

See `memory/lesson-content-quality-rules.md` for the full rule list and rationale.

---

## Key decisions

Architecture decisions are recorded in `docs/adr/`. Highlights:

| ADR | Decision |
|---|---|
| 001 | Next.js App Router + Supabase over custom backend |
| 002 | Claude Haiku for rubric grading (latency/cost trade-off) |
| 003 | Deterministic grading with LLM fallback, not LLM-first |
| 005 | FSRS-5 replacing simple interval scheduling |
| 007 | Azure Pronunciation Assessment over Web Speech API |
| 008 | `classroom_language` lesson genre and `instruct` step type |
