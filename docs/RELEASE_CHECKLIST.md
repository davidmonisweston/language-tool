# Release Checklist

Run through this checklist before every production deploy — especially before a partner pilot launch.

---

## 1. Pre-deploy: branch quality

- [ ] CI is green (`check` and `audit` jobs)
- [ ] `npm run check` passes locally (typecheck, lint, validate, arch-check, struct-check, tests)
- [ ] All pending Supabase migrations applied on staging first
- [ ] Staging smoke test passed (section 3 below)

---

## 2. Environment variables

Verify that these are set correctly in the target environment (Vercel / VPS):

| Variable | Required | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | ✅ | Production project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ✅ | Public anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | ✅ | **Never expose to client** |
| `ANTHROPIC_API_KEY` | ✅ | |
| `AZURE_SPEECH_KEY` | ✅ for audio | Required for pronunciation + TTS |
| `AZURE_SPEECH_REGION` | ✅ for audio | |
| `OPENAI_API_KEY` | ✅ for conversation | |
| `CRON_SECRET` | ✅ | Protects /api/cron/* |
| `USE_SUPABASE_STORE` | `true` | Set to `true` in production |
| `FEATURE_PRONUNCIATION` | optional | Defaults to `true`; set `false` to disable |
| `FEATURE_CONVERSATION` | optional | Defaults to `true`; set `false` to disable |

---

## 3. Smoke tests (perform on staging before prod)

### Auth
- [ ] Sign up with a new email → magic link arrives → account created
- [ ] Sign in with existing email → lands on dashboard
- [ ] Unauthenticated visit to `/dashboard` → redirects to `/sign-in`

### Onboarding
- [ ] New user is redirected to `/onboarding` on first sign-in
- [ ] Required consents enforced (cannot submit without terms/privacy/ai_processing)
- [ ] Redirects to `/dashboard` after successful consent

### Lesson path
- [ ] Start a lesson from the dashboard
- [ ] Submit a writing exercise → AI feedback appears
- [ ] Submit a pronunciation exercise → assessment appears (requires Azure keys)
- [ ] Complete all steps → lesson marked complete, SRS cards created

### AI grading
- [ ] Correct answer → green score, positive feedback
- [ ] Incorrect answer → error shown, correction note, retry available
- [ ] `ANTHROPIC_API_KEY` removed → route returns learner-safe error (not stack trace)

### Pronunciation
- [ ] Record audio in a quiet environment → score and word-level breakdown appear
- [ ] Audio too long → rejected with learner message
- [ ] Pronunciation disabled (`FEATURE_PRONUNCIATION=false`) → pronunciation UI hidden, lesson continues

### SRS review
- [ ] `/reviews` shows due items
- [ ] Completing a review updates the SRS schedule (check `user_vocab_cards`)

### Analytics events
- [ ] Complete a lesson step → `step_completed` row appears in `usage_events`
- [ ] Submit writing → `writing_submitted` + `ai_feedback_received` rows appear
- [ ] Check `billable_usage` has a row with `latency_ms` populated

### Caps
- [ ] Manually set cap to 0 in `lib/limits.ts` → route returns 429 with `errorCode` and `learnerMessage`
- [ ] Revert cap change

### Partner attribution (if applicable)
- [ ] `/c/<cohort_slug>` shows co-branded page with partner name and logo
- [ ] Referral code `/?ref=<code>` enrols user into the correct cohort

### Support
- [ ] Support email link renders correctly (`DEFAULT_BRAND.supportEmail`)

---

## 4. Database

- [ ] All pending migrations applied (`supabase db push` or `supabase migration up`)
- [ ] `npm run audit-rls` returns clean (all 18 user-data tables pass)
- [ ] `v_rls_audit` view exists and shows no unexpected open policies

---

## 5. Deploy

- [ ] Deploy to production
- [ ] Confirm app loads and auth flow works on production URL
- [ ] Check Vercel / server logs for errors in first 5 minutes
- [ ] Alert Sentry or equivalent is receiving events (if configured)

---

## 6. Post-deploy

- [ ] Notify partners of the new version if API/schema changes affect them
- [ ] Tag the release: `git tag vYYYY-MM-DD && git push origin --tags`
- [ ] Update `docs/runbooks/` if any operational procedure changed
