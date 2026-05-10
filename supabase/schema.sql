create table if not exists users (
  id uuid primary key,
  email text not null unique,
  current_band text not null,
  goal text,
  self_rated_cefr text,
  duolingo_status text,
  lesson_length text,
  skill_focus text[] default '{}',
  override_b1 boolean default false
);

create table if not exists course_sections (
  id text primary key,
  phase text not null,
  label text not null,
  cefr_band text not null,
  ordering integer not null,
  prerequisite_band text
);

create table if not exists lessons (
  id text primary key,
  section_id text not null references course_sections(id),
  title text not null,
  cefr_band text not null,
  target_skills text[] default '{}',
  prerequisite_tags text[] default '{}',
  published boolean default false,
  chapter_label text not null,
  item_ids text[] default '{}',
  grammar_pattern_ids text[] default '{}',
  exercise_ids text[] default '{}',
  stretch_preview boolean default false
);

create table if not exists language_items (
  id text primary key,
  text_nl text not null,
  translation_en text not null,
  lemma text not null,
  pos text not null,
  cefr text not null,
  source text not null,
  tags text[] default '{}',
  introduced_at text not null,
  audio_url text,
  notes text not null,
  pronunciation_tags text[] default '{}'
);

create table if not exists grammar_patterns (
  id text primary key,
  pattern text not null,
  explanation text not null,
  prerequisite_ids text[] default '{}'
);

create table if not exists exercises (
  id text primary key,
  lesson_id text not null references lessons(id),
  step_type text not null,
  prompt text not null,
  expected_outputs text[] default '{}',
  allowed_variants text[] default '{}',
  scoring_mode text not null,
  target_item_ids text[] default '{}',
  audio_url text,
  transcript text,
  hint text,
  explanation text
);

create table if not exists lesson_sessions (
  id text primary key,
  user_id uuid not null references users(id),
  lesson_id text not null references lessons(id),
  current_step_index integer not null default 0,
  state text not null,
  completed_step_ids text[] default '{}',
  retry_counts jsonb default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists attempts (
  id text primary key,
  session_id text references lesson_sessions(id),
  exercise_id text not null references exercises(id),
  item_id text,
  user_id uuid not null references users(id),
  input_text text not null,
  input_audio_url text,
  correctness_score numeric not null,
  communicative_success boolean not null,
  target_error text not null,
  retry_count integer not null default 0,
  latency_ms integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists feedback_events (
  id text primary key,
  attempt_id text not null references attempts(id),
  hint text not null,
  retry_requested boolean not null,
  model_answer text not null,
  explanation text not null,
  next_action text not null
);

create table if not exists review_schedules (
  id text primary key,
  item_id text not null references language_items(id),
  user_id uuid not null references users(id),
  status text not null,
  interval_days integer not null default 1,
  due_at timestamptz not null,
  last_result text not null,
  times_seen integer not null default 0
);

create table if not exists error_profiles (
  id text primary key,
  user_id uuid not null references users(id),
  error_type text not null,
  frequency integer not null default 0,
  recent_examples text[] default '{}'
);

create table if not exists can_do_statements (
  id text primary key,
  statement text not null,
  cefr text not null,
  linked_section_ids text[] default '{}',
  mastery_state text not null
);
