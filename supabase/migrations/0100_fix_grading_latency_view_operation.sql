-- Fix v_ai_grading_latency: it filtered `operation = 'grading'`, but grading
-- calls are recorded as 'rubric_grading' (BILLABLE_OPERATIONS.RUBRIC_GRADING).
-- The view therefore matched zero rows and the /admin grading-latency panel was
-- always empty. This is the same operation-string drift that once silently
-- disabled the daily grading cap (see lib/billable-operations.ts header note);
-- the cap path was fixed via the canonical constant but this view was missed.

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
  and operation = 'rubric_grading'
group by 1
order by 1 desc;

-- create or replace preserves grants, but re-state them so this migration is
-- self-contained (every view migration must declare its own GRANTs).
revoke all on public.v_ai_grading_latency from anon, authenticated;
grant select on public.v_ai_grading_latency to service_role;
