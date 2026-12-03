-- One retrieved trademark record per serial, so a mark page a crawler opens is
-- a database read rather than a metered index request.
--
-- WHY A TABLE. `/mark/{serial}` resolves through a third-party index with a
-- monthly allowance, and the host rewrites cache-control on every page, so no
-- edge keeps a rendered record. A crawler walking a portfolio would spend the
-- month's requests in days and every page after that would say the record could
-- not be retrieved. Held here, the index is asked once per serial per week.
--
-- A ROW IS A CACHE AND SAYS SO: `retrieved_at` is when the index answered, and
-- the page prints that date whenever it serves this copy rather than a fresh
-- answer (§ Live sources rule 4). `record` is the SourceRecord exactly as the
-- mapper produced it — nothing composed, nothing a register did not supply.
-- Only FOUND records are stored: an absent or unreachable answer is never kept,
-- so a failed lookup is never what the next reader gets.

create table if not exists public.prop_mark_records (
  serial text primary key check (serial ~ '^[0-9]{7,8}$'),
  record jsonb not null,
  retrieved_at timestamptz not null default now()
);

alter table public.prop_mark_records enable row level security;

-- Register facts, readable by a visitor; written by the service role alone. A
-- publishable key that could write here could put words on a page indexed as
-- somebody's trademark record.
drop policy if exists prop_mark_records_read on public.prop_mark_records;
create policy prop_mark_records_read on public.prop_mark_records
  for select to anon, authenticated using (true);

-- Supabase grants every new table to anon and authenticated directly; revoked
-- by name (§ Keeping a record).
revoke insert, update, delete, truncate, references, trigger
  on public.prop_mark_records from anon, authenticated;
grant select on public.prop_mark_records to anon, authenticated;
