-- A14: Add settings column to cohorts for per-cohort feature flag overrides.
-- feature_flags live at cohorts.settings->>'feature_flags' (jsonb).

alter table cohorts
  add column if not exists settings jsonb not null default '{}';
