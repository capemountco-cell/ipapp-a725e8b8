-- The query says how much of the picture each code accounts for.
--
-- WHAT WAS WRONG. Every wanted code counted the same. A term resolving to six
-- codes therefore carried three times the influence of one resolving to two,
-- purely because USPTO's manual happened to list more entries for that word —
-- which is a fact about the manual, not about the mark.
--
-- Measured on a red apple bearing a white cross: "apple" resolved to 2 codes,
-- "cross" to 4 and "leaf" to 6, so two thirds of the query was about leaves.
-- Apple Inc. holds many marks classified `05.09.05` and nothing else, an exact
-- and complete answer, and its best one ranked 494th — outside the 200-row pool
-- entirely. The subject of the picture lost to its own background detail.
--
-- `weighCodes` now splits each observation's confidence across whatever codes
-- it reached, and `p_weights` carries that here. Rarity is unchanged and still
-- does its own job: the weight says how much the PICTURE asserts a code, the
-- IDF says how much the REGISTER's agreement on it is worth. Multiplying them
-- is the whole change.
--
-- The knock-on effect is that widening a search stopped being expensive. A
-- shape family can carry sixteen members sharing one element's mass, where
-- before every added member diluted every other term in the query.
--
-- The three-argument form is DROPPED rather than kept alongside: with a default
-- on the new parameter both would match a three-argument call and Postgres
-- would reject it as ambiguous.

drop function if exists public.prop_match_design_codes(text[], text[], integer);

create or replace function public.prop_match_design_codes(
  p_codes text[],
  p_weights numeric[] default null,
  p_classes text[] default null,
  p_limit integer default 200
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 200), 1), 500);
  v_sample numeric;
  v_total integer;
  v_marks jsonb;
  v_freq jsonb;
begin
  if p_codes is null or cardinality(p_codes) = 0 then
    return jsonb_build_object('total', 0, 'marks', '[]'::jsonb, 'frequency', '{}'::jsonb, 'sample', 0);
  end if;

  select count(*) into v_sample from public.prop_design_index;

  if v_sample = 0 then
    return jsonb_build_object('total', 0, 'marks', '[]'::jsonb, 'frequency', '{}'::jsonb, 'sample', 0);
  end if;

  /*
   * CTEs, not temp tables: `create temp table` inside a `stable` function
   * raises `0A000 CREATE TABLE is not allowed in a non-volatile function`.
   *
   * A missing or short weight array falls back to 1, so an older caller and a
   * hand-written query both still behave exactly as before. `greatest(…, 0)`
   * keeps a negative weight from subtracting evidence.
   */
  with wanted as (
    select c.code,
           ln(v_sample / greatest(coalesce(f.marks, 1), 1)::numeric)
             * greatest(coalesce(p_weights[c.ord], 1), 0) as idf
    from unnest(p_codes) with ordinality c(code, ord)
    left join public.prop_design_code_frequency f on f.code = c.code
  ),
  wsum as (select coalesce(sum(idf), 0) as total from wanted),
  matched as (
    select m.serial_number, m.word_mark, m.owner_name, m.status, m.nice_classes, m.codes
    from public.prop_design_index m
    where m.codes && p_codes
      and (p_classes is null or cardinality(p_classes) = 0 or m.nice_classes && p_classes)
  ),
  scored as (
    select mt.*,
           t.hit / nullif((select total from wsum) + t.own - t.hit, 0) as score
    from matched mt
    cross join lateral (
      select
        coalesce(sum(w.idf), 0) as hit,
        coalesce(sum(ln(v_sample / greatest(coalesce(f.marks, 1), 1)::numeric)), 0) as own
      from unnest(mt.codes) c(code)
      left join wanted w on w.code = c.code
      left join public.prop_design_code_frequency f on f.code = c.code
    ) t
  ),
  ranked as (
    select *, row_number() over (order by score desc nulls last, serial_number desc) as rnk
    from scored
  )
  select count(*)::integer,
         coalesce(
           jsonb_agg(
             jsonb_build_object(
               'serial_number', serial_number,
               'word_mark', word_mark,
               'owner_name', owner_name,
               'status', status,
               'nice_classes', nice_classes,
               'codes', codes
             )
             order by rnk
           ) filter (where rnk <= v_limit),
           '[]'::jsonb
         )
  into v_total, v_marks
  from ranked;

  select coalesce(jsonb_object_agg(f.code, f.marks), '{}'::jsonb) into v_freq
  from public.prop_design_code_frequency f
  where f.code in (
    select unnest(p_codes)
    union
    select left(c, 2) from unnest(p_codes) c
    union
    select jsonb_array_elements_text(m -> 'codes') from jsonb_array_elements(v_marks) m
    union
    select left(jsonb_array_elements_text(m -> 'codes'), 2) from jsonb_array_elements(v_marks) m
  );

  return jsonb_build_object(
    'total', v_total,
    'marks', v_marks,
    'frequency', v_freq,
    'sample', v_sample::integer
  );
end;
$$;

comment on function public.prop_match_design_codes is
  'prop: marks sharing design codes, ranked by weighted IDF Jaccard. p_weights says how much of the picture each code accounts for, so a term the manual answers with six codes no longer outvotes the subject of the mark.';

revoke all on function public.prop_match_design_codes(text[], numeric[], text[], integer) from public;
grant execute on function public.prop_match_design_codes(text[], numeric[], text[], integer) to anon, authenticated;
