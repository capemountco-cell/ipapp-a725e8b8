-- Retrieval and rarity, both computed FROM the index.
--
-- TWO FAULTS THIS FIXES, and both only appeared once the index got big.
--
-- 1. THE POOL WAS AN ARBITRARY 200. The search was `codes && wanted limit 200`
--    with NO ordering, so Postgres returned whichever 200 rows it reached
--    first and prop ranked within those. At 961 indexed marks the limit almost
--    never bound. At 686,197 it binds hard: one upload matched 8,865 marks and
--    prop saw an arbitrary 2% of them — the best candidates were usually never
--    retrieved at all. Worse, the screen reported "200 marks that share a
--    design element", which is a truncation artifact presented as a finding.
--
--    `prop_match_design_codes` orders by how many of the wanted codes each mark
--    actually carries, so the pool is the marks with the MOST in common rather
--    than the first ones off the disk. It returns the true total as well.
--
-- 2. THE RARITY PRIOR WAS 350x TOO SMALL AND STALE. It was captured from 1,947
--    classified marks and records `270102` — a stylised-lettering code — as
--    appearing ONCE. The ranking therefore treated it as near-unique evidence
--    and put every stylised-letters mark at the top: a red numeral in a square
--    came back beside fish logos, paw prints and a letter A, all sharing
--    nothing but "this mark contains styled characters". In the index that code
--    is on 1,518 of 686,197 marks. The index IS the better sample now — it is
--    the population being searched, and it is 350 times larger.
--
-- Frequencies are stored rather than computed per query: they change only when
-- ingestion runs, and counting 686k rows on every logo search would make the
-- millisecond lookup the slow part.

create table if not exists public.prop_design_code_frequency (
  -- Six digits for a section (`270102`), two for a category (`27`). One table
  -- because the ranking needs both and they refresh together.
  code text primary key,
  marks integer not null default 0,
  refreshed_at timestamptz not null default now()
);

comment on table public.prop_design_code_frequency is
  'prop: how many indexed marks carry each design code, and each design category. Measured from prop_design_index, which is the population a logo search actually draws on.';

alter table public.prop_design_code_frequency enable row level security;

-- Register facts, like the index itself: readable by anyone, writable by
-- nobody. Ingestion refreshes it with the service role.
drop policy if exists prop_design_code_frequency_read on public.prop_design_code_frequency;
create policy prop_design_code_frequency_read
  on public.prop_design_code_frequency for select
  to anon, authenticated
  using (true);

/**
 * Recomputes the frequency table from the index.
 *
 * Counted from the table, never from an ingestion run's own tally — the index
 * is the union of every run, so a partial pass would otherwise report a code as
 * rarer than it is and push it up the ranking.
 */
create or replace function public.prop_refresh_design_code_frequency()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rows integer;
begin
  -- Rebuilt rather than upserted: a code that has fallen out of the index
  -- should leave the table, not linger with a stale count.
  delete from public.prop_design_code_frequency;

  insert into public.prop_design_code_frequency (code, marks)
  select c, count(*)::integer
  from public.prop_design_index, lateral unnest(codes) c
  where length(c) = 6
  group by c;

  -- Categories, from the same rows. Section rarity alone still ranks a border
  -- as informative — any ONE border code is uncommon because there are dozens.
  -- Its CATEGORY is not, and that is the signal.
  insert into public.prop_design_code_frequency (code, marks)
  select left(c, 2), count(distinct serial_number)::integer
  from public.prop_design_index, lateral unnest(codes) c
  where length(c) = 6
  group by left(c, 2)
  on conflict (code) do update set marks = excluded.marks;

  select count(*) into v_rows from public.prop_design_code_frequency;
  return v_rows;
end;
$$;

revoke all on function public.prop_refresh_design_code_frequency() from public;
grant execute on function public.prop_refresh_design_code_frequency() to service_role;

/**
 * Marks sharing design codes, BEST FIRST, with the true total.
 *
 * `shared` is the ordering that makes the cap honest: a mark carrying three of
 * the subject's codes is a better candidate than one carrying a single common
 * border, and taking an unordered slice threw that away. The GIN index answers
 * the `&&` and the intersection is computed only on the rows it returns.
 *
 * `total` is the number of marks that matched, not the number returned. The
 * screen prints both, because "the closest 10 of 200" was a truncation
 * artifact reported as a fact about the register.
 */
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
  v_total integer;
  v_marks jsonb;
  v_freq jsonb;
begin
  if p_codes is null or cardinality(p_codes) = 0 then
    return jsonb_build_object('total', 0, 'marks', '[]'::jsonb, 'frequency', '{}'::jsonb, 'sample', 0);
  end if;

  create temp table if not exists _match (like public.prop_design_index) on commit drop;
  delete from _match;

  insert into _match
  select *
  from public.prop_design_index m
  where m.codes && p_codes
    and (p_classes is null or cardinality(p_classes) = 0 or m.nice_classes && p_classes);

  select count(*) into v_total from _match;

  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb) into v_marks
  from (
    select serial_number, word_mark, owner_name, status, nice_classes, codes
    from _match
    order by cardinality(array(select unnest(codes) intersect select unnest(p_codes))) desc,
             serial_number desc
    limit v_limit
  ) t;

  /*
   * Only the codes in play. The subject's own codes plus every code on a
   * returned mark is a few hundred keys; the whole table is tens of thousands,
   * and shipping it on every search would cost more than the search.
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
    -- The denominator the frequencies are measured against.
    'sample', (select count(*) from public.prop_design_index)
  );
end;
$$;

comment on function public.prop_match_design_codes is
  'prop: marks sharing any of the given design codes, ordered by how many they share, with the true match total and the frequencies needed to rank them. Ordering is what makes the cap honest — an unordered slice of 8,865 matches discards the best candidates.';

revoke all on function public.prop_match_design_codes(text[], text[], integer) from public;
grant execute on function public.prop_match_design_codes(text[], text[], integer) to anon, authenticated;
