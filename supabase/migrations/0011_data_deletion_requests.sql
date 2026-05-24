-- A2.3: data deletion requests (preview of A11 privacy schema).
-- Full privacy tables (user_consents, audit_logs) are added in 0080_privacy.sql.

create table if not exists data_deletion_requests (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references profiles(id) on delete cascade,
  status       text not null default 'requested'
                 check (status in ('requested', 'processing', 'completed', 'rejected')),
  requested_at timestamptz not null default now(),
  completed_at timestamptz
);

alter table data_deletion_requests enable row level security;

-- Users can see their own requests; only service role can create/update them.
create policy "deletion_requests_select_own"
  on data_deletion_requests for select
  using (auth.uid() = user_id);
