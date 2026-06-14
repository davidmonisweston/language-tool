-- Platform-staff allowlist for the GLOBAL /admin dashboard.
--
-- /admin shows cross-tenant stats (every org's learners, costs, cohorts), so it
-- must be restricted to platform staff — NOT to any organisation owner/admin.
-- Previously checkIsAdmin() treated any org owner/admin as an admin, which let a
-- partner-org admin read every other org's learner PII (a cross-tenant breach).
--
-- A dedicated table (not a profiles column) so a user CANNOT self-escalate by
-- updating their own profile row via the public anon key: there are NO
-- user-facing RLS policies here, so only the service role can read or write it.

create table if not exists platform_admins (
  user_id    uuid primary key references profiles(id) on delete cascade,
  granted_at timestamptz not null default now()
);

-- RLS on with NO policies => denies all anon/authenticated access; the
-- service-role client (used only by server code) bypasses RLS.
alter table platform_admins enable row level security;

-- Grants are explicit (Supabase does not auto-grant in production). Deliberately
-- service_role only — authenticated/anon get nothing.
grant select, insert, update, delete on public.platform_admins to service_role;

-- Seed the initial platform admin(s) so /admin remains accessible after deploy.
insert into platform_admins (user_id)
  select id from profiles where email in (
    'davidaweston@gmail.com',                 -- primary admin login
    'david.weston@purposefulventures.org'     -- secondary
  )
  on conflict (user_id) do nothing;
