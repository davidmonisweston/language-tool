-- A7.1: Vocabulary content + per-user FSRS state + review audit log.

-- ── Content table (public-read) ───────────────────────────────────────────────

create table if not exists vocab_items (
  id              text primary key,   -- 'nl-vocab-gemeente'
  language_id     text not null references languages(id),
  lemma           text not null,
  display_form    text not null,
  part_of_speech  text,
  translation_en  text,
  ipa             text,
  audio_url       text,
  tags            text[],
  created_at      timestamptz not null default now()
);

-- ── Per-user FSRS card state ──────────────────────────────────────────────────

create table if not exists user_vocab_cards (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references profiles(id) on delete cascade,
  language_id      text not null references languages(id),
  vocab_item_id    text not null references vocab_items(id),
  state            text not null default 'new'
                     check (state in ('new','learning','review','relearning','suspended')),
  stability        numeric,
  difficulty       numeric,
  due_at           timestamptz,
  last_reviewed_at timestamptz,
  review_count     int not null default 0,
  lapse_count      int not null default 0,
  updated_at       timestamptz not null default now(),
  unique(user_id, vocab_item_id)
);

-- ── Append-only review audit log ─────────────────────────────────────────────

create table if not exists vocab_review_logs (
  id                    uuid primary key default gen_random_uuid(),
  user_vocab_card_id    uuid not null references user_vocab_cards(id) on delete cascade,
  user_id               uuid not null,
  grade                 int not null check (grade between 1 and 4),
  elapsed_days          numeric,
  scheduled_days        numeric,
  stability_before      numeric,
  stability_after       numeric,
  difficulty_before     numeric,
  difficulty_after      numeric,
  due_before            timestamptz,
  due_after             timestamptz,
  reviewed_at           timestamptz not null default now()
);

-- ── Indexes ───────────────────────────────────────────────────────────────────

create index if not exists user_vocab_cards_user_due
  on user_vocab_cards(user_id, due_at asc);
create index if not exists user_vocab_cards_user_language
  on user_vocab_cards(user_id, language_id);
create index if not exists vocab_review_logs_card
  on vocab_review_logs(user_vocab_card_id, reviewed_at desc);
create index if not exists vocab_review_logs_user
  on vocab_review_logs(user_id, reviewed_at desc);

-- ── RLS ───────────────────────────────────────────────────────────────────────

alter table vocab_items        enable row level security;
alter table user_vocab_cards   enable row level security;
alter table vocab_review_logs  enable row level security;

-- vocab_items is reference content — any authenticated user can read
create policy "vocab_items_select_authenticated"
  on vocab_items for select
  using (auth.uid() is not null);

-- user_vocab_cards: own rows only
create policy "user_vocab_cards_own"
  on user_vocab_cards for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- vocab_review_logs: own rows only
create policy "vocab_review_logs_own"
  on vocab_review_logs for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
