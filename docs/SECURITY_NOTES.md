# Security Notes

## Threat model

This app is a B2C/B2B language learning service. The primary threats are:
- **Unauthorised data access:** learner data accessed by other learners or unauthenticated users
- **Cost abuse:** unauthenticated or multi-account abuse of paid AI provider calls
- **Injection:** malicious learner input reaching provider prompts or database queries

---

## Row Level Security (RLS)

Every table containing learner data has RLS enabled. The `v_rls_audit` view reports the RLS status of all public tables — run `npm run audit-rls` to verify no table is open.

Policies:
- **Own-read:** learners can only read their own rows
- **Org-admin-read:** org admins can read rows belonging to their cohorts
- **Service-insert:** only the service role key can insert (no learner-direct writes)

No client-side code has access to the service role key. It is used only in `lib/store.ts`, `lib/auth/*`, `lib/languages.ts`, `lib/config/brand.server.ts`, `lib/config/features.server.ts`, and `scripts/`.

---

## Authentication

- Supabase Auth with magic links (email OTP). No passwords stored.
- Session tokens are in httpOnly cookies managed by `@supabase/ssr`.
- The middleware refreshes sessions on every request (prevents stale tokens).
- Auth state is never stored in localStorage or sessionStorage.

---

## Provider API keys

- All Anthropic / Azure / OpenAI calls happen in server-side route handlers.
- No provider API keys are exposed to the browser (`NEXT_PUBLIC_*` vars contain only Supabase anon key and URL, which are safe to expose).
- Provider calls for unauthenticated users are allowed (lesson grading), but are capped.

---

## Input validation

- Writing submissions: `WRITING_MAX_CHARS = 2,000` (enforced server-side in `app/api/lessons/[sessionId]/attempt/route.ts`)
- Audio base64: `AUDIO_MAX_BASE64_BYTES = 3,500,000` (~2.6 MB raw audio)
- TTS text: 200 characters max
- Phoneme IPA input: 16 characters max
- Conversation history: `CONVERSATION_MAX_TURNS = 20`

All inputs are validated before any external call. Prompt injection risk is mitigated by structured tool-use prompts that include rubric constraints.

---

## Secrets management

- Secrets live in `.env.local` (gitignored) locally and in Vercel / server environment variables in production.
- `.env.example` lists all required variables without values.
- The pre-commit hook runs the full check suite; secret scanning can be added to CI (see `docs/runbooks/secret-scan.md`).
- The `CRON_SECRET` environment variable gates all cron endpoints.

---

## GDPR and data minimisation

- Consent is captured at onboarding before any AI processing begins.
- Pronunciation audio is deleted after 30 days (unless research consent given).
- `data_deletion_requests` triggers a manual deletion process (see `docs/runbooks/data-deletion.md`).
- No PII is logged to provider call logs (user content is stripped before logging).

---

## Known limitations (as of private beta)

- No IP-based rate limiting (relies on user-level caps only)
- No CAPTCHA on sign-up (magic link flow reduces bot risk)
- Audit logs are insert-only (no update/delete policy) but not yet shipped to an external SIEM
- Sentry error tracking is scaffolded but not yet wired to a live DSN
