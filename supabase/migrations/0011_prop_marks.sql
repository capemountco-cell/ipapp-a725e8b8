-- The register spine: one row per US trademark serial number.
--
-- WHY THIS TABLE EXISTS. `prop_design_index` answered one question — "which
-- marks carry this design code?" — and answered it by keeping the 20% of the
-- register that has design codes at all. Everything else prop asks the register
-- still goes through a third-party index on an open tier of a thousand requests
-- a month, whose `/search` is a fuzzy match and whose `total_hits` saturates at
-- exactly 1000. That ceiling is why the mark landscape can state what it
-- counted and where it stopped, but never a true total.
--
-- USPTO publishes the whole register as XML and prop already streams it. This
-- table is the same pipeline keeping every record instead of one in five.
--
-- WHAT IT UNBLOCKS, IN ORDER OF HOW MUCH IT MATTERS.
--
-- 1. An EXACT term count. `matchTerm` is a phrase rule over whole words, so it
--    has always run in TypeScript over whatever a fuzzy page-walk handed it.
--    Over this table the candidate set is the whole register, and the count
--    stops being bounded by someone else's pagination.
-- 2. The DESCRIPTIVENESS signal. The register flags below are USPTO recording
--    that a mark was found merely descriptive — a fact, not prop's judgement,
--    which is the only form in which this product may carry it.
-- 3. Quota. Owner search, mark search and serial lookup become local queries.
--
-- WHAT IT IS NOT. Not a replacement for a live retrieval. Every row here was
-- read out of an annual snapshot on a date this table records; `retrieved_at`
-- and `source_edition` exist so a screen can say which, and so § Live sources
-- rule 6 keeps working — a row from here is a cache, and the product's whole
-- promise is that it never presents a cache as a fresh retrieval.
--
-- IT DOES NOT REPLACE `prop_design_index` YET. The design codes are written to
-- both tables during the overlap, deliberately: the logo search is the one flow
-- where retrieval quality decides whether an answer is possible at all, and
-- swapping its source before this table is populated and verified would leave a
-- window with no index behind it. Cutover is its own change.
--
-- Idempotent, so it can be re-run against a project that already has it.

create table if not exists public.prop_marks (
  -- USPTO's serial number identifies an application uniquely and permanently.
  -- Text, not a number: it is an identifier, leading zeros are meaningful, and
  -- nothing ever does arithmetic on it.
  serial_number text primary key,

  word_mark text,
  -- The FIRST recorded owner. The chain of title is a different question and a
  -- different table; this column answers "whose name is on the filing".
  owner_name text,

  -- USPTO's own numeric status code, unresolved. Stored raw because
  -- `tm-status-codes.ts` is the single place a code becomes a status, and a
  -- second opinion baked into the database would be one more thing to keep in
  -- step. § Domain invariant 5 applies to a column as much as to a module.
  status_code text,

  registration_number text,
  filing_date date,
  registration_date date,
  abandonment_date date,

  -- Standard character / stylised / design-only, as USPTO codes it. Separates
  -- wordmarks from logos without joining anything.
  mark_drawing_code text,

  nice_classes text[] not null default '{}',
  -- Six-digit codes, undotted, exactly as `prop_design_index` stores them:
  -- '030902'. One spelling in the database means a query never has to guess.
  design_codes text[] not null default '{}',

  /*
   * THE DESCRIPTIVENESS SIGNAL.
   *
   * These five booleans are USPTO recording that a mark was found merely
   * descriptive, in the register's own vocabulary. They are the difference
   * between prop reporting a fact and prop making a legal judgement, which
   * § Out of scope forbids outright: prop never decides that a term is
   * descriptive, it counts how often the register already said so.
   *
   * `supplemental_register` is the strongest of them — a mark sits there
   * BECAUSE it was refused the Principal Register and the applicant accepted
   * the consolation prize. `section_2f` is the applicant conceding the mark is
   * not inherently distinctive and arguing it earned meaning through use.
   *
   * Defaulted false rather than nullable: USPTO omits the element when the
   * answer is no, so absence is a real answer here and not a gap.
   */
  supplemental_register boolean not null default false,
  supplemental_register_amended boolean not null default false,
  principal_register_amended boolean not null default false,
  section_2f boolean not null default false,
  section_2f_in_part boolean not null default false,

  /*
   * SPELLING WITHOUT PUNCTUATION OR SPACES, which is what `matchTerm` compares.
   *
   * That rule folds a mark to its letters and digits and asks whether a run of
   * its words spells the term — so "BUC-EE'S" and "buc ees" have to compare
   * equal. Generated rather than written by the ingest so it can never drift
   * from the column it is derived from, and stored rather than virtual so it
   * can be indexed.
   *
   * A `LIKE '%needle%'` against this is a SUPERSET of what `matchTerm` accepts:
   * it also matches mid-word, which the phrase rule then rejects. That is the
   * correct division — retrieval should over-fetch and the pure module should
   * decide, exactly as the design search already ranks within a retrieved pool.
   */
  mark_squashed text generated always as (
    lower(regexp_replace(coalesce(word_mark, ''), '[^a-zA-Z0-9]+', '', 'g'))
  ) stored,

  -- WHICH SNAPSHOT THIS ROW CAME FROM, and when it was read. Not decoration:
  -- these two columns are what let a screen date a claim rather than implying
  -- it was retrieved just now.
  source_edition text,
  retrieved_at timestamptz not null default now()
);

/*
 * Trigram GIN over the squashed spelling.
 *
 * A btree cannot answer `LIKE '%robotaxi%'` — the leading wildcard defeats it
 * and the plan falls back to a sequential scan over twelve million rows. A
 * trigram index makes an unanchored substring match an index lookup, which is
 * the whole reason a term search can run locally at all.
 *
 * `pg_trgm` is already installed in this project; `if not exists` keeps this
 * migration runnable against one where it is not.
 */
create extension if not exists pg_trgm;

create index if not exists prop_marks_squashed_trgm_idx
  on public.prop_marks using gin (mark_squashed gin_trgm_ops);

-- Owner search, once it moves off the third-party index. Trigram again, because
-- an owner is searched by fragment ("halcyon") and not by exact string.
create index if not exists prop_marks_owner_trgm_idx
  on public.prop_marks using gin (owner_name gin_trgm_ops);

create index if not exists prop_marks_design_codes_idx
  on public.prop_marks using gin (design_codes);

create index if not exists prop_marks_nice_classes_idx
  on public.prop_marks using gin (nice_classes);

-- A landscape splits its result by status, so the bucket filter is worth an
-- index of its own rather than a filter applied after retrieval.
create index if not exists prop_marks_status_idx
  on public.prop_marks (status_code);

-- Staleness is read per-run and per-screen, so it is queried, not just stored.
create index if not exists prop_marks_retrieved_at_idx
  on public.prop_marks (retrieved_at);

alter table public.prop_marks enable row level security;

/*
 * READABLE BY EVERYONE, WRITABLE BY NOBODY — the same shape as
 * `prop_design_index` and for the same reason, which is worth restating rather
 * than cross-referencing because getting it wrong here is worse.
 *
 * These are public register facts and a visitor checking a name before signing
 * up is exactly the flow this serves, so reading is ungated. There is
 * deliberately NO write policy of any kind: a signed-in user who could insert
 * here could put anything into what the product presents as the register, and
 * this table is larger and more load-bearing than the design index ever was.
 * Ingestion runs with the service role, which bypasses RLS and therefore needs
 * no policy.
 */
drop policy if exists prop_marks_read on public.prop_marks;
create policy prop_marks_read
  on public.prop_marks for select to anon, authenticated
  using (true);

-- A table created by raw SQL carries no grants at all, so the policy above is
-- necessary and not sufficient. See 0001 for why this trap is named every time.
grant select on public.prop_marks to anon, authenticated;

/*
 * What the local copy actually holds.
 *
 * A count with no denominator is the failure this codebase keeps meeting from
 * new directions, and it would be at its worst here: an empty answer from a
 * half-ingested register reads as "no mark is registered under that name",
 * which is the most damaging thing this product could say. Every screen that
 * reads `prop_marks` must be able to state how much of the register is in it
 * and how old that is.
 *
 * `oldest_retrieved_at` rather than the newest, deliberately — a copy is only
 * as current as its stalest part, the same rule `prop_design_index_coverage`
 * follows for classes.
 *
 * `security definer` with a pinned `search_path`: the function reads a table
 * whose RLS allows select anyway, so this grants nothing extra, and pinning the
 * path is what stops a caller's own `search_path` deciding which `prop_marks`
 * gets counted.
 */
create or replace function public.prop_marks_coverage()
returns table (
  marks bigint,
  with_design_codes bigint,
  supplemental bigint,
  section_2f bigint,
  editions text[],
  oldest_retrieved_at timestamptz,
  newest_retrieved_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    count(*)::bigint,
    count(*) filter (where cardinality(design_codes) > 0)::bigint,
    count(*) filter (where supplemental_register or supplemental_register_amended)::bigint,
    /*
     * `prop_marks.section_2f` is QUALIFIED because this function's own OUT
     * parameter is called `section_2f` too, and an unqualified reference
     * resolves to the output column rather than to the table — which is a
     * `column reference is ambiguous` error at creation time, and would be a
     * silently wrong count if Postgres had resolved it the other way.
     */
    count(*) filter (where prop_marks.section_2f or section_2f_in_part)::bigint,
    coalesce(array_agg(distinct source_edition) filter (where source_edition is not null), '{}'),
    min(retrieved_at),
    max(retrieved_at)
  from public.prop_marks;
$$;

grant execute on function public.prop_marks_coverage() to anon, authenticated;
