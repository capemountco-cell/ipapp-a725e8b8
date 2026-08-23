-- The two tables nested inside a case file: its owners and its statements.
--
-- WHY THEY ARRIVE TOGETHER, AND WHY NOW. USPTO's own documentation settles what
-- a probe was going to have to: `<case-file-owners>` and `<case-file-statements>`
-- are CHILDREN OF THE CASE FILE, not separate products. They are inside the very
-- record `scripts/ingest-uspto-bulk.ts` already streams and splits on.
--
-- The expensive thing in this pipeline is the run — 60 GB of XML over many
-- hours — and it is the same run whether it extracts one nested element or
-- three. Landing these as separate passes would have paid that cost three times
-- for data that was in hand on the first.
--
-- WHAT THEY UNBLOCK.
--
-- Owners: the third-party owner search is a SUBSTRING match, which is why prop
-- filters every result by normalized owner key and reports what it excluded.
-- Locally it becomes a real query, and the chain of title becomes countable
-- rather than inferred.
--
-- Statements: the DISCLAIMER, which is the most decision-relevant fact the
-- register holds about a term. "No claim is made to the exclusive right to use
-- ROBOTAXI apart from the mark as shown" is the applicant conceding the word is
-- not theirs — a fact prop can count, never a judgement prop makes. § Out of
-- scope still forbids deciding that a term is descriptive.
--
-- Idempotent, so it can be re-run against a project that already has them.

/*
 * EVERY OWNER, NOT ONLY THE CURRENT ONE.
 *
 * `party_type` is a CHAIN rather than a category — 10 is the original
 * applicant, 11-19 are new owners before publication, 20 is the owner at
 * publication, 21-29 after it, 30 the original registrant, 40+ after
 * registration. So "who owns this now" is the row with the HIGHEST party type
 * for a serial, not a filter on a particular value.
 *
 * Storing the whole chain rather than only that row is what § Domain invariant
 * 3 asks for — deduplication never discards provenance — and it is what makes
 * an assignment count and an ownership conflict derivable locally instead of
 * asserted. The parse costs nothing either way; only the rows differ.
 */
create table if not exists public.prop_mark_owners (
  serial_number text not null,
  -- Two-position numeric. Kept as text because it is a code, not a quantity,
  -- and because leading zeros are how USPTO writes it.
  party_type text not null,
  -- Sequence within one party type: a mark can have joint owners recorded at
  -- the same stage of the chain.
  entry_number text not null,

  name text,
  -- 01 individual, 02 partnership, 03 corporation, and so on. Not relevant for
  -- party type 70, which USPTO says outright.
  legal_entity_type_code text,
  city text,
  state text,
  country text,

  retrieved_at timestamptz not null default now(),

  -- The three together are what USPTO uses to identify an owner record, and
  -- what makes a re-run of one partition an upsert rather than a duplication.
  primary key (serial_number, party_type, entry_number)
);

create index if not exists prop_mark_owners_serial_idx
  on public.prop_mark_owners (serial_number);

-- An owner is searched by fragment ("halcyon"), never by exact string, so the
-- same trigram treatment the spine gives `owner_name`.
create index if not exists prop_mark_owners_name_trgm_idx
  on public.prop_mark_owners using gin (name gin_trgm_ops);

/*
 * THE STATEMENTS THAT CARRY THE DESCRIPTIVENESS SIGNAL.
 *
 * `type_code` is six alphanumeric positions where the first TWO are the
 * category, per USPTO's DTD:
 *
 *   D1  disclaimer with predetermined text — "No claim is made to the
 *       exclusive right to use ___, apart from the mark as shown"
 *   D0  disclaimer, in the applicant's own words
 *   TF  section 2(f) limitation statement
 *   GS  goods and services
 *
 * Which of those the ingest keeps is a RUNTIME choice, not a schema one — see
 * `STATEMENTS` in the ingest. The default is the three descriptiveness codes,
 * because goods-and-services is the bulk of the register's statements by volume
 * and its only consumer is an SEO corpus that does not exist yet.
 */
create table if not exists public.prop_mark_statements (
  serial_number text not null,
  type_code text not null,
  -- Position within the record among statements sharing a type code. A mark can
  -- carry more than one disclaimer, and without this the second would overwrite
  -- the first on upsert.
  ordinal smallint not null default 0,
  statement_text text,

  retrieved_at timestamptz not null default now(),

  primary key (serial_number, type_code, ordinal)
);

create index if not exists prop_mark_statements_serial_idx
  on public.prop_mark_statements (serial_number);

/*
 * Indexed on the CATEGORY, which is the first two positions.
 *
 * Every query here asks "does this mark disclaim anything", never "does it
 * carry type code D10000 specifically" — positions 3-6 vary per statement and
 * are not what anyone filters on. An expression index means the predicate is
 * the same shape as the question.
 */
create index if not exists prop_mark_statements_category_idx
  on public.prop_mark_statements (left(type_code, 2));

alter table public.prop_mark_owners enable row level security;
alter table public.prop_mark_statements enable row level security;

/*
 * READABLE BY EVERYONE, WRITABLE BY NOBODY — the third and fourth tables to
 * take this shape, and the reason has not changed. These are public register
 * facts, so reading is ungated; there is deliberately no write policy of any
 * kind, because a signed-in user who could insert here could put words into a
 * disclaimer prop then presents as USPTO's. Ingestion runs with the service
 * role, which bypasses RLS and therefore needs no policy.
 */
drop policy if exists prop_mark_owners_read on public.prop_mark_owners;
create policy prop_mark_owners_read
  on public.prop_mark_owners for select to anon, authenticated
  using (true);

drop policy if exists prop_mark_statements_read on public.prop_mark_statements;
create policy prop_mark_statements_read
  on public.prop_mark_statements for select to anon, authenticated
  using (true);

grant select on public.prop_mark_owners to anon, authenticated;
grant select on public.prop_mark_statements to anon, authenticated;

/*
 * The current owner of each mark, as a view rather than a stored column.
 *
 * `distinct on` with the chain ordered descending is the whole definition of
 * "current", and keeping it in one place stops every caller re-deriving it —
 * the same argument `normalize.ts` makes for status. A view also cannot drift
 * from the rows underneath it, which a denormalized column would.
 */
create or replace view public.prop_mark_current_owners as
  select distinct on (serial_number)
    serial_number,
    party_type,
    name,
    legal_entity_type_code,
    city,
    state,
    country
  from public.prop_mark_owners
  order by serial_number, party_type desc, entry_number desc;

grant select on public.prop_mark_current_owners to anon, authenticated;

/*
 * What the nested copies hold, stated before any count that rests on them.
 *
 * Same rule as `prop_marks_coverage()`: an empty answer from a half-ingested
 * table reads as "this mark disclaims nothing", which is a finding prop would
 * be inventing. `disclaiming_marks` is the figure the landscape will put in a
 * sentence, so it is counted here rather than derived on a screen.
 */
create or replace function public.prop_mark_extras_coverage()
returns table (
  owner_rows bigint,
  marks_with_owners bigint,
  statement_rows bigint,
  disclaiming_marks bigint,
  section_2f_statements bigint,
  oldest_retrieved_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    (select count(*)::bigint from public.prop_mark_owners),
    (select count(distinct serial_number)::bigint from public.prop_mark_owners),
    (select count(*)::bigint from public.prop_mark_statements),
    (select count(distinct serial_number)::bigint
       from public.prop_mark_statements where left(type_code, 2) in ('D0', 'D1')),
    (select count(*)::bigint
       from public.prop_mark_statements where left(type_code, 2) = 'TF'),
    least(
      (select min(retrieved_at) from public.prop_mark_owners),
      (select min(retrieved_at) from public.prop_mark_statements)
    );
$$;

grant execute on function public.prop_mark_extras_coverage() to anon, authenticated;
