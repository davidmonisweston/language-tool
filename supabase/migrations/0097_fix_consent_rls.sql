-- Fix user_consents INSERT/UPDATE policy.
--
-- The original "service insert/update" policy used `for all with check (true)`,
-- which allowed any authenticated user to INSERT consent rows for any user_id.
-- Replace it with a scoped policy so users can only write their own consents.
-- writeUserConsents() uses serviceClient() which bypasses RLS entirely — the
-- fix does not affect the server-action path, only closes the client-side hole.

drop policy if exists "user_consents: service insert/update" on user_consents;

create policy "user_consents: own insert"
  on user_consents for insert
  with check (auth.uid() = user_id);

create policy "user_consents: own update"
  on user_consents for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
