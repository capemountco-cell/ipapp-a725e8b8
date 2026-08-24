-- What people did on the site, so the operator panel can say anything at all.
--
-- WHY THIS HAS TO EXIST. Nothing in prop recorded a search. Recent searches,
-- saved profiles, research jobs and share links are localStorage keys behind
-- `store.ts` and never reach a server; share tokens live in the browser that
-- created them by design. The only server-side trace of a visitor was
-- `prop_logo_searches`, and that exists to bound a metered call rather than to
-- describe usage. So the operator panel had nothing to read, and a panel that
-- renders a zero where nothing was ever counted is the not-checked-as-zero
-- failure this codebase spends itself avoiding.
--
-- WHAT IT HOLDS, AND WHAT IT DELIBERATELY DOES NOT.
--
-- It holds the term, because that is the whole value: on prop a search is
-- usually a company checking whether a name is free, and "what are people
-- checking" is the one question an operator opens this panel to answer.
--
-- It holds NO IDENTIFIER. No user id, no client key, no IP, no session, no user
-- agent. `prop_logo_searches` already carries a per-browser `client_key` and
-- reusing it here would turn anonymous counts into per-visitor history — a
-- different product on a tool with no login and nothing on screen about
-- tracking. Counts answer every question the panel asks; identity answers a
-- question nobody asked. Adding a column later is a decision someone can make
-- deliberately; removing one after it has been collected is not.
--
-- Idempotent, so it can be re-run against a project that already has it.

create table if not exists public.prop_events (
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default now(),
  -- The `IntentKind` `readIntent` already chose, deterministically, before the
  -- search ran. Recording the label costs a column and no new judgement — and
  -- the split between people typing a company, pasting a news article and
  -- pasting a serial number is the one metric here about THIS product rather
  -- than about web traffic.
  kind text not null,
  -- Lower-cased and trimmed by the writer so "Orkut" and "orkut " are one row
  -- in a ranking. Null where the input was not a search term.
  term text
);

-- Every query is "since this moment", newest first.
create index if not exists prop_events_at_idx on public.prop_events (at desc);
-- The term ranking is grouped and ordered within a window.
create index if not exists prop_events_term_idx on public.prop_events (at desc, term)
  where term is not null;

alter table public.prop_events enable row level security;

/*
 * NO POLICIES AT ALL, on purpose — the same arrangement `prop_site_settings`
 * and `prop_design_index` use.
 *
 * A visitor writes through the `security definer` function below, which
 * validates what it is handed. Granting `anon` a direct INSERT would let any
 * visitor put arbitrary strings into a table the operator reads as fact, and
 * granting SELECT would publish everyone's searches to everyone.
 *
 * The operator reads with the service-role key, which bypasses RLS. That is why
 * there is no select policy to write.
 */

/*
 * Records one search.
 *
 * VALIDATES THE KIND AGAINST THE APP'S OWN LIST, which is the same discipline
 * `isSettingKey` applies to the settings writer: reaching this function must
 * not be the same as being able to seed arbitrary categories into a table a
 * screen groups by. An unknown kind is recorded as 'other' rather than
 * rejected — losing the row would understate the total, and the total is a
 * count of searches rather than a count of searches prop could categorise.
 *
 * The term is capped and blanked rather than the call failing: a writer that
 * throws on a long paste would make a search fail for a reason that has
 * nothing to do with the search.
 */
create or replace function public.prop_record_event(
  p_kind text default null,
  p_term text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_kind text;
  v_term text;
begin
  v_kind := case
    when p_kind in ('entity', 'url', 'article', 'serial', 'registration', 'list', 'unsupported')
      then p_kind
    else 'other'
  end;

  v_term := nullif(btrim(lower(coalesce(p_term, ''))), '');
  if v_term is not null then
    v_term := left(v_term, 120);
  end if;

  insert into public.prop_events (kind, term) values (v_kind, v_term);
end;
$$;

revoke all on function public.prop_record_event(text, text) from public;
grant execute on function public.prop_record_event(text, text) to anon, authenticated;

/*
 * The operator's whole engagement read, in one call.
 *
 * Aggregated in SQL rather than by pulling rows into the server: the panel
 * wants counts, and shipping a month of individual searches to a phone to count
 * them there is the wrong shape at any volume.
 *
 * `p_hours` is the window. It returns the BUCKETED series too, because the
 * chart draws a bar per bucket and a smoothed line would imply readings between
 * them that nobody took.
 *
 * NOT callable by `anon`: this is the aggregate of everything everyone
 * searched. The operator's read path holds the service-role key, and
 * `security invoker` plus a grant to `service_role` alone is what keeps the
 * publishable key from reaching it.
 */
create or replace function public.prop_events_overview(p_hours integer default 24)
returns json
language sql
security invoker
set search_path = public
as $$
  with window_rows as (
    select * from public.prop_events
    where at >= now() - (greatest(coalesce(p_hours, 24), 1) || ' hours')::interval
  ),
  -- The bucket width follows the window so a bar is always a readable slice:
  -- an hour over a day, six hours over a week, a day over a month.
  bucket_width as (
    select case
      when coalesce(p_hours, 24) <= 48 then interval '1 hour'
      when coalesce(p_hours, 24) <= 24 * 14 then interval '6 hours'
      else interval '1 day'
    end as w
  ),
  series as (
    select date_bin((select w from bucket_width), at, timestamptz 'epoch') as bucket,
           count(*) as n
    from window_rows group by 1 order by 1
  ),
  kinds as (
    select kind, count(*) as n from window_rows group by 1 order by n desc
  ),
  terms as (
    select term, count(*) as n from window_rows
    where term is not null group by 1 order by n desc, term asc limit 8
  )
  select json_build_object(
    'total', (select count(*) from window_rows),
    'series', coalesce((select json_agg(json_build_object('at', bucket, 'n', n)) from series), '[]'::json),
    'kinds', coalesce((select json_agg(json_build_object('kind', kind, 'n', n)) from kinds), '[]'::json),
    'terms', coalesce((select json_agg(json_build_object('term', term, 'n', n)) from terms), '[]'::json)
  );
$$;

/*
 * REVOKED FROM THE ROLES BY NAME, not just from `public`, and that distinction
 * is a leak rather than a nicety.
 *
 * Supabase grants EXECUTE on every new function in `public` to `anon` and
 * `authenticated` DIRECTLY, through `alter default privileges`. A direct grant
 * is not removed by revoking from `public`, so `revoke all ... from public`
 * alone left this callable with the publishable key that ships in the browser —
 * and what it returns is the aggregate of everything everyone searched, top
 * terms included. Verified against the live project: `has_function_privilege`
 * reported `anon` could execute it until these two lines were added.
 *
 * `prop_record_event` above is deliberately the other way round: `anon` SHOULD
 * reach it, because a visitor's own search is what it records, and it validates
 * everything it is handed.
 */
revoke all on function public.prop_events_overview(integer) from public;
revoke execute on function public.prop_events_overview(integer) from anon, authenticated;
grant execute on function public.prop_events_overview(integer) to service_role;
