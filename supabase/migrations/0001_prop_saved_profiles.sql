-- Saved profiles, scoped to an account.
--
-- prop works without accounts: saved research simply stays in the browser that
-- made it. This table is what lets it follow a signed-in user instead. It holds
-- pointers and a label, never records — the profile is re-retrieved from the
-- registers on open, so nothing here can go stale into a wrong answer.
--
-- Idempotent, so it can be re-run against a project that already has the table.

create table if not exists public.prop_saved_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  entity_id text not null,
  display_name text not null,
  asset_count integer not null default 0,
  saved_at timestamptz not null default now(),
  -- One row per entity per user. `saveRemote` upserts on this, so pressing Save
  -- twice updates the label and count rather than accumulating duplicates.
  unique (user_id, entity_id)
);

create index if not exists prop_saved_profiles_user_id_idx
  on public.prop_saved_profiles (user_id);

alter table public.prop_saved_profiles enable row level security;

/*
 * TWO LAYERS, AND BOTH ARE REQUIRED.
 *
 * The policies below decide WHICH ROWS a role may touch. They do not grant the
 * role access to the table at all — that is an ordinary Postgres GRANT, and a
 * table created by raw SQL gets none for `anon` or `authenticated`.
 *
 * Shipping the policies without the grants is the failure this file exists to
 * prevent, because it does not look like one: the policies read correctly, the
 * dashboard shows RLS enabled, and every request from a signed-in user dies at
 * `42501 permission denied for table prop_saved_profiles` before RLS is ever
 * consulted. Sign-in works, saving does not, and nothing points at the cause.
 */

drop policy if exists prop_saved_profiles_select_own on public.prop_saved_profiles;
create policy prop_saved_profiles_select_own
  on public.prop_saved_profiles for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists prop_saved_profiles_insert_own on public.prop_saved_profiles;
create policy prop_saved_profiles_insert_own
  on public.prop_saved_profiles for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists prop_saved_profiles_update_own on public.prop_saved_profiles;
create policy prop_saved_profiles_update_own
  on public.prop_saved_profiles for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists prop_saved_profiles_delete_own on public.prop_saved_profiles;
create policy prop_saved_profiles_delete_own
  on public.prop_saved_profiles for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Exactly the four verbs the four policies cover, to `authenticated` only.
--
-- `anon` is deliberately granted nothing. An anonymous visitor has no saved
-- profiles, and refusing at the privilege layer is stronger than relying on a
-- policy to return zero rows.
grant select, insert, update, delete on public.prop_saved_profiles to authenticated;
