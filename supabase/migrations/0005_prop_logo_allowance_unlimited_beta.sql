-- The logo search stops limiting a visitor, and keeps one backstop.
--
-- WHY. During the beta the logo search is the thing prop is being shown for,
-- and a per-browser cap of five was reached in a single sitting of testing it.
-- A demo that runs out is worse than no demo. So the per-browser ceiling goes
-- entirely — not raised, removed — and with it the count on screen.
--
-- WHAT STAYS, AND WHY IT IS NOT THE SAME THING. One global daily ceiling
-- remains, well above anything a person can reach by using the product. It is
-- not a rationing device; it is the stop on an unbounded bill. Every other
-- search in prop reads a public register and costs nothing, but this one spends
-- a metered vision call to read the image and one more per candidate compared —
-- and the page is public, needs no login, and is one loop away from spending
-- without limit. A ceiling nobody reaches costs a demo nothing; not having one
-- costs whatever a script decides.
--
-- It is also deliberately SILENT. Nothing on screen mentions it, because a
-- limit nobody meets is not a fact a reader needs, and the refusal already
-- explains itself if it is ever actually hit.
--
-- The per-browser value is still RECORDED — `client_key` stays on the row — so
-- usage can be understood later. It simply no longer refuses anyone.
--
-- Idempotent: replaces the function body only. The table is untouched, so no
-- usage history is lost.

create or replace function public.prop_claim_logo_search(p_client_key text default null)
returns jsonb
language plpgsql
security definer
-- Empty search_path: a `security definer` function that resolves unqualified
-- names against the caller's path can be redirected to objects they control.
set search_path = ''
as $$
declare
  /*
   * STILL A CONSTANT, NEVER AN ARGUMENT.
   *
   * An earlier draft took the ceiling as a parameter, which made this function
   * advisory: every caller is anonymous and holds the publishable key, so every
   * caller could pass 999999 and claim without bound — refusing only the people
   * who did not think to ask for more. A security-definer function callable by
   * anon must treat every argument as hostile. Raising the number does not
   * change that, so the number stays in here.
   */
  c_global_daily constant integer := 2000;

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
      'globalLimit', c_global_daily
    );
  end if;

  /*
   * Counted, not enforced. The figure is worth having when reading usage back
   * later; it refuses nobody, which is the whole point of this migration.
   */
  select count(*) into v_client
  from public.prop_logo_searches
  where searched_at >= v_since
    and p_client_key is not null
    and client_key = p_client_key;

  insert into public.prop_logo_searches (client_key) values (p_client_key);

  return jsonb_build_object(
    'allowed', true,
    'reason', null,
    'globalUsed', v_global + 1,
    'globalLimit', c_global_daily,
    'clientUsed', v_client + 1
  );
end;
$$;

comment on function public.prop_claim_logo_search is
  'prop: atomically claims one logo search against a single global daily ceiling. No per-browser limit during the beta. Returns counts, never rows. The ceiling is a runaway-bill backstop, not a rationing device, and is not surfaced in the UI.';

revoke all on function public.prop_claim_logo_search(text) from public;
grant execute on function public.prop_claim_logo_search(text) to anon, authenticated;
