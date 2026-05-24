-- A13.3: Funnel and retention analytics views.
-- Used by the ops dashboard and A17.3 ops views.

-- ── v_funnel_signup_to_first_lesson ──────────────────────────────────────────
-- One row per user: when they signed up, when they first started a lesson,
-- and whether they reached that milestone.

create or replace view public.v_funnel_signup_to_first_lesson as
select
  p.id                                       as user_id,
  p.email,
  p.created_at                               as signed_up_at,
  min(la.started_at)                         as first_lesson_at,
  (min(la.started_at) is not null)           as started_lesson,
  extract(epoch from min(la.started_at) - p.created_at) / 3600
                                             as hours_to_first_lesson
from profiles p
left join lesson_attempts la on la.user_id = p.id
group by p.id, p.email, p.created_at;

-- Service role only.
revoke all on public.v_funnel_signup_to_first_lesson from anon, authenticated;

-- ── v_day1_retention ─────────────────────────────────────────────────────────
-- Users who returned within 1 calendar day of their first lesson.

create or replace view public.v_day1_retention as
with first_lesson as (
  select user_id, min(started_at) as first_at
  from lesson_attempts
  group by user_id
),
return_activity as (
  select la.user_id,
    fl.first_at,
    min(la.started_at) filter (
      where la.started_at > fl.first_at
        and la.started_at < fl.first_at + interval '2 days'
    ) as returned_at
  from lesson_attempts la
  join first_lesson fl on fl.user_id = la.user_id
  group by la.user_id, fl.first_at
)
select
  user_id,
  first_at,
  returned_at,
  (returned_at is not null) as retained_day1
from return_activity;

revoke all on public.v_day1_retention from anon, authenticated;

-- ── v_day7_retention ─────────────────────────────────────────────────────────
-- Users who returned within 7 calendar days of their first lesson.

create or replace view public.v_day7_retention as
with first_lesson as (
  select user_id, min(started_at) as first_at
  from lesson_attempts
  group by user_id
),
return_activity as (
  select la.user_id,
    fl.first_at,
    min(la.started_at) filter (
      where la.started_at > fl.first_at + interval '1 day'
        and la.started_at < fl.first_at + interval '8 days'
    ) as returned_at
  from lesson_attempts la
  join first_lesson fl on fl.user_id = la.user_id
  group by la.user_id, fl.first_at
)
select
  user_id,
  first_at,
  returned_at,
  (returned_at is not null) as retained_day7
from return_activity;

revoke all on public.v_day7_retention from anon, authenticated;
