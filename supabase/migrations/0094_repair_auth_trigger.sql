-- Repair: attach handle_new_user to auth.users if the trigger is missing.
-- Migration 0010 defines the function but the trigger may not have been
-- created if Supabase rejected DDL on auth.* at that point.

create or replace trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
