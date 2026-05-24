# Data Retention Policy

## Summary

| Data type | Retention | Basis |
|---|---|---|
| Profiles and learning state | Until deletion request | Contract / legitimate interest |
| Writing submissions + AI feedback | Until deletion request | Contract |
| Pronunciation audio | 30 days (extended if research consent) | Minimal collection |
| Speaking attempt metadata | Until deletion request | Legitimate interest |
| Usage events | 12 months rolling | Analytics |
| Billable usage | 24 months | Financial records |
| Audit logs | 7 years | Legal obligation |
| Consents | Duration of account | Legal compliance |

---

## Pronunciation audio (30-day purge)

Audio recordings are stored in Supabase Storage under the `audio-attempts` bucket.

The cron job at `/api/cron/purge-audio` runs daily at 03:00 UTC and deletes audio for attempts older than 30 days, **except** for users who gave research consent (`speech_processing` consent type).

Vercel cron configuration in `vercel.json`:
```json
{ "crons": [{ "path": "/api/cron/purge-audio", "schedule": "0 3 * * *" }] }
```

See `docs/runbooks/data-deletion.md` for the manual deletion runbook.

---

## Account deletion

Learners can request account deletion from `/settings`. The request creates a row in `data_deletion_requests`. Deletion is executed manually by an operator following `docs/runbooks/data-deletion.md`.

Deletion order (to avoid FK violations):
1. `audit_logs`
2. `ai_feedback`
3. `writing_submissions`
4. `pronunciation_assessments`
5. `speaking_attempts`
6. `step_attempts`
7. `billable_usage`
8. `usage_events`
9. `user_vocab_cards`
10. `lesson_attempts`
11. `user_consents`
12. `cohort_enrolments`
13. `data_deletion_requests`
14. `profiles`
15. `auth.users` (via Supabase Admin API)

Audio bucket: `delete from storage.objects where bucket_id='audio-attempts' and metadata->>'user_id'='<uuid>'`

---

## Cross-border transfers

All data is processed within the EU (Supabase EU region). Anthropic and Azure process query text and audio respectively — see their DPAs for transfer mechanisms.

For B2B pilots, use `docs/legal/dpa-template.md` as the starting point.
