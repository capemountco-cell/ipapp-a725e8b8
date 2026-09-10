-- Whether the logo allowance can actually be claimed, for the operator alone.
--
-- WHY THIS EXISTS. The logo search refused every upload with "the allowance
-- could not be checked", and nothing anywhere could say why. The browser is
-- deliberately not told about Bird's plumbing; `check-deployment.ts` may not
-- ask, because claiming is a WRITE and a diagnostic that spends is not a
-- diagnostic; and `prop_logo_searches` grants `anon` nothing at all, so the
-- only door is `prop_claim_logo_search` itself — which is the very thing under
-- suspicion. That left one screen able to answer it, `/aaravos`, and it was
-- not asking.
--
-- THE PANEL ALREADY COUNTED THE ROWS, AND THAT IS THE HALF THAT MISLEADS. The
-- count is read with the SERVICE key straight off the table, so it answers
-- happily on a project where the FUNCTION was never created — a healthy figure
-- sitting above a feature that refuses every visitor. The count and the claim
-- go through different doors, and only one of them is the one that broke.
--
-- IT SPENDS NOTHING, CLAIMS NOTHING AND QUERIES NOTHING. Every value is read
-- out of the CATALOGUE, which answers null for an object that is not there —
-- so the check survives the very absence it exists to report. No row is
-- written, so an operator may open the panel as often as they like without
-- consuming the allowance they are inspecting.
--
-- Idempotent, so it can be re-run against a project that already has it.

create or replace function public.prop_logo_allowance_health()
returns json
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_claim oid;
  v_record oid;
  v_table oid;
begin
  /*
    `to_regprocedure` ANSWERS NULL RATHER THAN THROWING for a name nothing
    holds, which is the whole reason it is used here instead of a catalogue
    join: the case being diagnosed IS the function's absence, so the check must
    survive it.
  */
  v_claim := to_regprocedure('public.prop_claim_logo_search(text)');
  v_record := to_regprocedure('public.prop_record_logo_comparisons(text,integer)');
  v_table := to_regclass('public.prop_logo_searches');

  /*
    AND IT COUNTS NOTHING, WHICH IS A CORRECTION. This returned a 24-hour row
    count too, and that single sub-select could throw the whole function: a
    statement naming `prop_logo_searches` is planned when the RETURN runs, so on
    a project with NO counter table it raises `42P01` and the panel prints "the
    check could not be read" — a shrug, on precisely the deployment state this
    function was written to name. `to_regclass` and `to_regprocedure` answer null
    for an absent object; a query against one does not.

    The count is not lost: the panel already reads it straight off the table with
    the service key, and printing it twice from two doors was the duplication
    this file exists to separate rather than repeat.
  */

  return json_build_object(
    'claimFunction', v_claim is not null,
    'recordFunction', v_record is not null,
    /*
      THE GRANT IS CHECKED, NOT ASSUMED. Every visitor claims with the
      publishable key, so the function existing is only half the question — a
      `revoke` that took `anon` with it refuses exactly the same way, and per
      § What people did a `revoke from public` behaves differently from one
      naming the role.
    */
    'anonMayClaim', coalesce(
      case when v_claim is not null
        then has_function_privilege('anon', v_claim, 'execute')
      end, false),
    'table', v_table is not null,
    /*
      THE COLUMN IS THE SHAPE 0004 INTRODUCED. The signed-in table 0003 created
      carries `user_id not null` and no `client_key`, so an anonymous claim
      against it fails on a NOT NULL every single time — a table that exists and
      cannot be written to, which reads from the browser exactly like a function
      that is missing.
    */
    'anonymousShape', coalesce((
      select true from information_schema.columns
      where table_schema = 'public'
        and table_name = 'prop_logo_searches'
        and column_name = 'client_key'
      limit 1
    ), false)
  );
end;
$$;

comment on function public.prop_logo_allowance_health is
  'Bird: whether a visitor can claim a logo search — the function, the grant and the table shape. Reads the catalogue only, so it survives the absence it reports; writes nothing and claims nothing. Operator only.';

/*
 * SERVICE-ROLE ONLY. This describes the deployment rather than the register,
 * and per § What people did a `revoke from public` does NOT remove the direct
 * grant Supabase makes to `anon` and `authenticated` through
 * `alter default privileges` — so both are revoked BY NAME.
 */
revoke all on function public.prop_logo_allowance_health() from public;
revoke execute on function public.prop_logo_allowance_health() from anon, authenticated;
grant execute on function public.prop_logo_allowance_health() to service_role;
