/**
 * Requests against the third-party USPTO trademark index.
 *
 * Kept apart from `tm-vendor.ts` so the mapping stays pure and testable without
 * a network. Everything here goes through `http.server.ts`, which times out,
 * retries only transient failures and redacts credentials from errors.
 *
 * The default index needs no key, which is why it is the default: prop's
 * trademark coverage should not depend on a credential nobody has configured
 * yet. `TRADEMARK_API_BASE_URL` and `TRADEMARK_API_KEY` allow swapping in a
 * paid index without touching this file's callers.
 */
import type { SourceRecord } from "@/domain/types";
import { requestJson } from "./http.server";
import type { TrademarkOwnerGroup, VendorSearchResponse } from "./tm-vendor";
import { groupTrademarkOwners, toTrademarkRecords } from "./tm-vendor";

const DEFAULT_BASE_URL = "https://tmsearchapi.com";

/**
 * Cap on marks pulled into one profile. A portfolio larger than this is
 * truncated and the caller is told by how much, rather than shown a silently
 * short list.
 */
export const TRADEMARK_LIMITS = { marks: 200 } as const;

export interface TrademarkPortfolio {
  records: SourceRecord[];
  /** Total the index reports for the query, before owner filtering. */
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
 * Searches the index by owner name and maps what comes back for one entity.
 *
 * `displayName` is what the index is queried with — the index matches owner
 * strings, not normalization keys. `ownerKey` is what the results are then
 * filtered against, so a substring hit on a different company is dropped rather
 * than merged.
 */
async function search(
  path: "/search/owner" | "/search/mark",
  query: string,
  signal?: AbortSignal | undefined,
): Promise<VendorSearchResponse> {
  const { trademarkIndexBaseUrl, trademarkIndexHeaders } = await import("./credentials.server");
  const url = new URL(path, trademarkIndexBaseUrl() || DEFAULT_BASE_URL);
  url.searchParams.set("q", query);

  return requestJson<VendorSearchResponse>(url.toString(), {
    headers: trademarkIndexHeaders(),
    signal,
    timeoutMs: 20_000,
  });
}

export async function fetchTrademarkPortfolio(
  input: { entityId: string; ownerKey: string; retrievedAt: string },
  signal?: AbortSignal | undefined,
): Promise<TrademarkPortfolio> {
  // Queried with the normalization key, not a display name: the index matches
  // substrings, so "Halcyon Tech, Inc." would miss a mark recorded as "Halcyon
  // Tech Inc". The key is punctuation-free and catches every variant; precision
  // comes back from the owner filter, which reports what it excluded.
  const query = input.ownerKey.trim();
  if (!query) return EMPTY;

  const response = await search("/search/owner", query, signal);

  const rows = response.results ?? [];
  const capped = rows.slice(0, TRADEMARK_LIMITS.marks);
  const mapped = toTrademarkRecords({ results: capped }, input);

  return {
    ...mapped,
    totalMatched: response.total_count ?? rows.length,
    truncated: rows.length > TRADEMARK_LIMITS.marks,
  };
}

/* ---------- entity resolution ---------- */

/**
 * Resolves a query to trademark owners.
 *
 * Both endpoints are searched because they answer different questions. Owner
 * search finds a company by its own name; mark search finds it by something it
 * BRANDS — which is how a search for "Instagram" reaches Instagram, LLC. Most
 * people search a brand, not a registered legal name.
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
    search("/search/owner", term, signal).catch(() => ({}) as VendorSearchResponse),
    search("/search/mark", term, signal).catch(() => ({}) as VendorSearchResponse),
  ]);

  // Deduplicated by serial number: a mark can match both searches, and counting
  // it twice would inflate the portfolio size shown on the candidate card.
  const seen = new Set<string>();
  const results = [...(byOwner.results ?? []), ...(byMark.results ?? [])].filter((row) => {
    const serial = row.serial_number?.trim();
    if (!serial || seen.has(serial)) return false;
    seen.add(serial);
    return true;
  });

  return groupTrademarkOwners({ results });
}

/**
 * Marks whose text resembles a proposed one, across every owner.
 *
 * Deliberately unfiltered by owner: a conflicting mark matters precisely
 * because somebody else holds it. This is a look at the register, not a
 * clearance search — see the caller for the wording that has to accompany it.
 */
export async function searchMarkText(
  mark: string,
  retrievedAt: string,
  signal?: AbortSignal | undefined,
): Promise<SourceRecord[]> {
  const term = mark.trim();
  if (term.length < 2) return [];

  const response = await search("/search/mark", term, signal);
  const rows = (response.results ?? []).slice(0, TRADEMARK_LIMITS.marks);

  return toTrademarkRecords({ results: rows }, { entityId: "tm-similarity", retrievedAt }).records;
}
