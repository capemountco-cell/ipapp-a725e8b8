-- Recomputes the design index's coverage table FROM THE INDEX.
--
-- WHY A FUNCTION RATHER THAN THE INGESTION SCRIPT DOING IT. The index is the
-- union of every run that ever touched it, so a run's own tally is not the
-- coverage — a pass over three partitions would report a class holding two
-- hundred marks when it holds forty thousand. Counting from the table is the
-- only figure that stays true as ingestion is resumed, re-run, or widened.
--
-- `marks` NEVER GOES DOWN. It is a high-water mark: nothing deletes rows, so a
-- later shallow pass has not un-searched what an earlier deep one covered, and
-- a coverage figure that dropped between runs would read as the register
-- losing records.
--
-- `refreshed_at` moves only for a class that actually has rows. A class with
-- none is left absent from the table entirely rather than written as zero —
-- absent means "not in the denominator", zero would mean "searched and empty",
-- and only the first is true.
--
-- Owner-only. Every caller is the ingestion script holding the service role;
-- `anon` reads the table directly through its own read policy and never needs
-- this.

create or replace function public.prop_refresh_design_coverage()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_classes integer;
begin
  with per_class as (
    select
      nice_class,
      count(*)::integer as classified
    from public.prop_design_index,
         lateral unnest(
           case
             when nice_classes is null or cardinality(nice_classes) = 0
               then array['000']   -- indexed but unclassed; counted separately
             else nice_classes
           end
         ) as nice_class
    where codes is not null and cardinality(codes) > 0
    group by nice_class
  )
  insert into public.prop_design_index_coverage (nice_class, marks, classified, refreshed_at)
  select nice_class, classified, classified, now()
  from per_class
  where nice_class between '001' and '045'
  on conflict (nice_class) do update
    set classified  = excluded.classified,
        -- Never downward. See the note above.
        marks       = greatest(public.prop_design_index_coverage.marks, excluded.classified),
        refreshed_at = now();

  get diagnostics v_classes = row_count;
  return v_classes;
end;
$$;

comment on function public.prop_refresh_design_coverage is
  'prop: recomputes prop_design_index_coverage from prop_design_index. Counts from the table, never from a run''s tally, because the index is the union of every run. marks is a high-water mark and never decreases.';

revoke all on function public.prop_refresh_design_coverage() from public;
grant execute on function public.prop_refresh_design_coverage() to service_role;
