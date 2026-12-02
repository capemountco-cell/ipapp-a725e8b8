/*
 * prop_sitemap_prefixes() — which four-digit serial prefixes the register
 * spine holds, so `/sitemap.xml` lists one file per prefix that has records.
 *
 * A LOOSE INDEX SCAN, NOT A GROUP BY. `select distinct left(serial_number, 4)`
 * reads all twelve million rows, which is past the statement timeout an
 * anonymous caller gets. Asking the primary key "what is the first serial at or
 * after the next prefix" is one index probe per prefix present — a few
 * thousand probes, milliseconds each.
 *
 * ONE ARRAY, NOT A SET OF ROWS. A set-returning function is capped at the
 * project's `max_rows` like any table read, and there can be more prefixes
 * than that. A single text[] is one value.
 *
 * `security invoker` and granted to anon: `prop_marks` is already readable by
 * anon (0011), so this exposes nothing a select could not, and every argument
 * question is moot because it takes none.
 */
create or replace function public.prop_sitemap_prefixes()
returns text[]
language sql
stable
security invoker
set search_path = public
as $$
  with recursive p(pre) as (
    select left(min(serial_number), 4) from public.prop_marks
    union all
    select (
      select left(m.serial_number, 4)
      from public.prop_marks m
      where m.serial_number >= lpad(((p.pre)::int + 1)::text, 4, '0')
      order by m.serial_number
      limit 1
    )
    from p
    where p.pre is not null and p.pre ~ '^\d{4}$' and p.pre <> '9999'
  )
  select coalesce(array_agg(pre order by pre) filter (where pre ~ '^\d{4}$'), '{}')
  from p;
$$;

revoke all on function public.prop_sitemap_prefixes() from public;
grant execute on function public.prop_sitemap_prefixes() to anon, authenticated;
