/**
 * Searching prop's design-code index.
 *
 * THIS IS THE QUERY NO REGISTER OFFERS. Markbase returns a mark's design codes
 * but accepts no parameter to search by one, and USPTO's own search is behind a
 * bot challenge. So prop keeps its own index — `prop_design_index`, one row per
 * mark with its codes in an array — and this module asks it "which marks carry
 * any of these codes?", which is the question a logo search actually needs.
 *
 * COVERAGE IS PART OF EVERY ANSWER. The index holds what ingestion has reached
 * and never the whole register, so every result carries how much was searched.
 * An empty result means "nothing in the indexed set", never "nothing
 * registered" — the same rule that governs an unreachable source elsewhere in
 * prop, and it matters more here because a confident empty answer to "is my
 * logo too close to something?" is the most damaging thing this could say.
 *
 * Read through the browser client: these are public register rows, readable by
 * anon and authenticated alike, so a visitor can check a logo before deciding
 * whether prop is worth an account.
 */
import { ensureClient, isAccountsConfigured } from "./client";

/** One indexed mark. Register facts only. */
export interface IndexedMark {
  serialNumber: string;
  wordMark: string | undefined;
  ownerName: string | undefined;
  status: string | undefined;
  niceClasses: string[];
  /** Undotted six-digit codes, as stored. */
  codes: string[];
}

export interface IndexCoverage {
  /** Marks in the index, across the classes searched. */
  marks: number;
  /** Of those, how many carry any design classification. */
  classified: number;
  /** When the newest of those classes was last refreshed. */
  refreshedAt: string | undefined;
  /** Classes the coverage figures describe. Empty means every class. */
  classes: string[];
}

export interface IndexSearchResult {
  marks: IndexedMark[];
  coverage: IndexCoverage;
  /** True when the index is unreachable — distinct from "found nothing". */
  unavailable: boolean;
}

const EMPTY: IndexSearchResult = {
  marks: [],
  coverage: { marks: 0, classified: 0, refreshedAt: undefined, classes: [] },
  unavailable: true,
};

/** Rows come back with database column names; this is the only place they appear. */
interface IndexRow {
  serial_number: string;
  word_mark: string | null;
  owner_name: string | null;
  status: string | null;
  nice_classes: string[] | null;
  codes: string[] | null;
}

const toMark = (row: IndexRow): IndexedMark => ({
  serialNumber: row.serial_number,
  wordMark: row.word_mark?.trim() || undefined,
  ownerName: row.owner_name?.trim() || undefined,
  status: row.status?.trim() || undefined,
  niceClasses: row.nice_classes ?? [],
  codes: row.codes ?? [],
});

/** Six digits, undotted — the one spelling the database stores. */
const undot = (code: string): string => code.replace(/\D/g, "");

export const isDesignIndexConfigured = isAccountsConfigured;

/**
 * Marks carrying any of these design codes.
 *
 * `overlaps` is Postgres's `&&` against the GIN index, so this stays fast as
 * the index grows — the whole reason the codes live in an array column rather
 * than a join table.
 *
 * Narrowing by class is optional and usually right: a filer knows their own
 * class, and a beaver in class 035 is a far more relevant answer than a beaver
 * in class 007. Omitting it searches every indexed class, which is the correct
 * behaviour when the filer does not know.
 */
export async function findByDesignCodes(
  codes: readonly string[],
  options: { classes?: readonly string[]; limit?: number } = {},
): Promise<IndexSearchResult> {
  const client = await ensureClient();
  const wanted = [...new Set(codes.map(undot).filter((code) => code.length === 6))];
  if (!client || wanted.length === 0) return EMPTY;

  let query = client
    .from("prop_design_index")
    .select("serial_number, word_mark, owner_name, status, nice_classes, codes")
    .overlaps("codes", wanted)
    .limit(Math.min(options.limit ?? 200, 500));

  const classes = (options.classes ?? []).filter(Boolean);
  if (classes.length > 0) query = query.overlaps("nice_classes", classes);

  const { data, error } = await query;
  if (error) {
    console.error("design index search failed", error.message);
    return EMPTY;
  }

  const coverage = await readCoverage(classes);
  return {
    marks: (data ?? []).map((row) => toMark(row as IndexRow)),
    coverage,
    unavailable: false,
  };
}

/**
 * How much of the register the index actually holds.
 *
 * Fetched alongside every search rather than cached, because a stale
 * denominator is worse than none: it would state a coverage figure that no
 * longer matches the rows the same query just returned.
 */
export async function readCoverage(classes: readonly string[] = []): Promise<IndexCoverage> {
  const client = await ensureClient();
  const empty: IndexCoverage = {
    marks: 0,
    classified: 0,
    refreshedAt: undefined,
    classes: [...classes],
  };
  if (!client) return empty;

  let query = client
    .from("prop_design_index_coverage")
    .select("nice_class, marks, classified, refreshed_at");
  if (classes.length > 0) query = query.in("nice_class", [...classes]);

  const { data, error } = await query;
  if (error || !data) return empty;

  let marks = 0;
  let classified = 0;
  let refreshedAt: string | undefined;

  for (const row of data as Array<{
    nice_class: string;
    marks: number;
    classified: number;
    refreshed_at: string;
  }>) {
    marks += row.marks ?? 0;
    classified += row.classified ?? 0;
    // The OLDEST refresh across the classes searched, not the newest: coverage
    // is only as current as its stalest part, and reporting the newest would
    // overstate how fresh the answer is.
    if (!refreshedAt || row.refreshed_at < refreshedAt) refreshedAt = row.refreshed_at;
  }

  return { marks, classified, refreshedAt, classes: [...classes] };
}
