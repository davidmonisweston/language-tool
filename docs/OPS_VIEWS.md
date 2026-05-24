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

## Ops views (migration 0091 — A17.3, forthcoming)

Will include: DAU, WAU, AI grading p50/p95 latency, pronunciation error rate, cost per active learner, cap-hit rate.
