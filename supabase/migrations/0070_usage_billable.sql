-- A10.1: Usage events and billable usage tables.
-- usage_events is the analytics event log (A13 will populate this further).
-- billable_usage tracks one row per external provider API call with a cost estimate.

-- ── usage_events ─────────────────────────────────────────────────────────────

create table if not exists usage_events (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid references profiles(id) on delete set null,
  organisation_id uuid references organisations(id) on delete set null,
  cohort_id       uuid references cohorts(id) on delete set null,
  event_name      text not null,
  context         jsonb not null default '{}',
  metadata        jsonb not null default '{}',
  occurred_at     timestamptz not null default now()
);

create index on usage_events (user_id, occurred_at);
create index on usage_events (cohort_id, occurred_at);

alter table usage_events enable row level security;

create policy "usage_events: own read"
  on usage_events for select
  using (user_id = auth.uid());

create policy "usage_events: org admin read"
  on usage_events for select
  using (
    organisation_id is not null and
    exists (
      select 1 from organisation_memberships om
      where om.organisation_id = usage_events.organisation_id
        and om.user_id = auth.uid()
        and om.role in ('owner', 'admin')
        and om.status = 'active'
    )
  );

-- Service role inserts only (capability layer uses service client).
create policy "usage_events: service insert"
  on usage_events for insert
  with check (true);

-- ── billable_usage ────────────────────────────────────────────────────────────

create table if not exists billable_usage (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid references profiles(id) on delete set null,
  organisation_id   uuid references organisations(id) on delete set null,
  cohort_id         uuid references cohorts(id) on delete set null,
  service           text not null check (service in ('anthropic', 'azure', 'openai')),
  model             text,
  operation         text not null,
  input_units       int,
  output_units      int,
  cost_estimate_gbp numeric(10, 6) not null default 0,
  occurred_at       timestamptz not null default now(),
  related_table     text,
  related_id        uuid
);

create index on billable_usage (user_id, occurred_at);
create index on billable_usage (cohort_id, occurred_at);
create index on billable_usage (service, occurred_at);

alter table billable_usage enable row level security;

create policy "billable_usage: own read"
  on billable_usage for select
  using (user_id = auth.uid());

create policy "billable_usage: org admin read"
  on billable_usage for select
  using (
    organisation_id is not null and
    exists (
      select 1 from organisation_memberships om
      where om.organisation_id = billable_usage.organisation_id
        and om.user_id = auth.uid()
        and om.role in ('owner', 'admin')
        and om.status = 'active'
    )
  );

create policy "billable_usage: service insert"
  on billable_usage for insert
  with check (true);
