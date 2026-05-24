-- A3: Languages, locales, and learner language profiles.

create table if not exists languages (
  id               text primary key,       -- e.g. 'nl'
  name             text not null,          -- e.g. 'Dutch'
  default_locale   text not null,          -- e.g. 'nl-NL'
  cefr_supported   boolean not null default true,
  is_active        boolean not null default true
);

create table if not exists language_locales (
  id                          uuid primary key default gen_random_uuid(),
  language_id                 text not null references languages(id) on delete cascade,
  locale                      text not null,          -- e.g. 'nl-NL'
  label                       text not null,          -- e.g. 'Dutch (Netherlands)'
  default_tts_voice_male      text,                   -- e.g. 'nl-NL-MaartenNeural'
  default_tts_voice_female    text,                   -- e.g. 'nl-NL-FennaNeural'
  azure_pronunciation_locale  text,                   -- may differ from locale
  is_default                  boolean not null default false,
  unique(language_id, locale)
);

create table if not exists learner_language_profiles (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references profiles(id) on delete cascade,
  language_id           text not null references languages(id),
  current_band          text not null default 'intro'
                          check (current_band in ('intro', 'a1_review', 'a2_consolidation', 'b1_bridge')),
  self_assessed_level   text,
  target_level          text,
  goal                  text,
  active_course_track_id uuid,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique(user_id, language_id)
);

alter table languages               enable row level security;
alter table language_locales        enable row level security;
alter table learner_language_profiles enable row level security;

-- languages and language_locales are reference data — any authenticated user may read
create policy "languages_select_authenticated"
  on languages for select
  using (auth.uid() is not null);

create policy "language_locales_select_authenticated"
  on language_locales for select
  using (auth.uid() is not null);

-- learner_language_profiles: own rows only
create policy "llp_select_own"
  on learner_language_profiles for select
  using (auth.uid() = user_id);

create policy "llp_insert_own"
  on learner_language_profiles for insert
  with check (auth.uid() = user_id);

create policy "llp_update_own"
  on learner_language_profiles for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Extend signup trigger to also create default learner language profile.
-- Replaces the function defined in 0010_auth_profiles.sql.
create or replace function public.handle_new_user()
  returns trigger
  language plpgsql
  security definer
  set search_path = public
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email)
  on conflict (id) do nothing;

  insert into public.learner_language_profiles (user_id, language_id, current_band)
  values (new.id, 'nl', 'intro')
  on conflict (user_id, language_id) do nothing;

  return new;
end;
$$;
