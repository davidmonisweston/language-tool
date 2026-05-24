-- A5.4: Content bundle registry.
-- Tracks published snapshots of lesson content for historical reference.
-- The read path still uses lib/data.ts (in-memory); this registry is for
-- audit, analytics, and future content versioning.

create table if not exists content_bundles (
  id          uuid primary key default gen_random_uuid(),
  bundle_key  text not null unique,    -- e.g. 'nl-core-abc1234'
  language_id text not null references languages(id),
  version     int not null default 1,
  git_sha     text,
  published_at timestamptz not null default now(),
  item_count  int not null default 0
);

create table if not exists content_items (
  id           uuid primary key default gen_random_uuid(),
  bundle_id    uuid not null references content_bundles(id) on delete cascade,
  content_type text not null
                 check (content_type in ('lesson','exercise','vocab_item','grammar_pattern','course_section')),
  external_id  text not null,          -- the id from lib/data.ts
  version      int not null default 1, -- contentVersion from the item
  checksum     text not null,          -- SHA-256 of canonical JSON
  payload      jsonb,                  -- full item JSON for archival
  created_at   timestamptz not null default now(),
  unique(bundle_id, content_type, external_id, version)
);

alter table content_bundles enable row level security;
alter table content_items    enable row level security;

-- Content registry is read-only for authenticated users (reference data).
create policy "content_bundles_select_authenticated"
  on content_bundles for select
  using (auth.uid() is not null);

create policy "content_items_select_authenticated"
  on content_items for select
  using (auth.uid() is not null);
