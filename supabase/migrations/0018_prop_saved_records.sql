-- One register record, kept, scoped to an account.
--
-- `prop_saved_profiles` holds an ENTITY: an id, a display name and a count of
-- what that company holds. A mark reached from a landscape has none of those —
-- it is canonicalized under the synthetic entity `tm-landscape`, which has no
-- profile — so a reader looking at one record had nothing to press. This table
-- is the record's own shelf: a KIND and a NUMBER, the handles the registers are
-- keyed by and the only things prop can re-ask with.
--
-- IT STORES NO STATUS, DELIBERATELY. A count pinned with a profile reads as a
-- count as it stood; a status is the fact that MOVES, which is the entire
-- reason `prop_watches` exists. A stale "registered" beside a mark cancelled
-- since would be a wrong answer printed confidently on a list whose heading
-- promises nothing here goes stale. The row is a pointer; the status is
-- retrieved when it is opened.
--
-- Idempotent, so it can be re-run against a project that already has the table.

create table if not exists public.prop_saved_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- 'mark' or 'patent'. Constrained rather than free text: the value decides
  -- which register a row is re-asked of, and an unknown one is a row nothing
  -- can open. Same discipline `prop_watches.kind` already applies.
  kind text not null check (kind in ('mark', 'patent')),
  -- A US serial, or a patent application number. Upper-cased by the caller,
  -- because a register number is case-insensitive and `RE47533` is `re47533`.
  number text not null,
  -- The mark's own words or the invention's title. Nullable: a design-only mark
  -- is registered as a picture and carries no word mark at all, and inventing
  -- one would be a value no register supplied.
  label text,
  -- The register's own spelling of the recorded owner, when the surface that
  -- saved it had one. Invariant 6: source-native, never normalized here.
  owner_name text,
  saved_at timestamptz not null default now(),
  -- One row per record per user, on exactly the pair `savedRecordKey` spells.
  -- Pressing Save twice refreshes the label rather than accumulating rows.
  unique (user_id, kind, number)
);

create index if not exists prop_saved_records_user_id_idx
  on public.prop_saved_records (user_id);

alter table public.prop_saved_records enable row level security;

/*
 * TWO LAYERS, AND BOTH ARE REQUIRED — the lesson `0001` records in full.
 *
 * The policies decide WHICH ROWS a role may touch. They do not grant the role
 * access to the table at all: that is an ordinary GRANT, and a table created by
 * raw SQL gets none for `anon` or `authenticated`. Shipping the policies alone
 * does not look like a failure — the policies read correctly and the dashboard
 * shows RLS enabled — while every request dies at `42501 permission denied`
 * before RLS is ever consulted.
 */

drop policy if exists prop_saved_records_select_own on public.prop_saved_records;
create policy prop_saved_records_select_own
  on public.prop_saved_records for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists prop_saved_records_insert_own on public.prop_saved_records;
create policy prop_saved_records_insert_own
  on public.prop_saved_records for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists prop_saved_records_update_own on public.prop_saved_records;
create policy prop_saved_records_update_own
  on public.prop_saved_records for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists prop_saved_records_delete_own on public.prop_saved_records;
create policy prop_saved_records_delete_own
  on public.prop_saved_records for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Exactly the four verbs the four policies cover, to `authenticated` only.
grant select, insert, update, delete on public.prop_saved_records to authenticated;

/*
 * AND `anon` IS REVOKED BY NAME, BECAUSE IT WAS NEVER GRANTED HERE AND HAD IT
 * ANYWAY.
 *
 * `0001` states that "`anon` is deliberately granted nothing", and reading this
 * file that is exactly what it looks like — there is no `grant ... to anon`
 * anywhere in either migration. Measured on the live project, `anon` held
 * SELECT, INSERT, UPDATE, DELETE, REFERENCES, TRIGGER and TRUNCATE on BOTH
 * tables. Supabase runs `alter default privileges` over schema `public`, so
 * every table created there arrives already granted to `anon` and
 * `authenticated` — the trap § What people did records for FUNCTIONS, where a
 * `revoke ... from public` does not remove Supabase's direct grant, arriving at
 * tables and at a migration that never wrote a grant at all.
 *
 * Nothing was exposed: RLS is enabled and every policy above is `to
 * authenticated`, so an anonymous caller matched none, read no rows and wrote
 * none. But that means the defence rested ENTIRELY on RLS, on a table whose own
 * comment claims two layers — and a policy edited later in good faith is one
 * mistake away from a publishable key reading everybody's saved research.
 *
 * `prop_saved_profiles` is revoked here too rather than in a file of its own:
 * it is the identical defect on the identical shape, found on the same pass.
 */
revoke all on public.prop_saved_records from anon;
revoke all on public.prop_saved_profiles from anon;

/*
 * AND THE COLUMN THE SAVED-PROFILE SYNC HAS ALWAYS SELECTED.
 *
 * `saved-profiles.ts` reads and upserts `last_checked_at` — the value the card
 * prints as "Verified 3 days ago" — and `0001` never created it. So every
 * account read answered `42703 column ... does not exist`, `quietly` swallowed
 * it, and the hook fell back to this browser's own list. Signing in carried
 * nothing up and nothing down, silently, for as long as the feature has
 * existed: the sync was not broken so much as never once completed.
 *
 * Nullable, because a profile can be pinned before any refresh has stamped one
 * — which is exactly the case `toSaved` already falls back to `saved_at` for.
 */
alter table public.prop_saved_profiles
  add column if not exists last_checked_at timestamptz;
