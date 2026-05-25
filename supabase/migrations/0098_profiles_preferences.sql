-- A store migration: add preferences JSONB to profiles for per-user app state
-- (currentBand, goal, placement fields, FSRS review schedules).
-- Used by getAppStateForUser / upsertUserPreferences in lib/store.ts.

alter table profiles
  add column if not exists preferences jsonb not null default '{}'::jsonb;

-- Service role already has full table access; grant column-level update to
-- authenticated users so RLS policies can allow self-update.
grant update(preferences) on profiles to authenticated;
