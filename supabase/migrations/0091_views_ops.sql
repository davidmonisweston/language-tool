-- A17: Operational metrics views and latency tracking.

-- ── Schema extension ──────────────────────────────────────────────────────────

alter table billable_usage
  add column if not exists latency_ms int;

-- ── v_dau ─────────────────────────────────────────────────────────────────────
-- Daily active users: distinct users with at least one usage event per day.

create or replace view public.v_dau as
select
  date_trunc('day', occurred_at) as day,
  count(distinct user_id)        as active_users
from usage_events
where user_id is not null
group by 1
order by 1 desc;

revoke all on public.v_dau from anon, authenticated;

-- ── v_wau ─────────────────────────────────────────────────────────────────────
-- Weekly active users: distinct users per ISO week.

create or replace view public.v_wau as
select
  date_trunc('week', occurred_at) as week_start,
  count(distinct user_id)         as active_users
from usage_events
where user_id is not null
group by 1
order by 1 desc;

revoke all on public.v_wau from anon, authenticated;

-- ── v_ai_grading_latency ──────────────────────────────────────────────────────
-- p50 and p95 latency (ms) for Anthropic grading calls, by day.

create or replace view public.v_ai_grading_latency as
select
  date_trunc('day', occurred_at)             as day,
  count(*)                                   as calls,
  count(*) filter (where latency_ms is null) as missing_latency,
  percentile_cont(0.5) within group (order by latency_ms)  as p50_ms,
  percentile_cont(0.95) within group (order by latency_ms) as p95_ms,
  round(100.0 * count(*) filter (where latency_ms > 10000) / nullif(count(*), 0), 1) as pct_slow
from billable_usage
where service = 'anthropic'
  and operation = 'grading'
group by 1
order by 1 desc;

revoke all on public.v_ai_grading_latency from anon, authenticated;

-- ── v_pronunciation_metrics ───────────────────────────────────────────────────
-- Pronunciation call volume and p50/p95 latency by day.

create or replace view public.v_pronunciation_metrics as
select
  date_trunc('day', occurred_at)             as day,
  count(*)                                   as calls,
  percentile_cont(0.5) within group (order by latency_ms)  as p50_ms,
  percentile_cont(0.95) within group (order by latency_ms) as p95_ms
from billable_usage
where service = 'azure'
  and operation = 'pronunciation'
group by 1
order by 1 desc;

revoke all on public.v_pronunciation_metrics from anon, authenticated;

-- ── v_cost_per_learner ────────────────────────────────────────────────────────
-- Cumulative cost per user (GBP), ordered by highest cost first.

create or replace view public.v_cost_per_learner as
select
  user_id,
  count(*)                        as total_calls,
  sum(cost_estimate_gbp)          as total_cost_gbp,
  min(occurred_at)                as first_call,
  max(occurred_at)                as last_call
from billable_usage
where user_id is not null
group by user_id
order by total_cost_gbp desc;

revoke all on public.v_cost_per_learner from anon, authenticated;

-- ── v_cap_hit_rate ────────────────────────────────────────────────────────────
-- Daily count and distinct users hitting usage caps.

create or replace view public.v_cap_hit_rate as
with by_type as (
  select
    date_trunc('day', occurred_at)                as day,
    coalesce(metadata->>'errorCode', 'unknown')   as cap_type,
    count(*)                                      as events
  from usage_events
  where event_name = 'cap_hit'
  group by 1, 2
),
totals as (
  select
    date_trunc('day', occurred_at)  as day,
    count(*)                        as cap_hit_events,
    count(distinct user_id)         as affected_users
  from usage_events
  where event_name = 'cap_hit'
  group by 1
)
select
  t.day,
  t.cap_hit_events,
  t.affected_users,
  jsonb_object_agg(bt.cap_type, bt.events) as by_cap_type
from totals t
join by_type bt on bt.day = t.day
group by t.day, t.cap_hit_events, t.affected_users
order by t.day desc;

revoke all on public.v_cap_hit_rate from anon, authenticated;
