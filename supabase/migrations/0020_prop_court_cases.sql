-- Federal intellectual-property dockets, held so a case page costs no request.
--
-- WHY A TABLE. CourtListener's free API allows 5 requests a minute, 50 an hour
-- and 125 a day. A case page read live costs three, so one crawler walking
-- forty case pages would spend the day's allowance and every page after it
-- would say the source could not be reached. Held here, a page is a database
-- read, and CourtListener is asked only for what Bird does not yet hold: a
-- refresh of recent filings at most every six hours, and a case's parties the
-- first time its page is opened.
--
-- A ROW IS A CACHE, like `prop_marks`, and says so: `retrieved_at` dates the
-- docket facts and `parties_retrieved_at` dates the party list. `parties` is
-- NULL when they have not been retrieved — never an empty array standing in for
-- "not asked" (§ Live sources rule 6).
--
-- Only what a docket states: caption, court, numbers, dates, nature of suit,
-- cause, judge and the parties with their recorded roles. No pleading text.

create table if not exists public.prop_court_cases (
  docket_id bigint primary key,
  court_id text not null check (court_id ~ '^[a-z0-9]{2,12}$'),
  case_name text not null,
  docket_number text,
  court_name text,
  court_citation text,
  date_filed date,
  date_terminated date,
  nature_of_suit text,
  suit_kind text check (suit_kind in ('trademark', 'patent', 'copyright')),
  cause text,
  judge text,
  parties jsonb,
  parties_retrieved_at timestamptz,
  source_modified date,
  retrieved_at timestamptz not null default now()
);

create index if not exists prop_court_cases_filed on public.prop_court_cases (date_filed desc);
create index if not exists prop_court_cases_kind_filed on public.prop_court_cases (suit_kind, date_filed desc);

alter table public.prop_court_cases enable row level security;

-- Public register facts, readable by a visitor; written by nobody but the
-- service role, which bypasses RLS. A publishable key that could insert here
-- could put a lawsuit nobody filed on a page indexed under somebody's name.
drop policy if exists prop_court_cases_read on public.prop_court_cases;
create policy prop_court_cases_read on public.prop_court_cases
  for select to anon, authenticated using (true);

-- Supabase grants every new table to anon and authenticated directly; a grant
-- nobody wrote is still a grant (§ Keeping a record). Revoked by name.
revoke insert, update, delete, truncate, references, trigger
  on public.prop_court_cases from anon, authenticated;
grant select on public.prop_court_cases to anon, authenticated;

-- When recent filings were last pulled. One row; claimed with a conditional
-- update so two requests arriving together refresh once.
create table if not exists public.prop_court_sync (
  id int primary key check (id = 1),
  last_run_at timestamptz not null default 'epoch'
);
insert into public.prop_court_sync (id) values (1) on conflict (id) do nothing;

alter table public.prop_court_sync enable row level security;
revoke all on public.prop_court_sync from anon, authenticated;
