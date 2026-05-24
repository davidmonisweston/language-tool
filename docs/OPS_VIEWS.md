# Ops Views

SQL views for product analytics and operational monitoring. All are service-role only.

---

## Funnel views (migration 0090)

### `v_funnel_signup_to_first_lesson`

One row per user. Shows when they signed up, when they started their first lesson, and how long they took.

```sql
select * from v_funnel_signup_to_first_lesson
where started_lesson = true
order by signed_up_at desc;
```

### `v_day1_retention`

Did the user start another lesson within the next calendar day of their first lesson?

```sql
select
  count(*) filter (where retained_day1) as retained,
  count(*) as total,
  round(100.0 * count(*) filter (where retained_day1) / nullif(count(*), 0), 1) as pct
from v_day1_retention;
```

### `v_day7_retention`

Same as day-1 but for the day-2–day-8 window.

---

## RLS audit (migration 0081)

### `v_rls_audit`

Reports RLS enabled status and policy coverage for every public table. See `scripts/audit-rls.ts`.

```sql
select * from v_rls_audit
where status <> 'OK'
order by tablename;
```

---

## Ops views (migration 0091 — A17)

### `v_dau`

Distinct active users per calendar day.

```sql
select * from v_dau limit 30;
```

### `v_wau`

Distinct active users per ISO week.

### `v_ai_grading_latency`

p50 and p95 latency for Anthropic grading calls, with slow-call percentage (>10 s).

```sql
select * from v_ai_grading_latency limit 14;
```

### `v_pronunciation_metrics`

Pronunciation call volume and latency by day.

### `v_cost_per_learner`

Cumulative AI call cost per user, ordered by highest cost. Useful for flagging outliers.

```sql
select * from v_cost_per_learner limit 50;
```

### `v_cap_hit_rate`

Daily cap-hit event count, affected users, and breakdown by cap type.

```sql
select day, cap_hit_events, affected_users, by_cap_type
from v_cap_hit_rate
where day >= now() - interval '7 days';
```

---

## Latency tracking

`billable_usage.latency_ms` records wall-clock milliseconds for each provider call.
Provider wrappers (`lib/providers/grading.ts`, `lib/providers/pronunciation.ts`) time
the underlying SDK call and persist the value. If `latency_ms` is null the call
pre-dates migration 0091 or came from a code path that hasn't been wired yet.
