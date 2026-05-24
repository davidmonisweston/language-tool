-- A12.1: RLS audit view.
-- Accessible by the service role. Used by scripts/audit-rls.ts.

create or replace view public.v_rls_audit as
select
  c.relname                                                          as tablename,
  c.relrowsecurity                                                   as rls_enabled,
  bool_or(p.cmd = 'SELECT' or p.cmd = 'ALL')                        as has_select,
  bool_or(p.cmd = 'INSERT' or p.cmd = 'ALL')                        as has_insert,
  bool_or(p.cmd = 'UPDATE' or p.cmd = 'ALL')                        as has_update
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
left join pg_policies p on p.tablename = c.relname and p.schemaname = 'public'
where n.nspname = 'public'
  and c.relkind = 'r'
group by c.relname, c.relrowsecurity;

-- Only the service role should access this view.
revoke all on public.v_rls_audit from anon, authenticated;
