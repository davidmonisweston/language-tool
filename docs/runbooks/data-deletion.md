# Runbook: User Data Deletion

## Overview

When a user clicks "Delete my data" in Settings, a row is inserted into `data_deletion_requests` with `status = 'requested'`. This runbook describes how an operator processes that request.

## Trigger

A user submits a deletion request via `/settings`. The row is visible in the Supabase dashboard under `data_deletion_requests` with `status = 'requested'`.

## Steps

1. **Find the request**
   ```sql
   select r.id, r.user_id, r.status, r.requested_at, p.email
   from data_deletion_requests r
   join profiles p on p.id = r.user_id
   where r.status = 'requested'
   order by r.requested_at;
   ```

2. **Mark as processing** (prevents duplicate processing)
   ```sql
   update data_deletion_requests
   set status = 'processing'
   where id = '<request-id>';
   ```

3. **Delete user data** — the cascade chain handles most tables automatically via `on delete cascade` on `profiles`. Delete the auth user via the Supabase dashboard or Management API:
   - Dashboard: Authentication → Users → find by email → Delete user
   - Or via Management API / Supabase admin SDK with service role

4. **Mark as completed** (or rejected if the user no longer exists)
   ```sql
   update data_deletion_requests
   set status = 'completed', completed_at = now()
   where id = '<request-id>';
   ```

## Full deletion order (A11 — explicit cascade)

The `on delete cascade` on `profiles` handles most rows automatically. Run this
order only if cascade is insufficient or for partial anonymisation:

```sql
-- Replace <user_id> with the actual UUID.

-- 1. Pronunciation / speaking
delete from pronunciation_assessments
where speaking_attempt_id in (
  select id from speaking_attempts where user_id = '<user_id>'
);
delete from speaking_attempts where user_id = '<user_id>';

-- 2. AI feedback / writing
delete from ai_feedback
where writing_submission_id in (
  select id from writing_submissions where user_id = '<user_id>'
);
delete from writing_submissions where user_id = '<user_id>';

-- 3. Attempts
delete from step_attempts where user_id = '<user_id>';
delete from lesson_attempts where user_id = '<user_id>';

-- 4. Vocab
delete from user_vocab_cards where user_id = '<user_id>';  -- logs cascade

-- 5. Conversations
delete from conversation_turns
where conversation_session_id in (
  select id from conversation_sessions where user_id = '<user_id>'
);
delete from conversation_sessions where user_id = '<user_id>';

-- 6. Usage / billing
delete from billable_usage where user_id = '<user_id>';
delete from usage_events where user_id = '<user_id>';

-- 7. Consents + enrolments
delete from user_consents where user_id = '<user_id>';
delete from cohort_enrolments where user_id = '<user_id>';
delete from user_attributions where user_id = '<user_id>';

-- 8. Anonymise profile (keep row to preserve audit_log actor references)
update profiles set
  email        = 'deleted-' || id || '@deleted.invalid',
  display_name = null,
  deleted_at   = now()
where id = '<user_id>';
```

## Audio storage purge

After deleting speaking_attempts rows, remove audio from Supabase Storage:

```bash
supabase storage rm audio-attempts/<user_id>/ --recursive
```

The nightly cron (`/api/cron/purge-audio`) also handles this automatically for
attempts >30 days old where the user has not granted research consent.

## Audit log entry

```sql
insert into audit_logs (actor_role, action, table_name, row_id, new_values)
values (
  'admin',
  'user_data_deleted',
  'profiles',
  '<user_id>',
  jsonb_build_object('deletion_request_id', '<request_id>', 'completed_at', now())
);
```

## Smoke test (against `dpl-local`)

```bash
psql $LOCAL_DATABASE_URL <<'SQL'
begin;
-- Insert a test user and run all deletion queries in a transaction, then rollback.
-- If no errors, the runbook SQL is valid against the current schema.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-test00000001', 'runbook-test@deleted.invalid');
insert into profiles (id, email) values ('00000000-0000-0000-0000-test00000001', 'runbook-test@deleted.invalid');
-- ... run deletion steps above ...
rollback;
SQL
```

## SLA

Process requests within 30 days of `requested_at` (per GDPR Article 12(3)).

## Escalation

If the deletion cannot be completed (e.g. active subscription, unpaid invoice), set `status = 'rejected'` and contact the user at their registered email to explain the reason and next steps.
