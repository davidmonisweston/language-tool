# Partner Pilot Runbook

Step-by-step guide for onboarding a new organisation into a private-beta cohort.

---

## Prerequisites

- Service role access to the production Supabase project
- Supabase CLI installed (`supabase`)
- Environment: `source .env.local` before running any `tsx scripts/` commands

---

## 1. Create the organisation

```sql
-- Run in Supabase SQL editor (service role)
insert into organisations (name, slug, type, status)
values ('<Partner Name>', '<slug>', 'employer', 'pilot')
returning id;
```

Save the returned `organisation_id`.

```sql
insert into organisation_configs (organisation_id, display_name, logo_url, primary_color, default_language_id)
values ('<org_id>', '<Display Name>', '<logo_url>', '<#hex>', 'nl');
```

If the partner has feature overrides (e.g. disable pronunciation):
```sql
update organisation_configs
set feature_flags = '{"pronunciation": false}'
where organisation_id = '<org_id>';
```

---

## 2. Create the cohort

```sql
insert into cohorts (organisation_id, name, slug, type, language_id, status)
values ('<org_id>', '<Cohort Name>', '<cohort-slug>', 'creator_pilot', 'nl', 'active')
returning id;
```

Save the returned `cohort_id`.

---

## 3. Create a referral code (optional)

If learners self-enrol via a link:

```sql
insert into referral_codes (code, organisation_id, cohort_id, campaign_name)
values ('<CODE>', '<org_id>', '<cohort_id>', '<pilot_name>');
```

Share the sign-up URL: `https://app.dutchpracticelab.com/sign-up?ref=<CODE>`

---

## 4. Invite learners (if not using referral codes)

For invited-only cohorts, create enrolments manually after the learner signs up:

```sql
insert into cohort_enrolments (cohort_id, user_id, status, source)
select '<cohort_id>', id, 'active', 'manual'
from profiles
where email in ('<email1>', '<email2>');
```

---

## 5. Verify co-branded landing

Visit `https://app.dutchpracticelab.com/c/<cohort-slug>` and confirm:
- Partner display name appears
- Logo URL loads (if set)
- Feature flags apply (e.g. pronunciation disabled)

---

## 6. Set spending limits (optional)

If the cohort has a monthly budget cap, note that per-user caps are configured in `lib/limits.ts`. Cohort-level caps are not yet implemented (Phase B).

---

## 7. Monitor the cohort

After launch, track cohort health using the ops views:

```sql
-- Signups that started at least one lesson
select * from v_funnel_signup_to_first_lesson
where user_id in (select user_id from cohort_enrolments where cohort_id = '<cohort_id>');

-- Day-1 retention
select count(*) filter (where retained_day1) as retained,
       count(*) as total
from v_day1_retention
where user_id in (select user_id from cohort_enrolments where cohort_id = '<cohort_id>');

-- Cost per learner
select * from v_cost_per_learner
where user_id in (select user_id from cohort_enrolments where cohort_id = '<cohort_id>');
```

---

## 8. Offboarding (end of pilot)

1. Set cohort status to `completed`:
   ```sql
   update cohorts set status = 'completed' where id = '<cohort_id>';
   ```
2. Export the cohort report (SQL above) and share with the partner.
3. Remind learners about account deletion options per the privacy policy.
