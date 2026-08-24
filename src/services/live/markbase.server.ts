/**
 * Markbase requests. Server-only: this module reads the credential.
 *
 * Every request goes through `http.server.ts`, which times out, retries only
 * transient failures and redacts `x-api-key` from any error it raises.
 *
 * The mappers live in `markbase.ts` and are pure, so they are testable against
 * captured fixtures without a network.
 */
import type { SourceRecord } from "@/domain/types";
import { requestJson } from "./http.server";
import type {
  AdvancedFilters,
  DesignMatch,
  DesignSearchResult,
  MarkbaseClearanceResponse,
  MarkbaseOwnerResponse,
  MarkbaseRecord,
  MarkbaseSearchResponse,
  MarkbaseSuggestResponse,
  MarkbaseTimelineResponse,
  MarkSuggestion,
  SimilarMark,
  TrademarkOwnerGroup,
} from "./markbase";
import {
  REGISTER_FREQUENCY,
  codeRarity,
  designSimilarity,
  markDrawingUrl,
  parseDesignCodes,
  sharedDesign,
} from "./design-codes";
import { resolveTrademarkStatusCode } from "./tm-status-codes";
import {
  MAX_MARKS_PER_SEARCH,
  groupTrademarkOwners,
  isSaturated,
  ownerRecordTotal,
  parseClasses,
  toSimilarMarks,
  toSuggestions,
  toTrademarkRecords,
} from "./markbase";

/**
 * Cap on marks pulled into one profile. A portfolio larger than this is
 * truncated and the caller is told by how much, rather than shown a silently
 * short list.
 */
export const TRADEMARK_LIMITS = {
  marks: 200,
  /** Page size requested. The tier clamps it — see `fetchTrademarkPortfolio`. */
  pageSize: 100,
  /**
   * Pages fetched for one profile.
   *
   * The open tier returns 10 rows a page against a 1,000-request MONTH, so an
   * uncapped walk of one large portfolio could spend a fifth of the quota and
   * leave every later search unable to run at all. Twelve pages retrieves the
   * 200-mark cap in two requests on a keyed plan, or 120 marks on the open
   * tier — and either way `truncated` says what was left.
   */
  maxPages: 12,
  /**
   * Individual lookups attempted when the batch endpoint is unavailable.
   *
   * Deliberately below the open tier's 30-per-minute rate limit. Firing 50
   * sequential lookups there would spend the whole minute's allowance and then
   * start failing partway down the list — which reads as "these marks do not
   * exist" rather than "prop ran out of requests". Better to do fewer and say
   * how many were left.
   */
  serialFallback: 20,
} as const;

async function markbase<T>(
  path: string,
  params: Record<string, string | undefined>,
  signal?: AbortSignal | undefined,
): Promise<T> {
  const { markbaseBaseUrl, markbaseHeaders } = await import("./credentials.server");
  const url = new URL(path, markbaseBaseUrl());
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") url.searchParams.set(key, value);
  }

  return requestJson<T>(url.toString(), {
    headers: markbaseHeaders(),
    signal,
    timeoutMs: 25_000,
  });
}

/**
 * One page of a paged search, with an empty page confirmed before it is
 * believed.
 *
 * THE INDEX INTERMITTENTLY ANSWERS `200 {"hits": []}` UNDER LOAD. Established
 * by probing: a request for page 1 of class 009 came back with nothing, and the
 * same request returned ten rows on each of six immediate retries. There is no
 * error, no status code and no field that distinguishes that blip from a
 * genuine end of results.
 *
 * Every paging loop here stops on an empty page, because that is what the end
 * of a result set looks like. So a blip on page 1 reported a real owner's
 * portfolio as EMPTY, and a blip on page 4 reported a portion of one as all of
 * it — silently, which is the part that matters: `truncated` stays false
 * because as far as the loop knows it read everything.
 *
 * `http.server.ts` cannot catch this. Its retry covers transport failures and
 * 5xx; a 200 carrying a well-formed empty result is not a failure by any HTTP
 * measure, and only a caller that knows this index's behaviour can tell.
 *
 * Asking once more is enough, and costs one extra request per completed paging
 * run — the page that legitimately ends a result set is asked for twice. A page
 * that is empty twice really is the end.
 */
async function markbasePage<T extends { hits?: unknown[] | undefined }>(
  path: string,
  params: Record<string, string | undefined>,
  signal?: AbortSignal | undefined,
): Promise<T> {
  const first = await markbase<T>(path, params, signal);
  if ((first.hits ?? []).length > 0) return first;

  // A failed confirmation leaves the original answer standing: this is a
  // second opinion on an empty page, not a reason to fail a search that
  // already returned.
  return await markbase<T>(path, params, signal).catch(() => first);
}

/* ---------- portfolio ---------- */

export interface TrademarkPortfolio {
  records: SourceRecord[];
  /** Total the index reports for the owner, recovered from its status facets. */
  totalMatched: number;
  skipped: number;
  otherOwners: number;
  otherOwnerNames: string[];
  unresolvedStatuses: number;
  truncated: boolean;
}

const EMPTY: TrademarkPortfolio = {
  records: [],
  totalMatched: 0,
  skipped: 0,
  otherOwners: 0,
  otherOwnerNames: [],
  unresolvedStatuses: 0,
  truncated: false,
};

/**
 * Every mark recorded to one owner, up to the profile cap.
 *
 * Paged, because no tier returns a whole portfolio in one response. How the
 * page size is discovered rather than assumed is the subtle part — see below.
 */
export async function fetchTrademarkPortfolio(
  input: { entityId: string; ownerKey: string; retrievedAt: string; displayName?: string },
  signal?: AbortSignal | undefined,
): Promise<TrademarkPortfolio> {
  /*
   * Queried with the owner's display spelling where one is known, because
   * `/owner` matches the recorded string rather than a normalization key. The
   * key is the fallback and is deliberately punctuation-free, so it still
   * catches "Halcyon Tech Inc" where "Halcyon Tech, Inc." would miss. Precision
   * comes back from the owner filter in `toTrademarkRecords`, which reports
   * what it excluded either way.
   */
  const name = (input.displayName ?? input.ownerKey).trim();
  if (!name) return EMPTY;

  const hits: MarkbaseRecord[] = [];
  let reportedTotal = 0;

  /*
   * THE PAGE SIZE IS NOT THE PAGE SIZE YOU ASKED FOR.
   *
   * `limit` is documented up to 100, but the tier clamps it: on the open tier a
   * page comes back with 10 rows however large a limit is sent. Treating the
   * requested size as the real one makes the first page look short, which reads
   * as "the index has no more" — and prop would retrieve 10 of an owner's 402
   * marks and present them as the portfolio.
   *
   * So the real page size is LEARNED from the first response, and paging
   * continues while pages keep arriving full. `maxPages` is what stops a single
   * large portfolio from spending a whole month's quota ten rows at a time.
   */
  let pageSize = 0;

  for (let page = 1; page <= TRADEMARK_LIMITS.maxPages; page += 1) {
    const response = await markbasePage<MarkbaseOwnerResponse>(
      "/owner",
      { name, page: String(page), limit: String(TRADEMARK_LIMITS.pageSize) },
      signal,
    );

    const pageHits = response.hits ?? [];
    if (page === 1) {
      reportedTotal = ownerRecordTotal(response);
      pageSize = pageHits.length;
    }
    hits.push(...pageHits);

    // Stop on a short or empty page — the index has nothing more — or once the
    // profile cap is reached, or once everything the facets promised is in.
    if (pageHits.length === 0 || pageHits.length < pageSize) break;
    if (hits.length >= TRADEMARK_LIMITS.marks || hits.length >= reportedTotal) break;
  }

  const capped = hits.slice(0, TRADEMARK_LIMITS.marks);
  const mapped = toTrademarkRecords({ hits: capped }, input);

  return {
    ...mapped,
    totalMatched: Math.max(reportedTotal, hits.length),
    // True whenever the owner holds more than prop retrieved, whatever stopped
    // it — the profile cap, the page budget, or the tier's own page size.
    truncated: reportedTotal > capped.length,
  };
}

/* ---------- entity resolution ---------- */

/**
 * Resolves a query to trademark owners.
 *
 * Both endpoints are searched because they answer different questions. `/owner`
 * finds a company by its own name; `/search` finds it by something it BRANDS —
 * which is how a search for "Instagram" reaches Instagram, LLC. Most people
 * search a brand, not a registered legal name.
 *
 * A failure on either side degrades the candidate list rather than emptying it.
 */
export async function resolveTrademarkOwners(
  query: string,
  signal?: AbortSignal | undefined,
): Promise<TrademarkOwnerGroup[]> {
  const term = query.trim();
  if (term.length < 2) return [];

  const [byOwner, byMark] = await Promise.all([
    markbase<MarkbaseOwnerResponse>(
      "/owner",
      { name: term, limit: String(TRADEMARK_LIMITS.pageSize) },
      signal,
    ).catch(() => ({}) as MarkbaseOwnerResponse),
    markbase<MarkbaseSearchResponse>(
      "/search",
      { q: term, limit: String(TRADEMARK_LIMITS.pageSize) },
      signal,
    ).catch(() => ({}) as MarkbaseSearchResponse),
  ]);

  // Deduplicated by serial number: a mark can match both searches, and counting
  // it twice would inflate the portfolio size shown on the candidate card.
  const seen = new Set<string>();
  const hits = [...(byOwner.hits ?? []), ...(byMark.hits ?? [])].filter((row) => {
    const serial = row.serial_number?.trim();
    if (!serial || seen.has(serial)) return false;
    seen.add(serial);
    return true;
  });

  return groupTrademarkOwners({ hits });
}

/* ---------- similar marks ---------- */

/**
 * Marks whose text resembles a proposed one, across every owner.
 *
 * Deliberately unfiltered by owner: a conflicting mark matters precisely
 * because somebody else holds it. This is a look at the register, not a
 * clearance opinion — the index's own risk verdict is dropped in the mapper,
 * and the caller states what the similarity figure is and is not.
 */
export async function searchMarkText(
  mark: string,
  retrievedAt: string,
  signal?: AbortSignal | undefined,
): Promise<SourceRecord[]> {
  const term = mark.trim();
  if (term.length < 2) return [];

  const response = await markbase<MarkbaseSearchResponse>(
    "/search",
    { q: term, limit: String(TRADEMARK_LIMITS.pageSize) },
    signal,
  );

  return toTrademarkRecords(
    { hits: (response.hits ?? []).slice(0, TRADEMARK_LIMITS.marks) },
    { entityId: "tm-similarity", retrievedAt },
  ).records;
}

/** The index's own similarity ranking for a proposed mark, risk label removed. */
export async function similarMarks(
  mark: string,
  options: { classCode?: string | undefined; limit?: number } = {},
  signal?: AbortSignal | undefined,
): Promise<SimilarMark[]> {
  const term = mark.trim();
  if (term.length < 2) return [];

  const response = await markbase<MarkbaseClearanceResponse>(
    "/clearance",
    { mark: term, class: options.classCode, limit: String(options.limit ?? 20) },
    signal,
  );

  return toSimilarMarks(response);
}

/* ---------- autocomplete ---------- */

/** Typeahead for the search box. The index caps this at 10. */
export async function suggestMarks(
  query: string,
  signal?: AbortSignal | undefined,
): Promise<MarkSuggestion[]> {
  const term = query.trim();
  if (term.length < 2) return [];

  const response = await markbase<MarkbaseSuggestResponse>(
    "/suggest",
    { q: term, limit: "10" },
    signal,
  );

  return toSuggestions(response);
}

/* ---------- advanced search ---------- */

export interface MarkSearchResult {
  /** The mark text searched for, echoed back so a row can be tied to its query. */
  query: string;
  records: SourceRecord[];
  /** What the index reports. Saturates — see `saturated`. */
  totalMatched: number;
  /** True when `totalMatched` is the index ceiling and so means "at least". */
  saturated: boolean;
  /** Set when this one query failed while others succeeded. */
  error?: string;
}

/**
 * One mark, with filters.
 *
 * Every filter here is a documented `/search` parameter. Nothing is applied
 * client-side afterwards, so the total the index reports and the rows prop
 * shows describe the same query.
 */
export async function searchMark(
  query: string,
  filters: AdvancedFilters,
  retrievedAt: string,
  limit: number,
  signal?: AbortSignal | undefined,
): Promise<MarkSearchResult> {
  const response = await markbase<MarkbaseSearchResponse>(
    "/search",
    {
      q: query,
      status_code: filters.statusCode,
      international_code: filters.internationalCode,
      filing_date_from: filters.filingDateFrom,
      filing_date_to: filters.filingDateTo,
      owner_country: filters.ownerCountry,
      owner_state: filters.ownerState,
      sort: filters.sort,
      limit: String(limit),
    },
    signal,
  );

  return {
    query,
    records: toTrademarkRecords(
      { hits: response.hits ?? [] },
      { entityId: "tm-search", retrievedAt },
    ).records,
    totalMatched: response.total_hits ?? 0,
    saturated: isSaturated(response.total_hits),
  };
}

/**
 * Several marks in one submission.
 *
 * NOT the index's `/trademark/batch` endpoint, which takes serial NUMBERS and
 * is gated behind its Scale plan — verified, it answers
 * `{"error":"batch lookups require the Scale plan"}`. Searching by mark text is
 * a different operation and has no batch form at all, so this is one request
 * per mark, run with a small concurrency so a long list does not arrive as a
 * burst against the rate limit.
 *
 * One mark failing does not fail the submission: that result carries its error
 * and the rest return normally. A list of fifty marks where the fourth times
 * out should still answer for the other forty-nine.
 */
export async function searchMarks(
  queries: string[],
  filters: AdvancedFilters,
  retrievedAt: string,
  options: { limit?: number; concurrency?: number } = {},
  signal?: AbortSignal | undefined,
): Promise<MarkSearchResult[]> {
  const marks = queries.slice(0, MAX_MARKS_PER_SEARCH);
  const limit = options.limit ?? 10;
  const concurrency = Math.max(1, options.concurrency ?? 4);

  const results: MarkSearchResult[] = new Array(marks.length);
  let cursor = 0;

  const worker = async (): Promise<void> => {
    for (;;) {
      const index = cursor;
      cursor += 1;
      const query = marks[index];
      if (query === undefined) return;

      try {
        results[index] = await searchMark(query, filters, retrievedAt, limit, signal);
      } catch (error) {
        results[index] = {
          query,
          records: [],
          totalMatched: 0,
          saturated: false,
          error: error instanceof Error ? error.message : "This mark could not be searched.",
        };
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, marks.length) }, worker));
  return results;
}

/* ---------- serial-number batch ---------- */

export interface SerialLookupResult {
  records: SourceRecord[];
  /** Serials the index holds no record for. */
  notFound: string[];
  /** Serials not looked up at all, because the fallback path has a lower cap. */
  notChecked: string[];
  /** True when the plan allowed the real batch endpoint. */
  batched: boolean;
}

/**
 * Up to 50 marks by serial number.
 *
 * Tries `/trademark/batch` first and falls back to individual lookups when the
 * plan rejects it. The fallback is capped well below the batch ceiling and
 * reports what it skipped on `notChecked` — a partial answer presented as a
 * complete one is the failure this whole codebase is arranged to prevent, and a
 * silently short list of marks reads exactly like "the rest do not exist".
 */
export async function lookupSerials(
  serials: string[],
  retrievedAt: string,
  signal?: AbortSignal | undefined,
): Promise<SerialLookupResult> {
  const wanted = [...new Set(serials.map((s) => s.trim()).filter(Boolean))].slice(
    0,
    MAX_MARKS_PER_SEARCH,
  );
  if (wanted.length === 0) {
    return { records: [], notFound: [], notChecked: [], batched: false };
  }

  const { markbaseBaseUrl, markbaseHeaders } = await import("./credentials.server");

  try {
    const response = await requestJson<{ hits?: MarkbaseRecord[]; results?: MarkbaseRecord[] }>(
      new URL("/trademark/batch", markbaseBaseUrl()).toString(),
      {
        method: "POST",
        headers: { ...markbaseHeaders(), "Content-Type": "application/json" },
        body: { serial_numbers: wanted },
        signal,
        timeoutMs: 30_000,
        // A metered POST is never retried. See CLAUDE.md § Live sources rule 5.
        retries: 0,
      },
    );

    const hits = response.hits ?? response.results ?? [];
    const { records } = toTrademarkRecords({ hits }, { entityId: "tm-batch", retrievedAt });
    const found = new Set(records.map((r) => r.applicationNumber));

    return {
      records,
      notFound: wanted.filter((s) => !found.has(s)),
      notChecked: [],
      batched: true,
    };
  } catch {
    // Falls through to individual lookups. The plan rejection and a transport
    // failure are handled identically on purpose: either way the batch did not
    // happen, and the caller needs records rather than a diagnosis.
  }

  const checked = wanted.slice(0, TRADEMARK_LIMITS.serialFallback);
  const notChecked = wanted.slice(TRADEMARK_LIMITS.serialFallback);

  const settled = await Promise.all(
    checked.map((serial) =>
      markbase<MarkbaseRecord>(`/trademark/${encodeURIComponent(serial)}`, {}, signal)
        .then((row) => ({ serial, row }))
        .catch(() => ({ serial, row: undefined })),
    ),
  );

  const hits = settled
    .map((entry) => entry.row)
    .filter((row): row is MarkbaseRecord => row !== undefined);
  const { records } = toTrademarkRecords({ hits }, { entityId: "tm-batch", retrievedAt });
  const found = new Set(records.map((r) => r.applicationNumber));

  return {
    records,
    notFound: checked.filter((s) => !found.has(s)),
    notChecked,
    batched: false,
  };
}

/**
 * ONE mark, by its serial number.
 *
 * Separate from `lookupSerials` rather than a list of one, because that
 * function opens with `/trademark/batch` — a metered POST gated behind the
 * Scale plan, so below it every single-serial lookup would pay a rejected
 * request before doing the thing that works. A record sheet opens on a tap;
 * doubling its requests to reuse a batch path it can never take is the wrong
 * trade.
 *
 * THE OUTCOME IS FOUR-STATE, AND COLLAPSING IT WOULD BREAK RULE 6. "The index
 * answered and holds nothing under this serial" and "the request did not
 * complete" look identical from a caller that only gets `undefined` back, and
 * presenting the second as the first is the not-checked-reported-as-zero
 * failure § Live sources exists to prevent — here it would tell a reader a
 * mark they are looking at does not exist. A 404 is the index ANSWERING;
 * anything else is a gap.
 *
 * `unpresentable` is the fourth because `toTrademarkRecords` drops a row with
 * no serial, mark text or owner, and a design-only mark legitimately has no
 * word mark. That record EXISTS — prop simply has nothing to title it with,
 * which is a different sentence from "no such mark" and gets said differently.
 */
export type SerialRecordLookup =
  | { outcome: "found"; record: SourceRecord }
  | { outcome: "absent" }
  | { outcome: "unpresentable" }
  | { outcome: "unavailable" };

/** Namespaced like every other synthetic grouping here (`tm-batch`, `tm-landscape`). */
export const TM_RECORD_ENTITY = "tm-record";

export async function lookupSerial(
  serial: string,
  retrievedAt: string,
  signal?: AbortSignal | undefined,
): Promise<SerialRecordLookup> {
  const id = serial.trim();
  if (!id) return { outcome: "absent" };

  let row: MarkbaseRecord;
  try {
    row = await markbase<MarkbaseRecord>(`/trademark/${encodeURIComponent(id)}`, {}, signal);
  } catch (error) {
    const status = (error as { status?: number }).status;
    return status === 404 ? { outcome: "absent" } : { outcome: "unavailable" };
  }

  const { records } = toTrademarkRecords(
    { hits: [row] },
    { entityId: TM_RECORD_ENTITY, retrievedAt },
  );
  const record = records[0];
  return record ? { outcome: "found", record } : { outcome: "unpresentable" };
}

/* ---------- design-code similarity ---------- */

/**
 * Marks whose design classification resembles one given mark's.
 *
 * THE HONEST LIMIT, AND IT IS THE WHOLE DESIGN OF THIS FUNCTION. The index
 * cannot be queried by design code — every parameter spelling was tried and
 * rejected — so there is no way to ask it for "marks classified like this one".
 * What prop can do is pull a pool of marks from the same Nice class, read the
 * classifications already on those records, and rank within the pool.
 *
 * That means this NEVER finds the most similar marks in the register. It finds
 * the most similar marks among the several hundred it retrieved. `poolSize` and
 * `poolWithCodes` travel out with the result precisely so the caller can say
 * so, because a ranked list with a hidden denominator is exactly the kind of
 * confident, partial answer this product exists not to give.
 */
/**
 * Raw index rows for a text search.
 *
 * Returns records rather than `SourceRecord`s because the caller ranks on
 * `design_search_codes`, which canonicalization does not carry — an asset is a
 * right, and a design classification is a property of the drawing on one
 * application rather than of the right itself.
 */
export async function searchMarkRecords(
  query: string,
  limit: number,
  signal?: AbortSignal | undefined,
): Promise<MarkbaseRecord[]> {
  const term = query.trim();
  if (term.length < 2) return [];

  const response = await markbasePage<MarkbaseSearchResponse>(
    "/search",
    { q: term, limit: String(TRADEMARK_LIMITS.pageSize) },
    signal,
  ).catch(() => undefined);

  return (response?.hits ?? []).slice(0, Math.max(0, limit));
}

/**
 * One page of a text search, raw.
 *
 * Exposed as a page rather than a walk because the caller decides when to stop
 * on RELEVANCE — `/search?q=` is fuzzy and ranked by closeness, so a landscape
 * walks only while pages keep producing marks that answer to the term. A helper
 * that walked to exhaustion would spend the month's quota on a tail of
 * near-miss words.
 *
 * Goes through `markbasePage`, so an intermittent `200 {"hits": []}` is
 * confirmed before it is believed to be the end.
 */
export async function searchPage(
  query: string,
  page: number,
  signal?: AbortSignal | undefined,
): Promise<MarkbaseRecord[]> {
  const term = query.trim();
  if (term.length < 2 || page < 1) return [];

  const response = await markbasePage<MarkbaseSearchResponse>(
    "/search",
    { q: term, page: String(page), limit: String(TRADEMARK_LIMITS.pageSize) },
    signal,
  ).catch(() => undefined);

  return response?.hits ?? [];
}

/**
 * Raw index rows for one Nice class, paged.
 *
 * Shares the page-size discovery and empty-page confirmation every loop here
 * needs: the tier clamps a page to 10 rows however large a limit is sent, and
 * the index intermittently answers 200 with nothing at all.
 */
export async function searchClassRecords(
  classCode: string,
  limit: number,
  maxPages: number,
  signal?: AbortSignal | undefined,
): Promise<MarkbaseRecord[]> {
  const code = classCode.trim();
  if (!code || limit <= 0) return [];

  const out: MarkbaseRecord[] = [];
  let pageSize = 0;

  for (let page = 1; page <= maxPages && out.length < limit; page += 1) {
    const response = await markbasePage<MarkbaseSearchResponse>(
      "/search",
      { international_code: code, page: String(page), limit: String(TRADEMARK_LIMITS.pageSize) },
      signal,
    ).catch(() => undefined);

    const hits = response?.hits ?? [];
    // From the first page that ARRIVES: a blip's zero recorded as the page size
    // would make every later full page read as unexpectedly long.
    if (pageSize === 0) pageSize = hits.length;
    out.push(...hits);

    if (hits.length === 0 || hits.length < pageSize) break;
  }

  return out.slice(0, limit);
}

export async function findSimilarByDesign(
  serial: string,
  options: { pages?: number; limit?: number; targetCandidates?: number } = {},
  signal?: AbortSignal | undefined,
): Promise<DesignSearchResult | undefined> {
  const id = serial.trim();
  if (!id) return undefined;

  const subject = await markbase<MarkbaseRecord>(
    `/trademark/${encodeURIComponent(id)}`,
    {},
    signal,
  ).catch(() => undefined);
  if (!subject) return undefined;

  const subjectCodes = parseDesignCodes(subject.design_search_codes);
  const base = {
    subject: {
      serialNumber: id,
      mark: subject.word_mark?.trim() || undefined,
      owner: subject.owner_name?.trim() ?? "Owner not recorded",
      codes: subjectCodes.map((c) => c.formatted),
      drawingUrl: markDrawingUrl(id),
    },
    matches: [],
    poolSize: 0,
    poolWithCodes: 0,
    classes: parseClasses(subject.international_codes) ?? [],
  } satisfies DesignSearchResult;

  if (subjectCodes.length === 0) {
    return {
      ...base,
      unavailable:
        "This mark carries no design classification. Standard-character marks are registered as text with no claim to styling, so there is no figurative element to compare.",
    };
  }

  const classes = base.classes.slice(0, 2);
  if (classes.length === 0) {
    return { ...base, unavailable: "This mark has no Nice class, so no comparison pool exists." };
  }

  /*
   * The pool, paged to a target number of CLASSIFIED candidates rather than to
   * a fixed number of pages.
   *
   * Two facts make the fixed-page version wrong. Half the corpus is
   * standard-character marks carrying no design classification at all, so a
   * page of ten rows may yield two comparable ones. And the tier clamps the
   * page size — 100 on a keyed plan, 10 without — so "three pages" means 300
   * candidates in production and 30 on the open tier, which is the difference
   * between a ranking and a coincidence.
   *
   * Counting what it actually got, and stopping when it has enough, behaves
   * correctly on both. The page budget is what stops a thin class from walking
   * the whole index looking for classified marks that are not there.
   */
  const target = Math.max(1, options.targetCandidates ?? 150);
  const budget = Math.max(1, options.pages ?? TRADEMARK_LIMITS.maxPages);
  const limit = options.limit ?? TRADEMARK_LIMITS.pageSize;
  const pool: MarkbaseRecord[] = [];
  let classified = 0;

  for (const classCode of classes) {
    let pageSize = 0;

    for (let page = 1; page <= budget && classified < target; page += 1) {
      const response = await markbasePage<MarkbaseSearchResponse>(
        "/search",
        { international_code: classCode, page: String(page), limit: String(limit) },
        signal,
      ).catch(() => undefined);

      const hits = response?.hits ?? [];
      // Learned from the first page that ARRIVES. Taking it from page 1
      // unconditionally would record a blip's zero as the page size, and every
      // subsequent full page would then read as longer than expected.
      if (pageSize === 0) pageSize = hits.length;
      pool.push(...hits);
      classified += hits.filter((row) => (row.design_search_codes ?? []).length > 0).length;

      // A short page is the index saying there is no more of this class —
      // confirmed empty by `markbasePage` before it is believed.
      if (hits.length === 0 || hits.length < pageSize) break;
    }
  }

  /*
   * Rarity is settled before anything is ranked, from the register-wide sample
   * POOLED with what this query retrieved. Decorative border and lettering
   * codes sit on two thirds of all figurative marks and would otherwise
   * dominate every ranking; the pool alone is far too small to establish that
   * — see `codeRarity`.
   */
  const poolCodes = pool
    .map((row) => parseDesignCodes(row.design_search_codes))
    .filter((codes) => codes.length > 0);
  const rarity = codeRarity(poolCodes, REGISTER_FREQUENCY);

  const seen = new Set<string>([id]);
  const matches: DesignMatch[] = [];
  let withCodes = 0;

  for (const row of pool) {
    const rowSerial = row.serial_number?.trim();
    if (!rowSerial || seen.has(rowSerial)) continue;
    seen.add(rowSerial);

    const codes = parseDesignCodes(row.design_search_codes);
    if (codes.length === 0) continue;
    withCodes += 1;

    const similarity = designSimilarity(subjectCodes, codes, rarity);
    if (similarity <= 0) continue;

    matches.push({
      serialNumber: rowSerial,
      mark: row.word_mark?.trim() || undefined,
      owner: row.owner_name?.trim() ?? "Owner not recorded",
      status: resolveTrademarkStatusCode(row.status_code?.trim()).status,
      similarity,
      shared: sharedDesign(subjectCodes, codes),
      codes: codes.map((c) => c.formatted),
      drawingUrl: markDrawingUrl(rowSerial),
    });
  }

  matches.sort(
    (a, b) => b.similarity - a.similarity || a.serialNumber.localeCompare(b.serialNumber),
  );

  return { ...base, matches, poolSize: seen.size - 1, poolWithCodes: withCodes };
}

/** The index's prosecution timeline for one mark. */
export async function markTimeline(
  serial: string,
  signal?: AbortSignal | undefined,
): Promise<MarkbaseTimelineResponse | undefined> {
  const id = serial.trim();
  if (!id) return undefined;
  return markbase<MarkbaseTimelineResponse>(
    `/trademark/${encodeURIComponent(id)}/timeline`,
    {},
    signal,
  ).catch(() => undefined);
}
