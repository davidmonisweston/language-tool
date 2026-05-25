-- Schema introspection helper for migration smoke tests.
-- Exposes pg_trigger data through a SECURITY DEFINER function so the
-- service-role key can verify trigger wiring via PostgREST RPC.

create or replace function public.schema_triggers()
returns table(
  trigger_name  text,
  schema_name   text,
  table_name    text,
  function_name text
)
language sql
security definer
stable
as $$
  select
    t.tgname::text,
    n.nspname::text,
    c.relname::text,
    p.proname::text
  from pg_trigger t
  join pg_class c on c.oid = t.tgrelid
  join pg_namespace n on n.oid = c.relnamespace
  join pg_proc p on p.oid = t.tgfoid
  where not t.tgisinternal;
$$;

grant execute on function public.schema_triggers() to service_role;
