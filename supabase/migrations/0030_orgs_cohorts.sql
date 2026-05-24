-- A4: Organisations, cohorts, enrolments, attribution, referral codes.

create table if not exists organisations (
  id                    uuid primary key default gen_random_uuid(),
  name                  text not null,
  slug                  text not null unique,
  type                  text not null
                          check (type in ('creator','language_school','employer','university','publisher','expat_platform','internal')),
  status                text not null default 'active'
                          check (status in ('prospect','pilot','active','paused','archived')),
  primary_contact_name  text,
  primary_contact_email text,
  website_url           text,
  country_code          text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create table if not exists organisation_configs (
  organisation_id     uuid primary key references organisations(id) on delete cascade,
  display_name        text not null,
  logo_url            text,
  primary_color       text,
  custom_welcome_text text,
  default_language_id text not null default 'nl' references languages(id),
  feature_flags       jsonb not null default '{}',
  settings            jsonb not null default '{}'
);

create table if not exists organisation_memberships (
  id              uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references organisations(id) on delete cascade,
  user_id         uuid not null references profiles(id) on delete cascade,
  role            text not null
                    check (role in ('owner','admin','teacher','coach','analyst','learner')),
  status          text not null default 'active'
                    check (status in ('invited','active','suspended','removed')),
  invited_by      uuid references profiles(id),
  joined_at       timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  unique(organisation_id, user_id)
);

create table if not exists cohorts (
  id                      uuid primary key default gen_random_uuid(),
  organisation_id         uuid not null references organisations(id) on delete cascade,
  name                    text not null,
  slug                    text not null,
  type                    text not null
                            check (type in ('private_beta','creator_pilot','class','community','employer_group','school_course')),
  language_id             text not null default 'nl' references languages(id),
  status                  text not null default 'active'
                            check (status in ('draft','active','completed','archived')),
  starts_at               timestamptz,
  ends_at                 timestamptz,
  max_learners            int,
  default_course_track_id uuid,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  unique(organisation_id, slug)
);

create table if not exists cohort_enrolments (
  id           uuid primary key default gen_random_uuid(),
  cohort_id    uuid not null references cohorts(id) on delete cascade,
  user_id      uuid not null references profiles(id) on delete cascade,
  role         text not null default 'learner'
                 check (role in ('learner','teacher','assistant','observer')),
  status       text not null default 'active'
                 check (status in ('invited','active','completed','withdrawn')),
  source       text
                 check (source in ('invite_link','coupon','manual','import','self_signup')),
  enrolled_at  timestamptz not null default now(),
  completed_at timestamptz,
  unique(cohort_id, user_id)
);

create table if not exists referral_codes (
  id               uuid primary key default gen_random_uuid(),
  code             text not null unique,
  organisation_id  uuid references organisations(id),
  cohort_id        uuid references cohorts(id),
  campaign_name    text,
  discount_type    text,
  discount_value   numeric,
  starts_at        timestamptz,
  expires_at       timestamptz,
  max_redemptions  int,
  created_at       timestamptz not null default now()
);

create table if not exists user_attributions (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid references profiles(id) on delete cascade,
  organisation_id   uuid references organisations(id),
  cohort_id         uuid references cohorts(id),
  referral_code_id  uuid references referral_codes(id),
  utm_source        text,
  utm_medium        text,
  utm_campaign      text,
  landing_page      text,
  first_seen_at     timestamptz not null default now()
);

-- ── RLS ──────────────────────────────────────────────────────────────────────

alter table organisations          enable row level security;
alter table organisation_configs   enable row level security;
alter table organisation_memberships enable row level security;
alter table cohorts                enable row level security;
alter table cohort_enrolments      enable row level security;
alter table referral_codes         enable row level security;
alter table user_attributions      enable row level security;

-- organisations: members can read; owner/admin can update
create policy "orgs_select_members"
  on organisations for select
  using (
    exists (
      select 1 from organisation_memberships m
      where m.organisation_id = organisations.id
        and m.user_id = auth.uid()
        and m.status = 'active'
    )
  );

create policy "orgs_update_admins"
  on organisations for update
  using (
    exists (
      select 1 from organisation_memberships m
      where m.organisation_id = organisations.id
        and m.user_id = auth.uid()
        and m.role in ('owner','admin')
        and m.status = 'active'
    )
  );

-- organisation_configs: same access as organisations
create policy "org_configs_select_members"
  on organisation_configs for select
  using (
    exists (
      select 1 from organisation_memberships m
      where m.organisation_id = organisation_configs.organisation_id
        and m.user_id = auth.uid()
        and m.status = 'active'
    )
  );

-- organisation_memberships: members see their own row
create policy "memberships_select_own"
  on organisation_memberships for select
  using (auth.uid() = user_id);

-- cohorts: members of the parent org can read
create policy "cohorts_select_members"
  on cohorts for select
  using (
    exists (
      select 1 from organisation_memberships m
      where m.organisation_id = cohorts.organisation_id
        and m.user_id = auth.uid()
        and m.status = 'active'
    )
  );

-- cohort_enrolments: learner reads own; teachers/admins of cohort's org read all
create policy "enrolments_select_own"
  on cohort_enrolments for select
  using (auth.uid() = user_id);

create policy "enrolments_select_org_admin"
  on cohort_enrolments for select
  using (
    exists (
      select 1
      from cohorts c
      join organisation_memberships m on m.organisation_id = c.organisation_id
      where c.id = cohort_enrolments.cohort_id
        and m.user_id = auth.uid()
        and m.role in ('owner','admin','teacher')
        and m.status = 'active'
    )
  );

-- referral_codes: org members can read codes for their org
create policy "referral_codes_select_members"
  on referral_codes for select
  using (
    organisation_id is null
    or exists (
      select 1 from organisation_memberships m
      where m.organisation_id = referral_codes.organisation_id
        and m.user_id = auth.uid()
        and m.status = 'active'
    )
  );

-- user_attributions: user reads own
create policy "attributions_select_own"
  on user_attributions for select
  using (auth.uid() = user_id);

-- ── Extend signup trigger to auto-enrol in Private Beta cohort ───────────────
-- We replace the function body again; cohorts table now exists.
-- The cohort UUID is looked up dynamically so this is safe across envs.
create or replace function public.handle_new_user()
  returns trigger
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  v_default_cohort_id uuid;
begin
  -- profiles row
  insert into public.profiles (id, email)
  values (new.id, new.email)
  on conflict (id) do nothing;

  -- default learner language profile
  insert into public.learner_language_profiles (user_id, language_id, current_band)
  values (new.id, 'nl', 'intro')
  on conflict (user_id, language_id) do nothing;

  -- auto-enrol in the internal Private Beta cohort (if it exists)
  select id into v_default_cohort_id
  from public.cohorts
  where slug = 'private-beta' and status = 'active'
  limit 1;

  if v_default_cohort_id is not null then
    insert into public.cohort_enrolments (cohort_id, user_id, role, status, source)
    values (v_default_cohort_id, new.id, 'learner', 'active', 'self_signup')
    on conflict (cohort_id, user_id) do nothing;
  end if;

  return new;
end;
$$;
