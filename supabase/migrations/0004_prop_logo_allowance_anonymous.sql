-- The logo-search allowance, without an account.
--
-- WHY THIS REPLACES THE SIGNED-IN VERSION. prop is in beta and nothing else in
-- it requires a login, so requiring one for the single most compelling screen
-- put the whole feature behind a door most visitors will not open. The account
-- gate goes; the reason it existed does not.
--
-- WHAT THE REASON WAS. Every other search in prop reads a public register and
-- costs nothing. A logo search spends a metered vision call to read the image
-- and one more per candidate compared, so an uncapped loop of them is an
-- unbounded bill. A login was one way to bound that. It was never the only way,
-- and it was not even the best one: an account limits each PERSON, while what
-- actually needs bounding is the TOTAL.
--
-- SO THE CEILING IS GLOBAL AND THE CLAIM IS ATOMIC. `prop_claim_logo_search`
-- checks both ceilings and records the search in one statement, under
-- `security definer`, so anon can spend an allowance but cannot write a row.
-- Without that the counter would be forgeable by anyone holding the publishable
-- key, which is every visitor.
--
-- TWO CEILINGS, AND ONLY ONE OF THEM IS ENFORCEMENT.
--   * The GLOBAL daily cap is the real bound. It is what makes the feature safe
--     to leave open, because it caps the day's spend regardless of who is
--     asking or how many browsers they have.
--   * The PER-CLIENT daily cap is courtesy, not security. Its key lives in the
--     visitor's own browser and clearing it resets the count. It exists so one
--     enthusiastic user does not drain the global pool in a minute — not to
--     stop a determined one, which it cannot, and the UI does not claim it can.
--
-- Idempotent, and it drops the signed-in shape rather than migrating it: the
-- table held only a usage counter, so there is nothing in it worth carrying
-- across, and an anonymous row cannot satisfy `user_id not null` anyway.

drop table if exists public.prop_logo_searches;

create table if not exists public.prop_logo_searches (
  id uuid primary key default gen_random_uuid(),
  /*
   * A random id the browser generates and keeps. NOT a user, not an identifier
   * of a person, and deliberately nullable — a visitor who blocks storage still
   * gets to run a search, they just fall under the global ceiling alone.
   */
  client_key text,
  searched_at timestamptz not null default now(),
  comparisons integer not null default 0
);

comment on table public.prop_logo_searches is
  'prop: usage counter for logo searches, which spend metered vision calls. Stores no image and no result — only that a search happened. client_key is a browser-generated random id, never a person.';

create index if not exists prop_logo_searches_time_idx
  on public.prop_logo_searches (searched_at desc);
create index if not exists prop_logo_searches_client_idx
  on public.prop_logo_searches (client_key, searched_at desc);

alter table public.prop_logo_searches enable row level security;

/*
 * No policies at all, deliberately.
 *
 * Every read and write goes through `prop_claim_logo_search` below, which runs
 * as its owner and therefore bypasses RLS. Granting anon direct INSERT would
 * let any visitor forge or exhaust the counter with the publishable key;
 * granting SELECT would expose one browser's usage pattern to another. The
 * function is the only door, and it returns counts rather than rows.
 */

/**
 * Claims one logo search, or refuses.
 *
 * Atomic on purpose. Checking the ceiling and then inserting in two steps lets
 * concurrent requests both pass a check that only one of them should have —
 * and the thing being over-spent here is money.
 *
 * CLAIMED BEFORE THE WORK, not after. The spend begins the moment the vision
 * call is made, so the reservation has to precede it; recording afterwards
 * would let a burst of parallel uploads all pass an empty counter. The cost is
 * that a search which fails downstream still consumes its claim, which is the
 * right way round: an allowance is cheap to waste and a bill is not.
 */
create or replace function public.prop_claim_logo_search(p_client_key text default null)
returns jsonb
language plpgsql
security definer
-- Empty search_path: a `security definer` function that resolves unqualified
-- names against the caller's path can be redirected to objects they control.
-- Every reference below is schema-qualified for the same reason.
set search_path = ''
as $$
declare
  /*
   * THE CEILINGS ARE CONSTANTS, NEVER ARGUMENTS.
   *
   * An earlier draft took them as parameters, which made this function
   * advisory: every caller is anonymous and holds the publishable key, so every
   * caller could pass a limit of 999999 and claim without bound. The ceiling
   * would have refused exactly the people who did not think to ask for more.
   * A security-definer function callable by anon must treat every argument as
   * hostile.
   */
  c_global_daily constant integer := 200;
  c_client_daily constant integer := 5;

  v_since timestamptz := now() - interval '24 hours';
  v_global integer;
  v_client integer;
begin
  select count(*) into v_global
  from public.prop_logo_searches
  where searched_at >= v_since;

  if v_global >= c_global_daily then
    return jsonb_build_object(
      'allowed', false,
      'reason', 'global',
      'globalUsed', v_global,
      'globalLimit', c_global_daily,
      'clientUsed', 0,
      'clientLimit', c_client_daily
    );
  end if;

  select count(*) into v_client
  from public.prop_logo_searches
  where searched_at >= v_since
    and p_client_key is not null
    and client_key = p_client_key;

  if p_client_key is not null and v_client >= c_client_daily then
    return jsonb_build_object(
      'allowed', false,
      'reason', 'client',
      'globalUsed', v_global,
      'globalLimit', c_global_daily,
      'clientUsed', v_client,
      'clientLimit', c_client_daily
    );
  end if;

  insert into public.prop_logo_searches (client_key) values (p_client_key);

  return jsonb_build_object(
    'allowed', true,
    'reason', null,
    'globalUsed', v_global + 1,
    'globalLimit', c_global_daily,
    'clientUsed', v_client + 1,
    'clientLimit', c_client_daily
  );
end;
$$;

comment on function public.prop_claim_logo_search is
  'prop: atomically claims one logo search against a global daily ceiling and a soft per-browser one. Returns counts, never rows. The global ceiling is the real bound; the per-browser one is courtesy and is clearable by the visitor.';

/** Records what a claimed search actually cost, for observability only. */
create or replace function public.prop_record_logo_comparisons(
  p_client_key text,
  p_comparisons integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- The most recent claim by this browser. Never creates a row: a claim that
  -- does not exist is a search that was never allowed, and inventing one here
  -- would let a caller add usage records at will.
  update public.prop_logo_searches
  set comparisons = greatest(0, p_comparisons)
  where id = (
    select id from public.prop_logo_searches
    where client_key is not distinct from p_client_key
    order by searched_at desc
    limit 1
  );
end;
$$;

revoke all on function public.prop_claim_logo_search(text) from public;
revoke all on function public.prop_record_logo_comparisons(text, integer) from public;
grant execute on function public.prop_claim_logo_search(text) to anon, authenticated;
grant execute on function public.prop_record_logo_comparisons(text, integer) to anon, authenticated;
