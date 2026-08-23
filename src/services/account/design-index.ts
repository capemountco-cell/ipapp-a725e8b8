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
import type { FrequencySample } from "@/services/live/design-codes";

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
  /**
   * How many marks MATCHED, not how many came back.
   *
   * The two diverged the moment the index got big: one upload matched 8,865
   * marks and the cap returned 200, which the screen then reported as "200
   * marks that share a design element" — a truncation artifact presented as a
   * fact about the register.
   */
  totalMatched: number;
  /**
   * Code frequencies measured across the INDEX, for the codes in play.
   *
   * The shipped prior was captured from 1,947 classified marks and recorded a
   * stylised-lettering code as appearing ONCE, so the ranking treated it as
   * near-unique evidence and put every styled-characters mark at the top. The
   * index is the population actually being searched and is 350 times larger;
   * it is the better sample by every measure.
   */
  frequency: FrequencySample;
  /** True when the index is unreachable — distinct from "found nothing". */
  unavailable: boolean;
}

const EMPTY: IndexSearchResult = {
  marks: [],
  coverage: { marks: 0, classified: 0, refreshedAt: undefined, classes: [] },
  totalMatched: 0,
  frequency: { marks: 0, bySection: new Map(), byCategory: new Map() },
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

/**
 * Splits the flat frequency map into the shape the rarity model reads.
 *
 * Six-digit keys are sections, two-digit keys are categories. Both are needed:
 * section rarity alone still ranks a border as informative, because any ONE
 * border code is uncommon while its category is not.
 */
function toSample(frequency: Record<string, number>, sample: number): FrequencySample {
  const bySection = new Map<string, number>();
  const byCategory = new Map<string, number>();

  for (const [code, count] of Object.entries(frequency)) {
    if (code.length === 6) bySection.set(code, count);
    else if (code.length === 2) byCategory.set(code, count);
  }
  return { marks: sample, bySection, byCategory };
}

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
  options: {
    classes?: readonly string[];
    limit?: number;
    /**
     * How much of the picture each code accounts for, aligned with `codes`.
     *
     * Omit and every code counts the same, which is what the index did before
     * and is wrong for the same reason everywhere: a term the manual answers
     * with six codes then outvotes the subject of the mark three to one.
     */
    weights?: readonly number[];
  } = {},
): Promise<IndexSearchResult> {
  const client = await ensureClient();

  /*
   * Deduplicated with weights kept, which is why this is a loop rather than a
   * `new Set(...)`. Two elements can reach the same code, and their shares are
   * meant to add — dropping the duplicate silently discards the second
   * observation's evidence.
   */
  const mass = new Map<string, number>();
  codes.forEach((raw, index) => {
    const code = undot(raw);
    if (code.length !== 6) return;
    mass.set(code, (mass.get(code) ?? 0) + (options.weights?.[index] ?? 1));
  });

  const wanted = [...mass.keys()];
  if (!client || wanted.length === 0) return EMPTY;

  const classes = (options.classes ?? []).filter(Boolean);

  /*
   * Through an RPC rather than a table select, because the ORDER is the whole
   * point. `codes && wanted limit 200` returns whichever rows Postgres reaches
   * first: at 961 indexed marks the cap rarely bound, at 686,197 it binds hard
   * and an arbitrary 2% of the matches is what gets ranked. The function orders
   * by how many of the wanted codes each mark actually carries, so the cap
   * keeps the best candidates instead of the nearest ones on disk.
   */
  const { data, error } = await client.rpc("prop_match_design_codes", {
    p_codes: wanted,
    p_weights: wanted.map((code) => mass.get(code) ?? 1),
    p_classes: classes.length > 0 ? classes : null,
    /*
     * 500, the function's own ceiling. It was 200, and the correct answer was
     * repeatedly just outside it — Apple Inc.'s exactly-coded marks came back
     * 494th for a picture of an apple. The pool is ranked before it is cut, so
     * a deeper cut costs one larger response and nothing else.
     */
    p_limit: Math.min(options.limit ?? 500, 500),
  });

  if (error || !data) {
    console.error("design index search failed", error?.message);
    return EMPTY;
  }

  const payload = data as {
    total?: number;
    marks?: IndexRow[];
    frequency?: Record<string, number>;
    sample?: number;
  };

  const coverage = await readCoverage(classes);
  return {
    marks: (payload.marks ?? []).map((row) => toMark(row)),
    coverage,
    totalMatched: payload.total ?? 0,
    frequency: toSample(payload.frequency ?? {}, payload.sample ?? 0),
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
