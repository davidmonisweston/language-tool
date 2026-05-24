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

## SLA

Process requests within 30 days of `requested_at` (per GDPR Article 12(3)).

## Escalation

If the deletion cannot be completed (e.g. active subscription, unpaid invoice), set `status = 'rejected'` and contact the user at their registered email to explain the reason and next steps.
