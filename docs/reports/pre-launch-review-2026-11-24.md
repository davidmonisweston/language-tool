# Pre-Launch Review & Quality Audit — 2026-11-24

**Scope:** Codebase readiness, deployment path for user sign-ups, curriculum & pedagogy quality audit, and Dutch regional-accent TTS / listening strategy.

---

## 1. Executive Summary

The application is **close to ready for private beta sign-ups**. Core engineering quality is high (`next build`, typecheck, lint, content validation, architecture checks, and all 662 unit tests pass), and all 19 curriculum sections (Intro through B1 Chapter 14) are populated with runnable lessons.

Only **three concrete code/config gaps** block opening sign-ups:
1. Missing `/legal/*` routes referenced from `/onboarding` (plus unedited `[PLACEHOLDER]` fields in `docs/legal/`).
2. `/api/cron/purge-audio` is not exempted in `proxy.ts` (Vercel Cron will be redirected to `/sign-in`) and lacks a guard against an unset `CRON_SECRET`.
3. Production Supabase Auth needs Custom SMTP (e.g. Resend) before inviting real users, because Supabase's built-in email sender is heavily rate-limited.

---

## 2. Quickest Route to Deploy & Sign Up Users

### Step 1 — Small code patch (~30–60 min)
- **Legal pages:** Replace placeholders (`[COMPANY NAME]`, `[REGISTERED ADDRESS]`, `[CONTACT EMAIL]`, `[JURISDICTION]`, `[TO BE FILLED]`) in:
  - `docs/legal/terms-of-use.md`
  - `docs/legal/privacy-policy.md`
  - `docs/legal/ai-feedback-disclaimer.md`
  Then expose them via `app/legal/[slug]/page.tsx` so the links in `app/(app)/onboarding/OnboardingForm.tsx` (`/legal/terms-of-use`, `/legal/privacy-policy`, `/legal/ai-feedback-disclaimer`) resolve cleanly.
- **Middleware exemptions (`proxy.ts`):** Add `"/legal/"` and `"/api/cron/"` to `PUBLIC_PREFIXES`.
- **Cron secret guard (`app/api/cron/purge-audio/route.ts`):** Reject requests when `!process.env.CRON_SECRET` so an unset env var can never match `"Bearer undefined"`.
- **Working-tree cleanup:** Remove untracked `env.local` and `env.local:Zone.Identifier` (`.gitignore` matches `.env*`, not `env.local`). `app/(auth)/dev-login/route.ts` safely returns `404` when `NODE_ENV === "production"`; decide whether to commit or keep local.
- **Public landing shortcut:** `/` (`app/page.tsx`) currently redirects to `/dashboard` → `/sign-in`. The fastest way to give early users a proper landing page with zero new UI code is to seed the `private-beta` cohort (`supabase/seeds/internal_cohort.sql`) and share `https://language.informededucation.com/c/private-beta` (`app/c/[cohortSlug]/page.tsx`).

### Step 2 — Production Supabase configuration
- Provision/link the production Supabase project (see `docs/INFRA.md`) and apply all migrations (`npm run db:push`).
- Under **Authentication → URL Configuration**:
  - **Site URL:** `https://language.informededucation.com`
  - **Redirect URLs:** add `https://language.informededucation.com/callback`
- Configure **Custom SMTP** in Supabase Auth (using Resend SMTP) and verify the `language.informededucation.com` domain in Resend (`lib/email/client.ts` sends from `hello@language.informededucation.com`).
- Create the `audio-attempts` Storage bucket if pronunciation is enabled.

### Step 3 — Vercel environment variables & deploy
`language.informededucation.com` is already pointed at Vercel (per `docs/DEPLOYMENT.md`). Verify all required env vars in Vercel Project Settings:
- **Required:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL=https://language.informededucation.com`, `USE_SUPABASE_STORE=true`, `ANTHROPIC_API_KEY`, `CRON_SECRET`, `RESEND_PUBLIC_KEY` *(note: `lib/email/client.ts` reads `RESEND_PUBLIC_KEY`, not `RESEND_API_KEY`)*.
- **Optional fast-launch toggles:** If Azure Speech or OpenAI Realtime are not configured yet, set `FEATURE_PRONUNCIATION=false` and/or `FEATURE_CONVERSATION=false` (`lib/config/features.ts`) to launch immediately with lessons, AI writing grading, and FSRS reviews.

### Step 4 — Seed admin & smoke test
- Sign up with your own email and run `tsx scripts/grant_admin.ts` to unlock `/admin`.
- Complete the smoke test in `docs/RELEASE_CHECKLIST.md` (magic link → `/onboarding` → `/dashboard` → lesson attempt → AI grading → `/reviews`).

### What to skip for initial launch
- **Payments / Stripe:** `FEATURE_PAYMENTS` is off; per-user caps in `lib/limits.ts` already cap spend (£5/user/month, 25 gradings/day, 50 pronunciations/day, 10 conversations/day).
- **Additional B1 chapters:** All 19 sections already have content; expand based on where early users actually place.
- **Sentry / IP rate limiting / external SIEM:** Nice-to-have after the initial cohort, not a beta blocker.

---

## 3. Engineering & Build Quality Audit — 9/10

| Check | Result | Notes |
|---|---|---|
| `npm run build` | ✅ Pass | Next.js 16.2.9 (Turbopack) compiled in 3.4s; TypeScript in 22.9s; all 28 static/dynamic routes built |
| `npm run typecheck` | ✅ Pass | 0 errors |
| `npm run lint` | ✅ Pass | 0 errors |
| `npm run validate` | ✅ Pass | All 41 lessons and 3 scenarios valid |
| `npm run arch-check` | ✅ Pass | 0 dependency violations across 396 modules / 1,075 edges |
| `npm run struct-check` | ✅ Pass | All structural checks passed |
| Unit tests (`vitest`) | ✅ Pass | 31/31 unit test files passed (662 tests); live grader tests require network access to Anthropic |
| API auth coverage | ✅ Pass | All learner API routes wrapped in `withApiAuth` (`app/_lib/withApiAuth.ts`) |
| Store isolation | ✅ Pass | `readState()` limited to static curriculum reads and local non-Supabase fallback |
| Code hygiene | ✅ Pass | Only 1 `console.log` across `app/`, `components/`, `lib/`; 0 placeholder strings in exercise data |

---

## 4. Curriculum & Pedagogy Quality Audit — 7/10 (Solid for Beta)

### Inventory (from `content/nl/data.ts` & `content/nl/scenarios.ts`)
- **Course sections:** 19 (all 19 populated — **0 empty chapters**; note that `ROADMAP.md` is stale and still reports 10 empty B1 chapters)
- **Lessons:** 41
- **Exercises:** 417
- **Language items (SRS):** 47 (+ 26 scenario chunks)
- **Can-do statements:** 13 | **Grammar patterns:** 13 | **Skills:** 51 | **Misconceptions:** 25 | **Placement tasks:** 3
- **Practice Room scenarios:** 3 (`nl.scenario.borrel`, `nl.scenario.huisarts`, `nl.scenario.familie_diner`)

### Coverage by Section

| # | Band | Section ID | Lessons | Exercises | Label |
|---:|---|---|---:|---:|---|
| 01 | Intro | `intro-1-9` | 2 | 20 | Intro Units 1–9 |
| 02 | A1 Review | `a1-10-39` | 5 | 46 | A1 Units 10–39 |
| 03 | A1 Review | `a1-40-69` | 3 | 33 | A1 Units 40–69 |
| 04 | A2 Consolidation | `a2-70-123` | 4 | 44 | A2 Units 70–123 |
| 05 | A2 Consolidation | `a2-b1-bridge` | 3 | 33 | A2–B1 Brug: Verbinding, register en mening |
| 06 | B1 Bridge | `b1-ch-1` | 6 | 66 | B1 Chapter 1: Personal identity and life story |
| 07 | B1 Bridge | `b1-ch-2` | 2 | 19 | B1 Chapter 2: Work, study, and professional routines |
| 08 | B1 Bridge | `b1-ch-3` | 1 | 10 | B1 Chapter 3: Housing, neighbourhoods, and services |
| 09 | B1 Bridge | `b1-ch-4` | 3 | 28 | B1 Chapter 4: Health, wellbeing, and appointments |
| 10 | B1 Bridge | `b1-ch-5` | 1 | 10 | B1 Chapter 5: Travel, transport, and public systems |
| 11 | B1 Bridge | `b1-ch-6` | 1 | 10 | B1 Chapter 6: Education and lifelong learning |
| 12 | B1 Bridge | `b1-ch-7` | 1 | 10 | B1 Chapter 7: Media, news, and digital life |
| 13 | B1 Bridge | `b1-ch-8` | 2 | 19 | B1 Chapter 8: Social relationships and conflict |
| 14 | B1 Bridge | `b1-ch-9` | 1 | 10 | B1 Chapter 9: Opinions, preferences, and arguments |
| 15 | B1 Bridge | `b1-ch-10` | 1 | 10 | B1 Chapter 10: Society, government, and institutions |
| 16 | B1 Bridge | `b1-ch-11` | 1 | 10 | B1 Chapter 11: Money, work rights, and practical administration |
| 17 | B1 Bridge | `b1-ch-12` | 1 | 10 | B1 Chapter 12: Culture, history, and Dutch-speaking regions |
| 18 | B1 Bridge | `b1-ch-13` | 1 | 10 | B1 Chapter 13: Environment, sustainability, and public debate |
| 19 | B1 Bridge | `b1-ch-14` | 1 | 10 | B1 Chapter 14: B1 integration projects |

### Exercise Mode & Scoring Distribution
- **Interaction modes:** `read_write` (275), `speak_response` (90), `tap_sound_match` (6), `matching` (2), `listen_type` (1), unset/non-interactive steps (43).
- **Scoring modes:** `rubric` (257), `variant` (136), `exact` (24).
- **MCQ discipline:** 0/41 lessons exceed the 40% MCQ ceiling; productive retrieval dominates across every band.
- **Conversation steps:** Present in 27/41 lessons.

### Content Gaps & Quality Risks
1. **Listening is the lightest skill:** Only 1 `listen_type` and 6 `tap_sound_match` exercises out of 417 total. Real-world listening comprehension is the biggest pedagogical opportunity.
2. **AI sense-check backlog (`docs/reports/ai-sense-check-2026-06-14.md`, GitHub #12):** 102 findings across 32/35 lessons (0 findings across the 3 scenarios). Recurring patterns worth cleaning up, starting with Intro/A1/A2:
   - `transfer` steps repeating `production` with identical `expectedOutputs`.
   - Narrow keyword `expectedOutputs` on prompts asking for full or multi-line sentences (brittle on `variant`/`exact` steps).
   - Mixed English/Dutch prompt instructions inside several B1 lessons.
   - Non-empty `expectedOutputs` on a few `reflection` steps.
3. **Thin areas (functional, not broken):**
   - B1 Chapters 3, 5–7, and 9–14 have 1 lesson (10 exercises) each.
   - Compact SRS deck (47 `languageItems` + 26 scenario chunks) — B1 learners will work through new cards fairly quickly.
   - Placement has 3 tasks (fast/low-friction, coarse-grained).

---

## 5. Dutch Regional Accents & Real-World Listening Strategy

### API landscape (as of November 2026)
Stock cloud TTS catalogs still mostly split Dutch into **Standard Netherlands (`nl-NL`)** and **Flemish (`nl-BE`)** rather than offering reliable stock voices for *Brabants*, *Limburgs*, *Gronings*, *Amsterdams*, or *Surinaams-Nederlands*.

| Provider | Regional Dutch capability | Best fit |
|---|---|---|
| **Azure Speech** *(already integrated)* | Native `nl-NL` (Fenna, Maarten, Colette) and `nl-BE` (Dena, Arnaud). | Immediate, near-free Netherlands vs. Flanders toggle; keeps SSML/IPA phoneme playback intact. |
| **ElevenLabs** (`eleven_multilingual_v2`) | Community Dutch/Flemish Voice Library + Instant/Professional Voice Cloning from 1–2 min native samples. | Best TTS option for genuine sub-regional cadence (*Brabants*, *Limburgs*, *Antwerps*, etc.). Keep clips <800 chars to avoid accent drift; higher per-char cost. |
| **OpenAI `gpt-4o-mini-tts`** *(key already in repo)* | Natural-language `instructions` field for style/accent steering. | Easy to A/B test conversational cadence and broad NL vs. Flemish feel; inconsistent on thick micro-dialects. |
| **Google Gemini TTS** | Prompt-steerable style/pace + expanded regional voice set (`nl-NL` / `nl-BE`). | Strong conversational rhythm; similar micro-dialect limits to OpenAI unless using custom voice design. |
| **Cartesia (Sonic)** | Sub-100 ms streaming Dutch voices. | Ultra-low-latency live voice agents; not stronger than ElevenLabs/Azure for regional dialect fidelity. |

### Pre-generated scenarios vs. live speech
For high-value real-world listening drills (e.g. two Brabant speakers on a plane, a Surinamese-Dutch speaker on a phone line, a strong Flemish accent on a supermarket tannoy, busy market/office chatter), **pre-generated and cached audio is strongly preferable to live TTS**:
- **Accent QA:** Re-roll takes offline and verify the accent doesn't drift to standard ABN before learners hear it.
- **Acoustic realism:** Run clean tracks through `ffmpeg` (or Web Audio API client-side) for phone bandpass (300–3400 Hz), tannoy reverb, or busy café/market/plane ambient beds at controlled SNR. Keeping clean + noisy variants enables a *"Replay clearly"* scaffold.
- **Cost:** Static `.mp3`/`.opus` files in Supabase Storage / CDN cost effectively £0 per replay (preserving the £5/user/month cap).
- **Native speaker shortcut:** For thick regional/ethnolect varieties (*Surinaams-Nederlands*, *West-Vlaams*, *Brabants*), commissioning 3–4 native speakers to record 20–30 short clips is often cheaper and more authentic than fighting TTS prompts — and with consent, doubles as voice-cloning reference audio.

---

## 6. Recommended Priority Order

1. **Launch blockers (now):** Fix `/legal/*` routes + legal doc placeholders, exempt `/legal/` and `/api/cron/` in `proxy.ts`, guard `CRON_SECRET`, configure Supabase Custom SMTP + Vercel env vars, and open private beta via `/c/private-beta`.
2. **First-run polish (week 1 post-launch):** Triage the Intro/A1/A2 findings from `docs/reports/ai-sense-check-2026-06-14.md` and update `ROADMAP.md` to reflect that all 19 sections are populated.
3. **Listening & regional accents (next feature wave):** Add `nl-BE` voices to Azure TTS and introduce a small set of pre-generated, acoustically realistic listening scenarios (phone, tannoy, café/market, regional speakers).
4. **Curriculum depth:** Expand the 1-lesson B1 chapters and `languageItems` pool based on where early learners actually place and stall.
