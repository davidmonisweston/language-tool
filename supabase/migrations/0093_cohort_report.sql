-- A19.3: Cohort reporting view.

create or replace view public.v_cohort_report as
with enrolments as (
  select cohort_id, count(distinct user_id) as enrolled
  from cohort_enrolments
  where status = 'active'
  group by cohort_id
),
activations as (
  select cohort_id, count(distinct user_id) as activated
  from lesson_attempts
  group by cohort_id
),
first_events as (
  select user_id, min(occurred_at) as first_at
  from usage_events
  group by user_id
),
day1 as (
  select distinct ce.cohort_id, ce.user_id
  from cohort_enrolments ce
  join first_events fe on fe.user_id = ce.user_id
  where exists (
    select 1 from usage_events ue
    where ue.user_id = ce.user_id
      and ue.occurred_at >= fe.first_at + interval '1 day'
      and ue.occurred_at <  fe.first_at + interval '2 days'
  )
),
day7 as (
  select distinct ce.cohort_id, ce.user_id
  from cohort_enrolments ce
  join first_events fe on fe.user_id = ce.user_id
  where exists (
    select 1 from usage_events ue
    where ue.user_id = ce.user_id
      and ue.occurred_at >= fe.first_at + interval '7 days'
      and ue.occurred_at <  fe.first_at + interval '8 days'
  )
),
writing_counts as (
  select la.cohort_id, count(sa.id) as writing_attempts
  from step_attempts sa
  join lesson_attempts la on la.id = sa.lesson_attempt_id
  where sa.step_type = 'writing'
  group by la.cohort_id
),
speaking_counts as (
  select la.cohort_id, count(sp.id) as speaking_attempts
  from speaking_attempts sp
  join step_attempts sa on sa.id = sp.step_attempt_id
  join lesson_attempts la on la.id = sa.lesson_attempt_id
  group by la.cohort_id
),
learner_costs as (
  select ce.cohort_id, avg(uc.total_cost) as avg_cost_gbp
  from cohort_enrolments ce
  join (
    select user_id, sum(cost_estimate_gbp) as total_cost
    from billable_usage
    group by user_id
  ) uc on uc.user_id = ce.user_id
  group by ce.cohort_id
)
select
  c.id                                                                    as cohort_id,
  o.name                                                                  as org_name,
  o.slug                                                                  as org_slug,
  c.name                                                                  as cohort_name,
  c.slug                                                                  as cohort_slug,
  c.status                                                                as cohort_status,
  c.created_at,
  coalesce(e.enrolled,  0)                                                as enrolled,
  coalesce(a.activated, 0)                                                as activated,
  round(100.0 * coalesce(a.activated, 0) / nullif(e.enrolled, 0), 1)     as activation_rate_pct,
  coalesce((select count(distinct user_id) from day1 d where d.cohort_id = c.id), 0)  as day1_returned,
  round(100.0 * coalesce((select count(distinct user_id) from day1 d where d.cohort_id = c.id), 0) / nullif(e.enrolled, 0), 1) as day1_rate_pct,
  coalesce((select count(distinct user_id) from day7 d where d.cohort_id = c.id), 0)  as day7_returned,
  round(100.0 * coalesce((select count(distinct user_id) from day7 d where d.cohort_id = c.id), 0) / nullif(e.enrolled, 0), 1) as day7_rate_pct,
  coalesce(w.writing_attempts,  0)                                        as writing_attempts,
  coalesce(sp.speaking_attempts, 0)                                       as speaking_attempts,
  round(coalesce(lc.avg_cost_gbp, 0)::numeric, 4)                        as avg_cost_per_learner_gbp
from cohorts c
join organisations o on o.id = c.organisation_id
left join enrolments    e  on e.cohort_id  = c.id
left join activations   a  on a.cohort_id  = c.id
left join writing_counts  w  on w.cohort_id  = c.id
left join speaking_counts sp on sp.cohort_id = c.id
left join learner_costs   lc on lc.cohort_id = c.id
order by c.created_at desc;

revoke all on public.v_cohort_report from anon, authenticated;
