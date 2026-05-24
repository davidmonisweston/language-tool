-- A11.1: Privacy, consent, and audit tables.
-- Also adds audio_storage_path to speaking_attempts for A11.3 (audio purge).

-- ── user_consents ─────────────────────────────────────────────────────────────

create table if not exists user_consents (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references profiles(id) on delete cascade,
  consent_type    text not null
                    check (consent_type in ('terms', 'privacy', 'ai_processing', 'speech_processing', 'marketing', 'research')),
  version         int not null,
  granted         boolean not null,
  granted_at      timestamptz not null default now(),
  revoked_at      timestamptz,
  ip_address      text,
  user_agent      text,
  unique(user_id, consent_type)
);

alter table user_consents enable row level security;

create policy "user_consents: own read"
  on user_consents for select
  using (auth.uid() = user_id);

create policy "user_consents: service insert/update"
  on user_consents for all
  with check (true);

-- ── data_deletion_requests (extend A2.3) ─────────────────────────────────────

alter table data_deletion_requests
  add column if not exists reason          text,
  add column if not exists rejection_reason text,
  add column if not exists processed_by    uuid references profiles(id),
  add column if not exists notes           text;

-- ── audit_logs ────────────────────────────────────────────────────────────────
-- Service-role only. No direct user access.

create table if not exists audit_logs (
  id          uuid primary key default gen_random_uuid(),
  actor_id    uuid references profiles(id) on delete set null,
  actor_role  text,
  action      text not null,
  table_name  text,
  row_id      uuid,
  old_values  jsonb,
  new_values  jsonb,
  ip_address  text,
  occurred_at timestamptz not null default now()
);

alter table audit_logs enable row level security;

-- No select policy — only service role can read or write audit_logs.
create policy "audit_logs: service only"
  on audit_logs for all
  using (false)
  with check (true);

-- ── speaking_attempts: add audio_storage_path for A11.3 purge ─────────────────

alter table speaking_attempts
  add column if not exists audio_storage_path text;
