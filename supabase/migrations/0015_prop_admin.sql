-- The operator credential, claimed rather than configured.
--
-- WHY THIS EXISTS. `/aaravos` used to read `PROP_ADMIN_PASSWORD` and
-- `PROP_ADMIN_PIN` out of the environment, so a deployment that had not set
-- them showed a panel telling its own operator to go and set two server secrets
-- and publish. That is a chore nothing else in this product asks for, it is
-- invisible from the code, and it left the panel dark on a deployment that was
-- otherwise working perfectly. The credential now lives HERE, and the first
-- person to reach the panel sets it.
--
-- FIRST CLAIM WINS, AND THAT IS THE WHOLE BOOTSTRAP. There is exactly one
-- operator, so there is exactly one row: `id` is fixed at 1 by a check
-- constraint, which makes the claim once-only as a property of the SCHEMA
-- rather than of whichever function happens to be writing. A second claim is a
-- primary-key violation, not a race.
--
-- NOTHING HERE IS REVERSIBLE FROM THE BROWSER. Once the row exists the only way
-- to change the credential is a signed-in operator (below) or somebody holding
-- the service-role key deleting the row. An anonymous caller can claim an
-- UNCLAIMED panel and can do nothing at all to a claimed one.
--
-- WHAT IS STORED IS NEVER A SECRET IN THE CLEAR:
--
--   * the password and the PIN arrive already run through PBKDF2-SHA256 by the
--     server, salted per-deployment, so this table holds no value that can be
--     replayed anywhere else;
--   * a session token is stored as its SHA-256 digest, so a read of this table
--     yields no live session either.
--
-- THE FUNCTIONS ARE THE ONLY DOOR. The table has no policies, so `anon` and
-- `authenticated` can neither select nor write it directly; everything below is
-- `security definer` and hands back a boolean, a salt or an opaque token — and
-- never a stored digest.
--
-- Idempotent, so it can be re-run against a project that already has it.

create table if not exists public.prop_admin (
  -- ONE ROW, FOREVER. The check constraint is what makes "first claim wins"
  -- structural: a second insert cannot succeed whatever a caller sends.
  id smallint primary key default 1 check (id = 1),

  -- PBKDF2-SHA256, hex. The server derives these; this table never sees a
  -- password or a PIN.
  salt text not null,
  iterations integer not null check (iterations >= 100000),
  password_hash text not null,
  pin_hash text not null,

  claimed_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  /*
    ONLINE GUESSING IS THE ONE REAL ATTACK ON THIS TABLE, because the sign-in
    function has to be callable by an anonymous request — there is nobody signed
    in yet. So the lockout lives in the row and is enforced inside the function:
    consecutive misses escalate, a hit resets. It bounds an attacker to a
    handful of tries an hour against a password AND a PIN, which is the whole
    of the defence and is stated rather than implied.
  */
  failed_attempts integer not null default 0,
  locked_until timestamptz
);

comment on table public.prop_admin is
  'prop: the single operator credential, claimed on first use at /aaravos. Stores PBKDF2 digests only — never a password, a PIN or a live session token.';

alter table public.prop_admin enable row level security;

/*
 * Sessions, as opaque bearer tokens rather than a sealed cookie.
 *
 * THE SEALED COOKIE NEEDED A SERVER SECRET, WHICH IS THE THING BEING REMOVED.
 * Its key was derived from the environment credential, so with the credential
 * in the database there is no key left to seal with — and a key this table
 * could hand to an anonymous caller would let that caller forge an operator
 * cookie, which is worse than the problem it solves. A random token, stored as
 * a digest and checked on every request, needs no secret anywhere.
 */
create table if not exists public.prop_admin_sessions (
  -- The DIGEST is the key. The token itself exists only in the operator's
  -- cookie, so a read of this table cannot resume anybody's session.
  token_hash text primary key,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

comment on table public.prop_admin_sessions is
  'prop: live operator sessions, keyed by the SHA-256 of the bearer token. Holds no identifier and no credential.';

create index if not exists prop_admin_sessions_expires_idx
  on public.prop_admin_sessions (expires_at);

alter table public.prop_admin_sessions enable row level security;

-- NO POLICIES ON EITHER TABLE. The functions below are the only door.

/*
 * Whether the panel has been claimed, and whether it is locked out.
 *
 * READABLE BY ANYONE, because the sign-in screen has to know which of two
 * things to draw and there is nothing sensitive in the answer: "somebody
 * already set a credential here" is exactly what a stranger learns by being
 * refused. `claimed_at` is returned so the screen can SAY when — an operator
 * who did not claim it themselves needs to be able to see that.
 */
create or replace function public.prop_admin_state()
returns table (claimed boolean, claimed_at timestamptz, locked_until timestamptz)
language sql
security definer
set search_path = public
stable
as $$
  select
    exists (select 1 from public.prop_admin),
    (select a.claimed_at from public.prop_admin a where a.id = 1),
    (select a.locked_until from public.prop_admin a where a.id = 1 and a.locked_until > now());
$$;

revoke all on function public.prop_admin_state() from public;
grant execute on function public.prop_admin_state() to anon, authenticated;

/*
 * The salt and iteration count the server must derive a candidate digest with.
 *
 * A SALT IS NOT A SECRET — it exists to stop one stolen digest table being
 * attacked wholesale, not to be hidden — and it has to reach the code doing the
 * derivation. What is never returned is a stored digest, which is the value an
 * attacker would actually need.
 */
create or replace function public.prop_admin_kdf()
returns table (salt text, iterations integer)
language sql
security definer
set search_path = public
stable
as $$
  select a.salt, a.iterations from public.prop_admin a where a.id = 1;
$$;

revoke all on function public.prop_admin_kdf() from public;
grant execute on function public.prop_admin_kdf() to anon, authenticated;

/*
 * Mints a session and returns the token. Internal — never granted to anybody.
 */
create or replace function public.prop_admin_mint_session(p_hours integer)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_token text;
begin
  /*
    pgcrypto is SCHEMA-QUALIFIED, and that is not decoration. Supabase installs
    it into `extensions`, so a `security definer` function pinned to
    `search_path = public` — which is what keeps a definer safe from search-path
    injection — cannot see `digest` or `gen_random_bytes` at all. Widening the
    path would trade one problem for a worse one; naming the schema costs
    nothing and cannot be shadowed.
  */
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  -- Expired rows are swept here rather than on a schedule: this is the only
  -- place a row is ever added, so it is the natural place to drop dead ones.
  delete from public.prop_admin_sessions where expires_at < now();
  insert into public.prop_admin_sessions (token_hash, expires_at)
  values (encode(extensions.digest(v_token, 'sha256'), 'hex'), now() + make_interval(hours => p_hours));
  return v_token;
end;
$$;

revoke all on function public.prop_admin_mint_session(integer) from public, anon, authenticated;

/*
 * Claims an UNCLAIMED panel, and signs the claimer straight in.
 *
 * Returns the session token on success and null on every failure, including
 * "already claimed" — the caller learns nothing from the shape of a refusal
 * that `prop_admin_state` did not already tell it plainly.
 *
 * The insert is what enforces once-only: `id` is fixed at 1, so a concurrent
 * second claim raises `unique_violation` and is answered with null rather than
 * overwriting the first.
 */
create or replace function public.prop_admin_claim(
  p_salt text,
  p_iterations integer,
  p_password_hash text,
  p_pin_hash text,
  p_hours integer default 8
)
returns text
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Every argument is hostile: this function is reachable by any anonymous
  -- caller, which is the price of a credential nobody had to configure.
  if p_salt is null or length(p_salt) < 32 then return null; end if;
  if p_iterations is null or p_iterations < 100000 then return null; end if;
  if p_password_hash is null or length(p_password_hash) <> 64 then return null; end if;
  if p_pin_hash is null or length(p_pin_hash) <> 64 then return null; end if;
  if p_hours is null or p_hours < 1 or p_hours > 24 then return null; end if;

  begin
    insert into public.prop_admin (id, salt, iterations, password_hash, pin_hash)
    values (1, p_salt, p_iterations, lower(p_password_hash), lower(p_pin_hash));
  exception when unique_violation then
    return null;
  end;

  return public.prop_admin_mint_session(p_hours);
end;
$$;

revoke all on function public.prop_admin_claim(text, integer, text, text, integer) from public;
grant execute on function public.prop_admin_claim(text, integer, text, text, integer)
  to anon, authenticated;

/*
 * Checks a password digest and a PIN digest together, and mints a session.
 *
 * BOTH ARE COMPARED EVEN WHEN THE FIRST FAILS, and the answer never says which
 * half was wrong: telling somebody their password was right halves the work of
 * guessing the pair.
 *
 * THE LOCKOUT IS THE DEFENCE, not the digest. This function is callable by an
 * anonymous request by necessity, so it is an online guessing oracle unless
 * something counts the misses. Five consecutive failures lock the credential
 * for fifteen minutes and every further miss extends it, so a guesser gets
 * roughly twenty tries an hour against a password AND a four-digit PIN. A
 * success clears the counter.
 */
create or replace function public.prop_admin_sign_in(
  p_password_hash text,
  p_pin_hash text,
  p_hours integer default 8
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.prop_admin%rowtype;
  v_ok boolean;
begin
  if p_hours is null or p_hours < 1 or p_hours > 24 then return null; end if;

  select * into v_row from public.prop_admin where id = 1 for update;
  if not found then return null; end if;
  if v_row.locked_until is not null and v_row.locked_until > now() then return null; end if;

  v_ok := (v_row.password_hash = lower(coalesce(p_password_hash, '')))
      and (v_row.pin_hash = lower(coalesce(p_pin_hash, '')));

  if not v_ok then
    update public.prop_admin
       set failed_attempts = failed_attempts + 1,
           locked_until = case
             when failed_attempts + 1 >= 5
             then now() + make_interval(mins => least(15 * (failed_attempts - 3), 120))
             else locked_until
           end,
           updated_at = now()
     where id = 1;
    return null;
  end if;

  update public.prop_admin
     set failed_attempts = 0, locked_until = null, updated_at = now()
   where id = 1;

  return public.prop_admin_mint_session(p_hours);
end;
$$;

revoke all on function public.prop_admin_sign_in(text, text, integer) from public;
grant execute on function public.prop_admin_sign_in(text, text, integer) to anon, authenticated;

/*
 * Whether a token is a live session. The token's DIGEST is what is sent, so the
 * raw token never travels to the database and never sits in a log there.
 */
create or replace function public.prop_admin_session_valid(p_token_hash text)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.prop_admin_sessions
    where token_hash = lower(coalesce(p_token_hash, '')) and expires_at > now()
  );
$$;

revoke all on function public.prop_admin_session_valid(text) from public;
grant execute on function public.prop_admin_session_valid(text) to anon, authenticated;

/*
 * Ends one session. Anonymous by design — a caller can only ever delete a
 * session whose token they already hold, which is their own.
 */
create or replace function public.prop_admin_sign_out(p_token_hash text)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.prop_admin_sessions
  where token_hash = lower(coalesce(p_token_hash, ''));
$$;

revoke all on function public.prop_admin_sign_out(text) from public;
grant execute on function public.prop_admin_sign_out(text) to anon, authenticated;

/*
 * Replaces the credential, for a caller holding a LIVE SESSION TOKEN.
 *
 * The session is the authorisation, which is why the token digest is an
 * argument rather than something the caller asserts. Every other session is
 * dropped: changing the credential should sign out anything that was opened
 * with the old one, which is what the derived sealing key used to do for free.
 */
create or replace function public.prop_admin_rotate(
  p_token_hash text,
  p_salt text,
  p_iterations integer,
  p_password_hash text,
  p_pin_hash text,
  p_hours integer default 8
)
returns text
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.prop_admin_session_valid(p_token_hash) then return null; end if;
  if p_salt is null or length(p_salt) < 32 then return null; end if;
  if p_iterations is null or p_iterations < 100000 then return null; end if;
  if p_password_hash is null or length(p_password_hash) <> 64 then return null; end if;
  if p_pin_hash is null or length(p_pin_hash) <> 64 then return null; end if;
  if p_hours is null or p_hours < 1 or p_hours > 24 then return null; end if;

  update public.prop_admin
     set salt = p_salt,
         iterations = p_iterations,
         password_hash = lower(p_password_hash),
         pin_hash = lower(p_pin_hash),
         failed_attempts = 0,
         locked_until = null,
         updated_at = now()
   where id = 1;
  if not found then return null; end if;

  delete from public.prop_admin_sessions;
  return public.prop_admin_mint_session(p_hours);
end;
$$;

revoke all on function public.prop_admin_rotate(text, text, integer, text, text, integer)
  from public;
grant execute on function public.prop_admin_rotate(text, text, integer, text, text, integer)
  to anon, authenticated;
