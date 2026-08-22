-- Logo searches, recorded so they can be limited.
--
-- WHY A LIMIT AT ALL. Every other search in prop reads a public register and
-- costs nothing. A logo search is different: it spends a metered vision call to
-- read the image and one more for each candidate it compares, so a single
-- upload costs real money and a loop of them costs a lot of it. Offering that
-- without a ceiling is how a free tier becomes a bill.
--
-- WHY IT IS RECORDED RATHER THAN COUNTED IN THE BROWSER. A limit enforced in
-- the client is a suggestion. This table is the only place the count is
-- authoritative, and the server function reads it before spending anything.
--
-- WHAT IT DOES NOT HOLD. No image, no reading, no result — only that a search
-- happened, when, and for whom. An uploaded logo may be an unreleased brand and
-- prop has no reason to keep it after the answer is returned; storing one to
-- power a usage counter would be collecting a client's confidential artwork to
-- solve an accounting problem.
--
-- Idempotent, so it can be re-run against a project that already has it.

create table if not exists public.prop_logo_searches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  searched_at timestamptz not null default now(),
  -- What the search cost, so a quota can price expensive searches honestly
  -- rather than counting a one-candidate search the same as a ten-candidate one.
  comparisons integer not null default 0
);

-- The quota query is always "this user, since this moment", so the index
-- matches it exactly.
create index if not exists prop_logo_searches_user_time_idx
  on public.prop_logo_searches (user_id, searched_at desc);

alter table public.prop_logo_searches enable row level security;

/*
 * A user may read and insert their own rows, and nothing else.
 *
 * No UPDATE policy and no DELETE policy, deliberately: a usage record a user
 * can edit or remove is not a usage record. The absence is the enforcement —
 * there is no policy to permit it, so the operation is refused.
 */
drop policy if exists prop_logo_searches_select_own on public.prop_logo_searches;
create policy prop_logo_searches_select_own
  on public.prop_logo_searches for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists prop_logo_searches_insert_own on public.prop_logo_searches;
create policy prop_logo_searches_insert_own
  on public.prop_logo_searches for insert to authenticated
  with check ((select auth.uid()) = user_id);

-- Exactly the two verbs the two policies cover. `anon` gets nothing: an
-- anonymous visitor has no quota to spend because they cannot run this search
-- at all.
grant select, insert on public.prop_logo_searches to authenticated;
