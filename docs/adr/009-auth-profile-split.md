# ADR-009: Auth/Profile Split — `auth.users` vs `profiles`

**Status:** Accepted
**Date:** 2026-05-24

## Context

Supabase Auth manages `auth.users` internally. If application data (display name, timezone, learning preferences) were stored directly on `auth.users`, we would be coupling the app data model to the auth provider. Changing auth providers, or adding fields, would require touching auth internals.

## Decision

Maintain a separate `profiles` table in the `public` schema:
- PK is `auth.users.id` (foreign key with cascade delete).
- A Postgres trigger (`on_auth_user_created`) auto-inserts a `profiles` row on every new signup.
- All application code reads from `profiles`, never from `auth.users` directly.
- `lib/auth/profile.ts` is the single server-only adapter for profile reads and writes.

## Consequences

### Positive
- Auth provider is swappable without touching application tables.
- Profile fields can evolve freely via migrations.
- RLS on `profiles` is simple: each user owns their own row.
- `lib/logic.ts` stays pure — it never sees auth internals.

### Negative / Trade-offs
- Email duplication: stored in both `auth.users.email` and `profiles.email`. Kept in sync by the trigger; tolerable for a single-provider setup.
- Trigger failure (e.g. DB error at signup) leaves a user with no profile row. Mitigation: the trigger uses `on conflict do nothing` and the app creates the row lazily if missing.

## Enforcement

- `scripts/check-architecture.ts` rule `no_service_client_outside_allowed`: `serviceClient()` (which bypasses RLS) may only be imported in `lib/supabase.ts`, `lib/auth/*`, and `scripts/`.
- `lib/logic.ts` must never import from `lib/auth/` — enforced by `depcruise`.

## Alternatives Considered

| Alternative | Why Rejected |
|---|---|
| Store profile fields in `auth.users.user_metadata` | Supabase-specific; poor TypeScript typing; hard to add RLS |
| Single table combining auth + profile | Tightly couples app to auth provider; migration risk |
