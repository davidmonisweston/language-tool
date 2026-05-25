-- Grant PostgreSQL object-level permissions to Supabase roles.
--
-- Context: Supabase has a two-layer security model:
--   1. Object-level GRANT (who can touch the table at all)
--   2. Row-Level Security policies (which rows they can see/write)
--
-- Migrations create tables but do NOT automatically grant access to the
-- `authenticated` or `service_role` Postgres roles. Without these GRANTs,
-- every query returns "permission denied" before RLS even fires.
--
-- Rules applied here:
--   authenticated  — user data tables: SELECT, INSERT, UPDATE, DELETE
--                    (RLS policies restrict to own rows)
--   service_role   — all tables: full access (service_role bypasses RLS)
--   anon           — public reference tables only: SELECT
--
-- Views are SELECT-only for service_role (admin/analytics use).

-- ── User data tables ──────────────────────────────────────────────────────────

grant select, insert, update, delete on public.profiles                 to authenticated, service_role;
grant select, insert, update, delete on public.learner_language_profiles to authenticated, service_role;
grant select, insert, update, delete on public.lesson_attempts           to authenticated, service_role;
grant select, insert, update, delete on public.step_attempts             to authenticated, service_role;
grant select, insert, update, delete on public.writing_submissions       to authenticated, service_role;
grant select, insert, update, delete on public.ai_feedback               to authenticated, service_role;
grant select, insert, update, delete on public.speaking_attempts         to authenticated, service_role;
grant select, insert, update, delete on public.pronunciation_assessments to authenticated, service_role;
grant select, insert, update, delete on public.conversation_sessions     to authenticated, service_role;
grant select, insert, update, delete on public.conversation_turns        to authenticated, service_role;
grant select, insert, update, delete on public.user_vocab_cards          to authenticated, service_role;
grant select, insert, update, delete on public.vocab_review_logs         to authenticated, service_role;
grant select, insert, update, delete on public.usage_events              to authenticated, service_role;
grant select, insert, update, delete on public.billable_usage            to authenticated, service_role;
grant select, insert, update, delete on public.user_consents             to authenticated, service_role;
grant select, insert, update, delete on public.data_deletion_requests    to authenticated, service_role;
grant select, insert, update, delete on public.user_attributions         to authenticated, service_role;
grant select, insert, update, delete on public.cohort_enrolments         to authenticated, service_role;

-- ── Public reference tables ───────────────────────────────────────────────────

grant select on public.languages        to anon, authenticated, service_role;
grant select on public.language_locales to anon, authenticated, service_role;

-- ── Partner / admin tables (service_role only) ───────────────────────────────
-- authenticated users reach these indirectly via server actions, never direct API.

grant select, insert, update, delete on public.organisations             to service_role;
grant select, insert, update, delete on public.organisation_configs      to service_role;
grant select, insert, update, delete on public.organisation_memberships  to service_role;
grant select, insert, update, delete on public.cohorts                   to service_role;
grant select, insert, update, delete on public.referral_codes            to service_role;

-- ── Audit log (service_role only, no user access) ────────────────────────────

grant select, insert, update, delete on public.audit_logs to service_role;

-- ── Content tables ────────────────────────────────────────────────────────────

grant select on public.content_bundles to authenticated, service_role;
grant select on public.content_items   to authenticated, service_role;
grant select, insert, update, delete on public.content_bundles to service_role;
grant select, insert, update, delete on public.content_items   to service_role;

-- ── Analytics and audit views (service_role only) ────────────────────────────

grant select on public.v_rls_audit                    to service_role;
grant select on public.v_cap_hit_rate                 to service_role;
grant select on public.v_cohort_report                to service_role;
grant select on public.v_cost_per_learner             to service_role;
grant select on public.v_dau                          to service_role;
grant select on public.v_wau                          to service_role;
grant select on public.v_day1_retention               to service_role;
grant select on public.v_day7_retention               to service_role;
grant select on public.v_funnel_signup_to_first_lesson to service_role;
grant select on public.v_pronunciation_metrics        to service_role;
grant select on public.v_ai_grading_latency           to service_role;
