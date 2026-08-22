-- Retrieval ranked by how much the shared codes are WORTH, not how many there
-- are. This is the third of four faults that between them made prop unable to
-- return 7-Eleven for a logo copying 7-Eleven's own trapezoid, and it is the
-- one that survived fixing the other two.
--
-- WHAT WAS WRONG. `prop_match_design_codes` ordered by
--
--     cardinality(codes intersect wanted) desc
--
-- which rewards a mark for carrying a LOT of codes. USPTO put exactly three on
-- 7-Eleven's striped trapezoid — 260728, 261701, 261706 — and a correct reading
-- of the copy matches all three of them. A perfect proportional match. It lost
-- to marks carrying sixteen codes that intersected four or five of the wanted
-- set by accident, and with 127,176 marks matching, it did not make the top 200
-- the pool is capped at. Measured on the live index: not in the top 200.
--
-- The same query ordered by the score below puts it FIFTEENTH.
--
-- THE SCORE. Inverse document frequency over the index, combined as a weighted
-- Jaccard: the worth of what two marks share, over the worth of everything
-- either of them carries.
--
--     shared / (wanted + own - shared)
--
-- IDF is what stops the borders winning. `261701` — straight lines, bands or
-- bars — is on 72,947 of 686,197 indexed marks; sharing it says almost nothing,
-- and it must not count the same as sharing something the register put on a few
-- hundred. Dividing by the union is what stops the heavily-classified marks
-- winning: a mark with sixteen codes has to share far more of them to score as
-- well as a mark with three that match completely.
--
-- It deliberately mirrors `designSimilarity` in `design-codes.ts`, which ranks
-- the pool once it is retrieved and already divides by the combined size. The
-- two steps disagreeing on what "similar" means is what produced the failure:
-- retrieval was handing the presentation ranking a pool the ranking would then
-- reject, and no amount of work downstream can rank a mark that was never
-- retrieved.
--
-- Cost, measured on the live index: about 1.8s to score all 127,176 matches of
-- a six-code query, against 0.2s for the GIN lookup alone. Paid once, inside a
-- flow that already spends several seconds on a metered vision call, and only
-- ever on a query this broad.

create or replace function public.prop_match_design_codes(
  p_codes text[],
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

  -- An empty index cannot rank anything, and dividing by its size would fail
  -- rather than say so. Callers already treat a zero total as "not in the
  -- indexed set", which is the honest answer here too.
  if v_sample = 0 then
    return jsonb_build_object('total', 0, 'marks', '[]'::jsonb, 'frequency', '{}'::jsonb, 'sample', 0);
  end if;

  /*
   * CTEs, not temp tables, and that is a correctness requirement rather than a
   * style choice: `create temp table` inside a `stable` function raises
   * `0A000 CREATE TABLE is not allowed in a non-volatile function`. The version
   * this replaces did exactly that, so every call to it failed.
   *
   * `wanted` holds the worth of each code prop is searching for.
   * `greatest(..., 1)` covers a code with no frequency row at all — an
   * uncounted deployment, or a code the manual returned that no indexed mark
   * carries. Treating it as maximally rare is right: it genuinely is.
   */
  with wanted as (
    select c.code, ln(v_sample / greatest(coalesce(f.marks, 1), 1)::numeric) as idf
    from unnest(p_codes) c(code)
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
           -- The union is never zero: a row is here only because it shares a
           -- code, so `own` is at least that code's own worth.
           t.hit / nullif((select total from wsum) + t.own - t.hit, 0) as score
    from matched mt
    cross join lateral (
      select
        -- `sum` skips nulls, so only the codes actually wanted score.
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

  /*
   * Only the codes in play — the subject's own plus every code on a returned
   * mark, and the categories of both. A few hundred keys; the whole table is
   * tens of thousands and shipping it would cost more than the search.
   */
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
  'prop: marks sharing design codes, ranked by IDF-weighted Jaccard over the index — the worth of what they share, over the worth of everything either carries. Counting shared codes instead rewarded heavily-classified marks and pushed a three-code mark matching all three out of the pool entirely.';

revoke all on function public.prop_match_design_codes(text[], text[], integer) from public;
grant execute on function public.prop_match_design_codes(text[], text[], integer) to anon, authenticated;
