-- A design-code index of the trademark register.
--
-- WHY THIS TABLE EXISTS. No public index can be QUERIED by design code. Markbase
-- returns `design_search_codes` on a record but accepts no parameter to search
-- by one, and USPTO's own TMSearch sits behind a bot challenge prop will not
-- work around. So prop could never ask the question that matters most here —
-- "which registered marks are classified as beavers?" — and had to retrieve a
-- pool by class and hope the answer was inside it. Tested honestly, it usually
-- was not: a 200-mark class pool contained no beaver at all.
--
-- This table is that missing query. One row per mark, its codes in an array, a
-- GIN index over them, so `codes && array['030902']` returns every indexed mark
-- carrying that code in milliseconds.
--
-- WHAT IT HOLDS, AND WHAT THAT MEANS. Public register facts only: a serial
-- number, the mark text, the recorded owner, its classes and its design codes.
-- Nothing here is user data and nothing is private — it is a local copy of a
-- public register, kept so it can be searched in a way the source cannot be.
--
-- THE COVERAGE RULE. This index is ALWAYS partial. It holds what ingestion has
-- reached, never the whole register, and a search against it is a search of
-- what prop has indexed. `prop_design_index_coverage` exists so every screen
-- can say so — an empty result here means "not in the indexed set", never "not
-- registered", and CLAUDE.md's not-checked rule applies with full force.
--
-- Idempotent, so it can be re-run against a project that already has it.

create table if not exists public.prop_design_index (
  -- USPTO's serial number identifies an application uniquely and permanently.
  serial_number text primary key,
  word_mark text,
  owner_name text,
  -- Normalized status, as `tm-status-codes.ts` resolves it. Stored rather than
  -- derived so a query can exclude dead marks without a second lookup.
  status text,
  nice_classes text[] not null default '{}',
  -- Six-digit codes, undotted, exactly as the index supplies them: '030902'.
  -- Undotted deliberately — one spelling in the database means a query never
  -- has to guess which form was stored.
  codes text[] not null,
  -- When this row was last refreshed from the source, so staleness is visible
  -- rather than assumed.
  indexed_at timestamptz not null default now()
);

/*
 * GIN over the arrays. This is the whole point of the table.
 *
 * A btree index cannot answer "rows whose codes array overlaps this one" — it
 * would fall back to a sequential scan over millions of rows, which is slower
 * than the API call this table replaced. GIN indexes each element, so `&&` and
 * `@>` are index lookups.
 */
create index if not exists prop_design_index_codes_idx
  on public.prop_design_index using gin (codes);

create index if not exists prop_design_index_classes_idx
  on public.prop_design_index using gin (nice_classes);

-- Ingestion resumes by class, so it needs to know what it already has.
create index if not exists prop_design_index_indexed_at_idx
  on public.prop_design_index (indexed_at);

/*
 * How much of the register is actually in here.
 *
 * Read by every screen that searches the index, because a result set is
 * meaningless without its denominator. A single row keyed by class, updated by
 * ingestion, so a screen can say "3,412 marks indexed in class 035, last
 * refreshed on the 14th" instead of implying it searched the register.
 */
create table if not exists public.prop_design_index_coverage (
  nice_class text primary key,
  marks integer not null default 0,
  -- Of those, how many carried any design classification. The rest are
  -- standard-character marks, which cannot match a design code at all.
  classified integer not null default 0,
  refreshed_at timestamptz not null default now()
);

alter table public.prop_design_index enable row level security;
alter table public.prop_design_index_coverage enable row level security;

/*
 * READABLE BY EVERYONE, WRITABLE BY NOBODY.
 *
 * These rows are public register facts, so there is no reason to gate reading
 * them behind an account — a visitor checking a logo before signing up is
 * exactly the flow this serves.
 *
 * Writes are a different matter and belong to ingestion alone, which runs with
 * the service role. The service role bypasses RLS entirely, so it needs no
 * policy here; granting insert or update to `authenticated` would let any
 * signed-in user write rows into what the product presents as the register.
 * The absence of a write policy is deliberate and load-bearing.
 */
drop policy if exists prop_design_index_read on public.prop_design_index;
create policy prop_design_index_read
  on public.prop_design_index for select to anon, authenticated
  using (true);

drop policy if exists prop_design_index_coverage_read on public.prop_design_index_coverage;
create policy prop_design_index_coverage_read
  on public.prop_design_index_coverage for select to anon, authenticated
  using (true);

-- SELECT only. A table created by raw SQL carries no grants at all, so this is
-- required in addition to the policies above — see 0001 for why that trap is
-- worth naming twice.
grant select on public.prop_design_index to anon, authenticated;
grant select on public.prop_design_index_coverage to anon, authenticated;
