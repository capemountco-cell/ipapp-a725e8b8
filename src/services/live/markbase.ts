/**
 * Pure mapping from the Markbase USPTO trademark index into prop's domain.
 *
 * WHY THIS INDEX. USPTO publishes no API that turns an owner name into a
 * company's marks — TSDR retrieves a mark you can already identify by number.
 * Markbase indexes the USPTO bulk trademark corpus (14.2M records at the time
 * of writing, refreshed daily) and exposes owner search, mark search,
 * autocomplete and per-serial lookup over it. What it returns is a copy of the
 * register, not the register, and the product says so: these records carry
 * `register: "uspto-tsdr"` for the source they derive from, and every row links
 * back to TSDR by serial number where anyone can verify it.
 *
 * THREE THINGS THIS FILE EXISTS TO GET RIGHT.
 *
 * 1. **`total_hits` saturates at 1000 and is not a total.** Both `/search` and
 *    `/owner` report exactly 1000 for any result set at least that large —
 *    "Nike, Inc." reports 1000 while its own status facets sum to 6122. Read as
 *    a total it understates a large portfolio by any margin at all, silently.
 *    `isSaturated` marks it, and `ownerRecordTotal` recovers the real figure
 *    from the facets, which are computed over the whole set.
 *
 * 2. **Status resolves from the numeric code, never from its wording.** Same
 *    rule and the same table as before — see `tm-status-codes.ts`.
 *
 * 3. **prop filters owners, the index does not.** Owner search matches
 *    substrings, so a query returns similarly-named companies. Rows are kept
 *    only where the owner string normalizes to the researched entity's key, and
 *    what was excluded is counted and reported.
 */
import type { SourceRecord } from "@/domain/types";
import { normalizeOwnerName } from "../normalize";
import type { SharedDesign } from "./design-codes";
import { resolveTrademarkStatusCode } from "./tm-status-codes";

/* ---------- the shapes the index returns ---------- */

export interface MarkbaseRecord {
  serial_number?: string | null;
  word_mark?: string | null;
  goods_services?: string | null;
  owner_name?: string | null;
  registration_number?: string | null;
  filing_date?: string | null;
  registration_date?: string | null;
  status_code?: string | null;
  status_date?: string | null;
  mark_drawing_code?: string | null;
  international_codes?: string[] | null;
  us_codes?: string[] | null;
  owner_country?: string | null;
  owner_state?: string | null;
  design_search_codes?: string[] | null;
}

export interface MarkbaseSearchResponse {
  query?: string;
  hits?: MarkbaseRecord[];
  total_hits?: number;
  facets?: Record<string, Record<string, number>> | undefined;
}

export interface MarkbaseOwnerResponse {
  owner?: string;
  hits?: MarkbaseRecord[];
  total_hits?: number;
  by_class?: Record<string, number> | undefined;
  by_status?: Record<string, number> | undefined;
}

export interface MarkbaseSuggestion {
  serial_number?: string | null;
  word_mark?: string | null;
  owner_name?: string | null;
  status_code?: string | null;
}

export interface MarkbaseSuggestResponse {
  query?: string;
  suggestions?: MarkbaseSuggestion[];
}

export interface MarkbaseTimelineEvent {
  date?: string | null;
  label?: string | null;
  type?: string | null;
}

export interface MarkbaseTimelineResponse {
  serial_number?: string;
  word_mark?: string | null;
  events?: MarkbaseTimelineEvent[];
}

export interface MarkbaseClearanceMatch extends MarkbaseRecord {
  similarity?: number | null;
  /** The index's own risk label. Deliberately never read — see `toSimilarMarks`. */
  risk?: string | null;
}

export interface MarkbaseClearanceResponse {
  mark?: string;
  matches?: MarkbaseClearanceMatch[];
}

/* ---------- the saturating total ---------- */

/**
 * The value both `/search` and `/owner` report once a result set reaches the
 * index's ceiling. Verified against the live API: "Nike, Inc." and a bare
 * search for "nike" both return exactly this, while the facets prove there are
 * thousands more.
 */
export const HIT_TOTAL_CEILING = 1000;

/** True when a reported total is the ceiling, so it means "at least this". */
export const isSaturated = (total: number | undefined): boolean =>
  (total ?? 0) >= HIT_TOTAL_CEILING;

/**
 * The real number of records an owner holds, recovered from the status facets.
 *
 * `by_status` is computed across the whole matched set rather than the returned
 * page, so it survives the ceiling. `by_class` is NOT usable for this: a mark
 * registered in three classes is counted three times there, which is why Nike's
 * class facets sum to 7692 against 6122 actual records.
 */
export function ownerRecordTotal(response: MarkbaseOwnerResponse): number {
  const byStatus = response.by_status;
  if (byStatus) {
    const sum = Object.values(byStatus).reduce((total, n) => total + n, 0);
    if (sum > 0) return sum;
  }
  return response.total_hits ?? response.hits?.length ?? 0;
}

/* ---------- field helpers ---------- */

const trimmed = (value: string | null | undefined): string | undefined => {
  const text = value?.trim();
  return text ? text : undefined;
};

/**
 * The index sends dates as `YYYYMMDD`. Anything else is left absent rather than
 * coerced — a malformed date is better missing than silently wrong, and the
 * completeness metric already reports the gap.
 */
export function toIsoDate(value: string | null | undefined): string | undefined {
  const raw = trimmed(value);
  if (!raw || !/^\d{8}$/.test(raw)) return undefined;

  const [y, m, d] = [raw.slice(0, 4), raw.slice(4, 6), raw.slice(6, 8)];
  // `00` appears where USPTO recorded a partial date. A month or day of zero is
  // not a date, and constructing one would invent a day nothing happened on.
  if (m === "00" || d === "00") return undefined;
  return `${y}-${m}-${d}`;
}

/** `0000000` is the index's placeholder for "not registered", not a number. */
const realRegistrationNumber = (value: string | null | undefined): string | undefined => {
  const raw = trimmed(value);
  return !raw || /^0+$/.test(raw) ? undefined : raw;
};

/** Nice classes, order preserved, blanks and duplicates dropped. */
export function parseClasses(codes: string[] | null | undefined): string[] | undefined {
  const parts = (codes ?? []).map((c) => c?.trim()).filter((c): c is string => !!c);
  return parts.length ? [...new Set(parts)] : undefined;
}

/* ---------- records ---------- */

export interface MappedTrademarks {
  records: SourceRecord[];
  /** Rows dropped for want of a serial number, mark text or owner. */
  skipped: number;
  /** Rows belonging to a different company that merely matched the substring. */
  otherOwners: number;
  /** Distinct owner strings that were filtered out, for the coverage note. */
  otherOwnerNames: string[];
  /** Rows whose USPTO status code is not in the table — status undetermined. */
  unresolvedStatuses: number;
}

/**
 * Maps index rows for ONE entity.
 *
 * `ownerKey` is the normalized owner key of the entity being researched. Rows
 * are kept only when their own owner string normalizes to the same key, which
 * is what stops a substring match from merging unrelated companies. Omit it
 * only when every owner is wanted — the similar-marks look-up is the one such
 * case, because a conflicting mark is interesting precisely because someone
 * else owns it.
 */
export function toTrademarkRecords(
  response: { hits?: MarkbaseRecord[] | undefined },
  input: { entityId: string; ownerKey?: string | undefined; retrievedAt: string },
): MappedTrademarks {
  const records: SourceRecord[] = [];
  const otherOwners = new Set<string>();
  let skipped = 0;
  let unresolvedStatuses = 0;

  for (const row of response.hits ?? []) {
    const serial = trimmed(row.serial_number);
    const mark = trimmed(row.word_mark);
    const owner = trimmed(row.owner_name);

    /*
     * A mark with no serial cannot be deduplicated or verified, and one with no
     * owner cannot be attributed. A design-only mark legitimately has no word
     * mark — the index publishes `word_mark: null` for those — and it is
     * dropped here rather than given a title prop invented. The count travels
     * out on `skipped` so the gap is reported instead of vanishing.
     */
    if (!serial || !mark || !owner) {
      skipped += 1;
      continue;
    }

    if (input.ownerKey && normalizeOwnerName(owner) !== input.ownerKey) {
      otherOwners.add(owner);
      continue;
    }

    const status = resolveTrademarkStatusCode(trimmed(row.status_code));
    if (status.status === "unknown") unresolvedStatuses += 1;

    records.push({
      id: `tm-${serial}`,
      // The records originate in USPTO's trademark register; Markbase is the
      // index that found them. Provenance beyond that is stated on the profile.
      register: "uspto-tsdr",
      retrievedAt: input.retrievedAt,
      // TSDR by serial number is where anyone can verify this row.
      url: `https://tsdr.uspto.gov/#caseNumber=${serial}&caseType=SERIAL_NO&searchType=statusSearch`,
      assetType: "trademark",
      // Always US: this index covers the USPTO register only. `owner_country`
      // is where the OWNER sits, which is a different question — a Japanese
      // company's US registration is still a US right.
      nativeJurisdiction: "US",
      applicationNumber: serial,
      registrationNumber: realRegistrationNumber(row.registration_number),
      title: mark,
      nativeOwnerName: owner,
      nativeStatus: status.label,
      // The code itself, kept beside the wording. It is what the register's own
      // procedure is keyed on, so it is what an explanation of the status can
      // be keyed on too — see `status-explanation.ts`.
      nativeStatusCode: trimmed(row.status_code),
      // Resolved from the numeric code. Without this, canonicalization would
      // re-read the label and file "Renewed Post Reg." as undetermined.
      resolvedStatus: status.status,
      // Markbase publishes filing and registration dates, which the previous
      // index did not. That is what puts trademarks on the filing-activity
      // timeline at all — before this every mark landed in `undatedAssets`.
      filingDate: toIsoDate(row.filing_date),
      registrationDate: toIsoDate(row.registration_date),
      statusChangedOn: toIsoDate(row.status_date),
      niceClasses: parseClasses(row.international_codes),
      goodsAndServices: trimmed(row.goods_services),
      entityId: input.entityId,
      isDemo: false,
    });
  }

  return {
    records,
    skipped,
    otherOwners: otherOwners.size,
    otherOwnerNames: [...otherOwners].sort(),
    unresolvedStatuses,
  };
}

/* ---------- entity resolution ---------- */

export interface TrademarkOwnerGroup {
  /** Owner normalization key — the identity that spelling variants collapse to. */
  key: string;
  /** The spelling seen most often, used for display. */
  displayName: string;
  /** Every spelling the index carries, so the variance is visible. */
  variants: string[];
  marks: number;
}

/**
 * Groups index rows by owner.
 *
 * This is what lets a search for a BRAND find the company behind it: searching
 * "Instagram" as mark text returns the INSTAGRAM registration and, with it,
 * "Instagram, LLC" as an owner. A patent-applicant facet cannot make that leap,
 * because the applicant on Meta's patents is Meta.
 */
export function groupTrademarkOwners(response: {
  hits?: MarkbaseRecord[] | undefined;
}): TrademarkOwnerGroup[] {
  const groups = new Map<string, TrademarkOwnerGroup & { counts: Map<string, number> }>();

  for (const row of response.hits ?? []) {
    const owner = trimmed(row.owner_name);
    // The same three fields `toTrademarkRecords` requires. Counting a row here
    // that the profile later drops would make the candidate card promise more
    // marks than the profile shows.
    if (!owner || !trimmed(row.serial_number) || !trimmed(row.word_mark)) continue;

    const key = normalizeOwnerName(owner);
    if (!key) continue;

    const existing = groups.get(key);
    if (existing) {
      existing.marks += 1;
      existing.counts.set(owner, (existing.counts.get(owner) ?? 0) + 1);
      if (!existing.variants.includes(owner)) existing.variants.push(owner);
      // Display the spelling the index uses most often for this owner.
      const best = [...existing.counts.entries()].sort((a, b) => b[1] - a[1])[0];
      if (best) existing.displayName = best[0];
    } else {
      groups.set(key, {
        key,
        displayName: owner,
        variants: [owner],
        marks: 1,
        counts: new Map([[owner, 1]]),
      });
    }
  }

  return [...groups.values()]
    .map(({ counts: _counts, ...group }) => group)
    .sort((a, b) => b.marks - a.marks);
}

/* ---------- autocomplete ---------- */

export interface MarkSuggestion {
  serialNumber: string;
  mark: string;
  owner: string;
  /** Normalized status of the suggested mark, resolved from its code. */
  status: string;
}

/**
 * Suggestions for the search box.
 *
 * Each one carries its owner and status, because a bare list of mark texts is
 * not a choice a researcher can make — "NIKE" appears on hundreds of records
 * held by hundreds of unrelated people, and which one is meant is exactly the
 * question the suggestion is supposed to answer.
 */
export function toSuggestions(response: MarkbaseSuggestResponse): MarkSuggestion[] {
  const seen = new Set<string>();
  const out: MarkSuggestion[] = [];

  for (const row of response.suggestions ?? []) {
    const serialNumber = trimmed(row.serial_number);
    const mark = trimmed(row.word_mark);
    if (!serialNumber || !mark || seen.has(serialNumber)) continue;
    seen.add(serialNumber);

    out.push({
      serialNumber,
      mark,
      owner: trimmed(row.owner_name) ?? "Owner not recorded",
      status: resolveTrademarkStatusCode(trimmed(row.status_code)).status,
    });
  }

  return out;
}

/* ---------- advanced search ---------- */

/**
 * The refinements `/search` accepts.
 *
 * Every one is a documented index parameter and is applied BY the index, not by
 * prop afterwards. That is what keeps the total the index reports and the rows
 * prop shows describing the same query — filtering client-side would leave a
 * count that no longer matches its own list.
 */
export interface AdvancedFilters {
  /** USPTO numeric status code, e.g. `700` registered. */
  statusCode?: string | undefined;
  /** Nice class, e.g. `025`. */
  internationalCode?: string | undefined;
  /** `YYYYMMDD`. */
  filingDateFrom?: string | undefined;
  filingDateTo?: string | undefined;
  ownerCountry?: string | undefined;
  ownerState?: string | undefined;
  /** e.g. `filing_date:desc`. */
  sort?: string | undefined;
}

/** True when no refinement is set, so the caller can skip saying "filtered". */
export function hasFilters(filters: AdvancedFilters): boolean {
  return Object.values(filters).some((v) => v !== undefined && v !== "");
}

/* ---------- multi-mark input ---------- */

/**
 * How many marks one advanced search may carry.
 *
 * Matched to the index's own batch ceiling so the two limits never disagree on
 * screen. Each mark is a separate request — see `markbase.server.ts` for why
 * the batch endpoint cannot serve this.
 */
export const MAX_MARKS_PER_SEARCH = 50;

export interface ParsedMarkList {
  marks: string[];
  /** Marks beyond the ceiling, dropped and counted rather than silently cut. */
  dropped: number;
}

/**
 * Splits a comma-separated query into marks.
 *
 * Case is preserved — the index is case-insensitive but the reader's own
 * spelling is what gets echoed back beside each result, and rewriting it makes
 * the results look like they answered a different question. Duplicates collapse
 * on a case-insensitive key so "nike, NIKE" is one search, not two.
 */
export function parseMarkList(input: string): ParsedMarkList {
  const seen = new Set<string>();
  const marks: string[] = [];

  for (const part of input.split(",")) {
    const mark = part.trim();
    if (!mark) continue;
    const key = mark.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    marks.push(mark);
  }

  return {
    marks: marks.slice(0, MAX_MARKS_PER_SEARCH),
    dropped: Math.max(0, marks.length - MAX_MARKS_PER_SEARCH),
  };
}

/** Serial numbers are digits. Anything else in a batch list is not one. */
export function parseSerialList(input: string): ParsedMarkList {
  const { marks, dropped } = parseMarkList(input);
  return { marks: marks.filter((m) => /^\d{7,8}$/.test(m)), dropped };
}

/* ---------- similar marks ---------- */

export interface SimilarMark {
  serialNumber: string;
  mark: string;
  owner: string;
  status: string;
  classes: string[];
  /** The index's similarity figure, 0–1. A string comparison, not a judgement. */
  similarity: number;
}

/**
 * Marks resembling a proposed one.
 *
 * The index also returns a `risk` label of its own — "high", "medium", "low" —
 * and prop deliberately drops it. CLAUDE.md § Out of scope forbids legal-risk
 * scores, and a vendor's three-bucket verdict on whether a mark is safe to file
 * is exactly that: it is not derived from anything the user can inspect, and
 * repeating it would have prop assert a legal conclusion it has no basis for.
 *
 * The similarity number survives because it is a stated string comparison the
 * screen can explain, and the matched records survive because they are real
 * register rows the reader can open and judge.
 */
export function toSimilarMarks(response: MarkbaseClearanceResponse): SimilarMark[] {
  const out: SimilarMark[] = [];

  for (const row of response.matches ?? []) {
    const serialNumber = trimmed(row.serial_number);
    const mark = trimmed(row.word_mark);
    if (!serialNumber || !mark) continue;

    out.push({
      serialNumber,
      mark,
      owner: trimmed(row.owner_name) ?? "Owner not recorded",
      status: resolveTrademarkStatusCode(trimmed(row.status_code)).status,
      classes: parseClasses(row.international_codes) ?? [],
      similarity: typeof row.similarity === "number" ? row.similarity : 0,
    });
  }

  return out.sort((a, b) => b.similarity - a.similarity);
}

/* ---------- design-code similarity ---------- */

/*
 * The RESULT of a design search lives here rather than beside the request that
 * produces it, because a component has to be able to name this type and
 * `markbase.server.ts` is unreachable from client code — even by an
 * `import type`, which `scripts/server-only.test.ts` rejects along with every
 * other static path into a `.server` module. Erased-at-compile-time or not, the
 * boundary is worth more than the convenience of one import.
 */

export interface DesignMatch {
  serialNumber: string;
  mark: string | undefined;
  owner: string;
  status: string;
  /** 0–1, from `designSimilarity`. Shown with the codes that produced it. */
  similarity: number;
  shared: SharedDesign;
  codes: string[];
  drawingUrl: string;
}

export interface DesignSearchResult {
  subject: {
    serialNumber: string;
    mark: string | undefined;
    owner: string;
    codes: string[];
    drawingUrl: string;
  };
  matches: DesignMatch[];
  /** Records actually compared against. The denominator of any claim made. */
  poolSize: number;
  /** Of those, how many carried a design classification at all. */
  poolWithCodes: number;
  /** Nice classes the pool was drawn from. */
  classes: string[];
  /** Set when no comparison could be made, saying why in the reader's terms. */
  unavailable?: string;
}
