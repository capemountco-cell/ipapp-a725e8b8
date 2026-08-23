/**
 * Retrieving the marks that read a term. Server-only.
 *
 * PAGING STOPS ON RELEVANCE, NOT ON EMPTINESS, and that is the whole design.
 * Markbase's `/search?q=` is a fuzzy match ranked by closeness, so the marks
 * that genuinely read the term cluster at the front and the tail runs on for
 * as long as you keep asking. Measured for "pixate": four real hits, then
 * PIRATE, PILATES and PIATEK, and by page three every row is a pirate-themed
 * snack brand while `total_hits` still reports 1000 — the saturation value, not
 * a count. A loop that walked to the end would spend the month's quota
 * collecting noise.
 *
 * So it walks while pages keep producing matches and stops at the first page
 * that produces none. `truncated` says when the page cap bound instead, because
 * a landscape that silently omitted the rest would be a count presented as a
 * total — and this screen's entire job is to be a count somebody can trust.
 */
import type { IpAsset } from "@/domain/types";
import { buildLandscape, matchTerm } from "../mark-landscape";
import type { LandscapeResult } from "../mark-landscape";

export const LANDSCAPE_LIMITS = {
  /**
   * Pages walked at most. The open tier clamps a page to 10 rows, so this is
   * 60 rows — far past where a fuzzy result set stops being about the term.
   */
  pages: 6,
  /** Marks counted at most, so one very common word cannot swamp a screen. */
  marks: 120,
} as const;

export async function searchMarkLandscape(
  term: string,
  signal?: AbortSignal | undefined,
): Promise<LandscapeResult | undefined> {
  const query = term.trim();
  if (query.length < 2) return undefined;

  const { searchPage } = await import("./markbase.server");
  const { toTrademarkRecords } = await import("./markbase");
  const { canonicalize } = await import("../canonicalize");

  const retrievedAt = new Date().toISOString();
  const hits: Awaited<ReturnType<typeof searchPage>> = [];
  let truncated = false;

  for (let page = 1; page <= LANDSCAPE_LIMITS.pages; page += 1) {
    const rows = await searchPage(query, page, signal).catch(() => []);
    if (rows.length === 0) break;

    hits.push(...rows);

    // The first page with nothing answering to the term is where relevance
    // ended. Everything after it is the fuzzy tail.
    const matched = rows.filter((row) => matchTerm(row.word_mark ?? "", query)).length;
    if (matched === 0) break;

    if (page === LANDSCAPE_LIMITS.pages) truncated = true;
  }

  if (hits.length === 0) return undefined;

  const { records } = toTrademarkRecords({ hits }, { entityId: "tm-landscape", retrievedAt });
  const { assets } = canonicalize({ sourceRecords: records, owners: [], assignments: [] });

  /*
   * The owner as the register writes it. An asset carries a normalized owner
   * KEY, which is right for counting and unreadable on screen — "google llc"
   * is not what a person recognises. The display name is on the source records
   * this call already holds.
   */
  const nameByRecord = new Map(records.map((record) => [record.id, record.nativeOwnerName]));
  const ownerName = (asset: IpAsset): string | undefined => {
    for (const id of asset.sourceRecordIds) {
      const name = nameByRecord.get(id)?.trim();
      if (name) return name;
    }
    return undefined;
  };

  const landscape = buildLandscape(query, assets, ownerName);

  return {
    ...landscape,
    marks: landscape.marks.slice(0, LANDSCAPE_LIMITS.marks),
    truncated: truncated || landscape.marks.length > LANDSCAPE_LIMITS.marks,
    retrieved: hits.length,
  };
}
