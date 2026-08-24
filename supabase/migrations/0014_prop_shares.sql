-- Short links, so a shared result opens for the person it was sent to.
--
-- WHY THIS EXISTS. Sharing did not work. `createShare` wrote a token to
-- localStorage and `/share/$token` read it back from localStorage, so a link
-- resolved ONLY in the browser that made it — the profile's own toast said as
-- much: "the token is stored in this browser, so the link resolves on this
-- device only". § Deferred integrations listed a server-side share store as
-- deferred, which was right when there was no database and is not any more.
--
-- WHAT A CODE POINTS AT. A RELATIVE PATH inside prop, never a URL:
--
--   /s/k7m2xq  ->  /mark/98029846
--   /s/9pd4tv  ->  /?q=buc-ees.com
--   /s/x3n8hb  ->  /profile/usp:buc-ees
--
-- THE PATH CHECK IS THE WHOLE SECURITY OF THIS TABLE, and it is not a nicety.
-- Anyone can create a share — prop has no login — so `prop_create_share` takes
-- every argument as hostile. A code that could carry `https://` or `//evil.tld`
-- would turn prop's own domain into an OPEN REDIRECT: a link wearing prop's
-- name that lands somewhere else entirely, which is the classic way a shortener
-- becomes a phishing tool. One leading slash, no second slash, no scheme, no
-- backslash, no control characters, length-capped.
--
-- Idempotent, so it can be re-run against a project that already has it.

create table if not exists public.prop_shares (
  -- The code IS the identity; there is no separate id to leak or index.
  code text primary key,
  -- Where it goes. Relative to the site root, enforced below AND here, because
  -- a constraint outlives whichever function happens to be writing today.
  path text not null,
  created_at timestamptz not null default now(),
  constraint prop_shares_path_relative check (
    path like '/%' and path not like '//%' and path !~ '[[:cntrl:]\\]'
  )
);

comment on table public.prop_shares is
  'prop: short share codes. A code maps to a RELATIVE path inside prop — never a URL, or the site becomes an open redirect. Holds no identifier of who created it.';

create index if not exists prop_shares_created_idx on public.prop_shares (created_at desc);

alter table public.prop_shares enable row level security;

/*
 * NO POLICIES AT ALL. Reads and writes both go through the functions below, so
 * the table grants nobody anything directly — the same arrangement
 * `prop_events` and `prop_site_settings` use.
 */

/*
 * Mints a code for a path, or returns the one that path already has.
 *
 * REUSING THE CODE IS DELIBERATE. Sharing the same record twice should not fill
 * the table with codes that point at the same place, and a stable link is the
 * better artefact anyway: the second person to be sent this record gets the
 * link the first person got.
 *
 * Codes are lower-case base32 without the letters that get misread aloud or
 * retyped — no i, l, o, u — because a short link's whole job is to survive being
 * read off one screen and typed into another.
 */
create or replace function public.prop_create_share(p_path text default null)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_path text;
  v_code text;
  v_alphabet text := 'abcdefghjkmnpqrstvwxyz23456789';
  v_existing text;
begin
  v_path := btrim(coalesce(p_path, ''));

  -- Every one of these is a way to leave prop's own site.
  if v_path = '' or length(v_path) > 400 then return null; end if;
  if v_path !~ '^/' then return null; end if;      -- must be relative
  if v_path ~ '^//' then return null; end if;      -- protocol-relative URL
  if v_path ~ '[[:cntrl:]]' then return null; end if;
  if v_path ~ '\\' then return null; end if;       -- backslash, which some clients read as /
  if v_path ~* '^/*[a-z][a-z0-9+.-]*:' then return null; end if;  -- any scheme

  select code into v_existing from public.prop_shares where path = v_path limit 1;
  if v_existing is not null then return v_existing; end if;

  -- Six characters is 30^6 ≈ 729M. Retry on the vanishingly rare collision
  -- rather than trusting the first draw.
  for _ in 1..8 loop
    v_code := '';
    for _ in 1..6 loop
      v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1);
    end loop;

    begin
      insert into public.prop_shares (code, path) values (v_code, v_path);
      return v_code;
    exception when unique_violation then
      -- Drawn a code that exists. Go round again.
    end;
  end loop;

  return null;
end;
$$;

revoke all on function public.prop_create_share(text) from public;
grant execute on function public.prop_create_share(text) to anon, authenticated;

/*
 * Resolves a code to its path, or nothing.
 *
 * Readable by `anon` on purpose — this is the whole point of a share link, and
 * a code is unguessable rather than secret. It returns ONE path for ONE code
 * and cannot enumerate: there is no listing function and no select policy.
 */
create or replace function public.prop_resolve_share(p_code text default null)
returns text
language sql
security definer
set search_path = public
stable
as $$
  select path from public.prop_shares
  where code = lower(btrim(coalesce(p_code, '')))
  limit 1;
$$;

revoke all on function public.prop_resolve_share(text) from public;
grant execute on function public.prop_resolve_share(text) to anon, authenticated;
