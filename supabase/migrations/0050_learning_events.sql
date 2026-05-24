-- A6.1: Learning events — lesson attempts, step attempts, writing, AI feedback,
-- speaking, pronunciation, conversation sessions and turns.

create table if not exists lesson_attempts (
  id                          uuid primary key default gen_random_uuid(),
  user_id                     uuid not null references profiles(id) on delete cascade,
  learner_language_profile_id uuid references learner_language_profiles(id),
  language_id                 text not null default 'nl' references languages(id),
  organisation_id             uuid references organisations(id),
  cohort_id                   uuid references cohorts(id),
  lesson_id                   text not null,
  lesson_version              int not null default 1,
  status                      text not null default 'started'
                                check (status in ('started','completed','abandoned')),
  total_score                 numeric,
  started_at                  timestamptz not null default now(),
  completed_at                timestamptz,
  metadata                    jsonb not null default '{}'
);

create table if not exists step_attempts (
  id                uuid primary key default gen_random_uuid(),
  lesson_attempt_id uuid not null references lesson_attempts(id) on delete cascade,
  user_id           uuid not null,
  step_id           text not null,
  step_type         text not null,
  attempt_number    int not null default 1,
  prompt_hash       text,
  user_response     text,
  deterministic_score numeric,
  is_correct        boolean,
  feedback_summary  text,
  created_at        timestamptz not null default now(),
  completed_at      timestamptz
);

create table if not exists writing_submissions (
  id               uuid primary key default gen_random_uuid(),
  step_attempt_id  uuid not null references step_attempts(id) on delete cascade,
  user_id          uuid not null,
  language_id      text not null default 'nl',
  prompt           text not null,
  submission_text  text not null,
  rubric_id        text,
  rubric_version   int,
  cefr_target      text,
  created_at       timestamptz not null default now()
);

create table if not exists ai_feedback (
  id                    uuid primary key default gen_random_uuid(),
  writing_submission_id uuid not null references writing_submissions(id) on delete cascade,
  provider              text not null default 'anthropic',
  model                 text not null,
  prompt_version        text,
  rubric_id             text,
  rubric_version        int,
  score                 numeric,
  cefr_estimate         text,
  feedback_json         jsonb not null default '{}',
  feedback_text         text,
  input_tokens          int,
  output_tokens         int,
  cost_estimate_gbp     numeric,
  created_at            timestamptz not null default now()
);

create table if not exists speaking_attempts (
  id                     uuid primary key default gen_random_uuid(),
  step_attempt_id        uuid not null references step_attempts(id) on delete cascade,
  user_id                uuid not null,
  language_id            text not null default 'nl',
  prompt_text            text not null,
  expected_text          text,
  audio_storage_path     text,
  audio_retention_policy text not null default 'delete_after_30_days',
  created_at             timestamptz not null default now()
);

create table if not exists pronunciation_assessments (
  id                  uuid primary key default gen_random_uuid(),
  speaking_attempt_id uuid not null references speaking_attempts(id) on delete cascade,
  provider            text not null default 'azure',
  locale              text not null,
  overall_accuracy    numeric,
  fluency_score       numeric,
  completeness_score  numeric,
  prosody_score       numeric,
  word_scores         jsonb,
  phoneme_scores      jsonb,
  raw_provider_json   jsonb,
  cost_estimate_gbp   numeric,
  created_at          timestamptz not null default now()
);

create table if not exists conversation_sessions (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references profiles(id) on delete cascade,
  language_id      text not null default 'nl' references languages(id),
  organisation_id  uuid references organisations(id),
  cohort_id        uuid references cohorts(id),
  scenario_id      text not null,
  lesson_id        text,
  model            text,
  prompt_version   text,
  status           text not null default 'active'
                     check (status in ('active','completed','abandoned')),
  started_at       timestamptz not null default now(),
  ended_at         timestamptz
);

create table if not exists conversation_turns (
  id                      uuid primary key default gen_random_uuid(),
  conversation_session_id uuid not null references conversation_sessions(id) on delete cascade,
  turn_index              int not null,
  speaker                 text not null check (speaker in ('user','assistant')),
  text                    text not null,
  feedback_json           jsonb,
  input_tokens            int,
  output_tokens           int,
  cost_estimate_gbp       numeric,
  created_at              timestamptz not null default now()
);

-- ── Indexes ───────────────────────────────────────────────────────────────────

create index if not exists lesson_attempts_user_created   on lesson_attempts(user_id, started_at desc);
create index if not exists lesson_attempts_lesson         on lesson_attempts(lesson_id, lesson_version);
create index if not exists lesson_attempts_cohort         on lesson_attempts(cohort_id, started_at desc);
create index if not exists step_attempts_lesson_attempt   on step_attempts(lesson_attempt_id);
create index if not exists writing_submissions_step       on writing_submissions(step_attempt_id);
create index if not exists ai_feedback_submission         on ai_feedback(writing_submission_id);
create index if not exists speaking_attempts_step         on speaking_attempts(step_attempt_id);
create index if not exists conversation_sessions_user     on conversation_sessions(user_id, started_at desc);
create index if not exists conversation_turns_session     on conversation_turns(conversation_session_id, turn_index);

-- ── RLS ───────────────────────────────────────────────────────────────────────

alter table lesson_attempts          enable row level security;
alter table step_attempts            enable row level security;
alter table writing_submissions      enable row level security;
alter table ai_feedback              enable row level security;
alter table speaking_attempts        enable row level security;
alter table pronunciation_assessments enable row level security;
alter table conversation_sessions    enable row level security;
alter table conversation_turns       enable row level security;

-- learner reads/inserts own rows
create policy "lesson_attempts_own"
  on lesson_attempts for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "step_attempts_own"
  on step_attempts for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "writing_submissions_own"
  on writing_submissions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "ai_feedback_own"
  on ai_feedback for select
  using (
    exists (
      select 1 from writing_submissions ws
      where ws.id = ai_feedback.writing_submission_id
        and ws.user_id = auth.uid()
    )
  );

create policy "speaking_attempts_own"
  on speaking_attempts for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "pronunciation_assessments_own"
  on pronunciation_assessments for select
  using (
    exists (
      select 1 from speaking_attempts sa
      where sa.id = pronunciation_assessments.speaking_attempt_id
        and sa.user_id = auth.uid()
    )
  );

create policy "conversation_sessions_own"
  on conversation_sessions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "conversation_turns_own"
  on conversation_turns for select
  using (
    exists (
      select 1 from conversation_sessions cs
      where cs.id = conversation_turns.conversation_session_id
        and cs.user_id = auth.uid()
    )
  );
