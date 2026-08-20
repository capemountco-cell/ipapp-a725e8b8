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
import type { VendorSearchResponse } from "./tm-vendor";
import { toTrademarkRecords } from "./tm-vendor";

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
export async function fetchTrademarkPortfolio(
  input: { entityId: string; displayName: string; ownerKey: string; retrievedAt: string },
  signal?: AbortSignal | undefined,
): Promise<TrademarkPortfolio> {
  // Deliberately the normalization key rather than the display name: the index
  // matches substrings, so "Halcyon Tech, Inc." would miss a mark recorded as
  // "Halcyon Tech Inc". The key is punctuation-free and matches every variant;
  // precision comes back from the owner filter, which reports what it excluded.
  const query = input.ownerKey.trim() || input.displayName.trim();
  if (!query || !input.ownerKey) return EMPTY;

  const { trademarkIndexBaseUrl, trademarkIndexHeaders } = await import("./credentials.server");
  const url = new URL("/search/owner", trademarkIndexBaseUrl() || DEFAULT_BASE_URL);
  url.searchParams.set("q", query);

  const response = await requestJson<VendorSearchResponse>(url.toString(), {
    headers: trademarkIndexHeaders(),
    signal,
    timeoutMs: 20_000,
  });

  const rows = response.results ?? [];
  const capped = rows.slice(0, TRADEMARK_LIMITS.marks);
  const mapped = toTrademarkRecords({ results: capped }, input);

  return {
    ...mapped,
    totalMatched: response.total_count ?? rows.length,
    truncated: rows.length > TRADEMARK_LIMITS.marks,
  };
}
