-- Seed: internal organisation and Private Beta cohort.
-- Idempotent: safe to run on any environment.

insert into organisations (id, name, slug, type, status)
values (
  '00000000-0000-0000-0000-000000000001',
  'Dutch Practice Lab Internal',
  'dpl-internal',
  'internal',
  'active'
)
on conflict (slug) do nothing;

insert into organisation_configs (organisation_id, display_name, default_language_id)
values (
  '00000000-0000-0000-0000-000000000001',
  'Dutch Practice Lab',
  'nl'
)
on conflict (organisation_id) do nothing;

insert into cohorts (id, organisation_id, name, slug, type, language_id, status)
values (
  '00000000-0000-0000-0000-000000000002',
  '00000000-0000-0000-0000-000000000001',
  'Private Beta',
  'private-beta',
  'private_beta',
  'nl',
  'active'
)
on conflict (organisation_id, slug) do nothing;
