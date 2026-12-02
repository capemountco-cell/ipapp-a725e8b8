/**
 * The requests behind the federal case pages. `court-cases.ts` holds the
 * reasoning, the query and the mappers; `court-store.server.ts` holds Bird's
 * copy; this decides when CourtListener is actually asked.
 *
 * THE ALLOWANCE IS THE DESIGN. A free CourtListener token is good for 5
 * requests a minute, 50 an hour and 125 a day. So:
 *
 *   - recent filings are pulled at most every SIX HOURS, three pages at a time,
 *     claimed in Postgres so concurrent requests refresh once;
 *   - a case page reads the copy, and asks CourtListener only for what the copy
 *     lacks — its parties, the first time it is opened (one request), or the
 *     whole case when somebody arrives at one Bird has never held (three);
 *   - nothing retries. `http.server.ts` would honour a 429's Retry-After for up
 *     to thirty seconds, which is a page render stalled on an allowance that
 *     will not refill for an hour.
 *
 * WITHOUT THE TOKEN nothing is requested, and what the copy holds is still
 * served. With neither, every answer is `unavailable` — never an empty list.
 */
import { courtListenerHeaders } from "./credentials.server";
import { type HttpError, requestJson } from "./http.server";
import {
  COURTLISTENER,
  type CaseParty,
  type CourtCase,
  type CourtCaseResult,
  type RecentCases,
  daysBefore,
  fromDocket,
  fromParties,
  fromSearchHit,
  recentSearchUrl,
} from "./court-cases";
import {
  canStore,
  claimRefresh,
  readRecentStored,
  readStoredCase,
  storeFullCase,
  storeSearchHits,
} from "./court-store.server";

const LIMITS = { timeoutMs: 15_000, retries: 0 } as const;
const REFRESH_EVERY_HOURS = 6;
const REFRESH_DAYS = 30;
const REFRESH_PAGES = 3;

type Json = Record<string, unknown>;

async function get<T>(url: string): Promise<T | undefined> {
  const headers = courtListenerHeaders();
  if (!headers) return undefined;
  return requestJson<T>(url, { ...LIMITS, headers });
}

interface Court {
  full_name?: string;
  short_name?: string;
  citation_string?: string;
}

/** A court's names never change, so they are kept for the life of the worker. */
const courts = new Map<string, Court>();

async function court(id: string): Promise<Court> {
  const known = courts.get(id);
  if (known) return known;
  try {
    const found = (await get<Court>(`${COURTLISTENER}/api/rest/v4/courts/${id}/`)) ?? {};
    courts.set(id, found);
    return found;
  } catch {
    // A missing court name costs a label, never the case.
    return {};
  }
}

async function parties(docketId: string): Promise<CaseParty[] | undefined> {
  const params = new URLSearchParams({ docket: docketId, filter_nested_results: "True" });
  try {
    const body = await get<{ results?: unknown[] }>(
      `${COURTLISTENER}/api/rest/v4/parties/?${params.toString()}`,
    );
    return body ? fromParties(body.results ?? []) : undefined;
  } catch {
    return undefined;
  }
}

export async function fetchCourtCase(courtId: string, docketId: string): Promise<CourtCaseResult> {
  const stored = await readStoredCase(docketId).catch(() => undefined);

  if (stored) {
    // The court in the address has to be the docket's own, or it is somebody else's case.
    if (stored.courtId !== courtId) return { outcome: "absent" };
    if (stored.partiesRetrieved) return { outcome: "found", ...stored };
    const read = await parties(docketId);
    if (!read) return { outcome: "found", ...stored, partiesRetrieved: false };
    const full = { ...stored, parties: read, partiesRetrieved: true };
    await storeFullCase(full).catch(() => false);
    return { outcome: "found", ...full };
  }

  if (!courtListenerHeaders()) return { outcome: "unavailable" };

  let docket: Json | undefined;
  try {
    docket = await get<Json>(`${COURTLISTENER}/api/rest/v4/dockets/${docketId}/`);
  } catch (error) {
    // A 404 is the archive ANSWERING; anything else is the request not completing.
    if ((error as HttpError | undefined)?.status === 404) return { outcome: "absent" };
    return { outcome: "unavailable" };
  }
  const base = docket ? fromDocket(docket) : undefined;
  if (!base) return { outcome: "unavailable" };
  if (base.courtId !== courtId) return { outcome: "absent" };
  // A docket outside the IP natures of suit is not a page this product makes.
  if (!base.kind) return { outcome: "absent" };

  const [read, names] = await Promise.all([parties(docketId), court(courtId)]);
  const full: CourtCase = {
    ...base,
    courtName: names.full_name ?? names.short_name,
    courtCitation: names.citation_string,
    parties: read ?? [],
    partiesRetrieved: !!read,
  };
  if (read) await storeFullCase(full).catch(() => false);
  return { outcome: "found", ...full };
}

/**
 * Pulls recent filings into the copy, at most every six hours. Returns whether
 * a refresh ran. Never throws: a refresh is housekeeping, and its failure must
 * not become a failure of the page that happened to trigger it.
 */
export async function refreshRecent(now: Date): Promise<boolean> {
  if (!courtListenerHeaders() || !canStore()) return false;
  if (!(await claimRefresh(REFRESH_EVERY_HOURS).catch(() => false))) return false;

  const found: CourtCase[] = [];
  const seen = new Set<string>();
  let url: string | undefined = recentSearchUrl(daysBefore(now, REFRESH_DAYS));
  try {
    for (let page = 0; url && page < REFRESH_PAGES; page += 1) {
      const body: { results?: unknown[]; next?: string | null } | undefined = await get(url);
      for (const hit of body?.results ?? []) {
        if (!hit || typeof hit !== "object") continue;
        const c = fromSearchHit(hit as Json);
        // Only an IP nature of suit is stored, whatever the query matched.
        if (c?.kind && !seen.has(c.docketId)) {
          seen.add(c.docketId);
          found.push(c);
        }
      }
      // Only CourtListener's own host is followed, whatever the body says.
      url = body?.next && body.next.startsWith(`${COURTLISTENER}/`) ? body.next : undefined;
    }
  } catch {
    // Whatever arrived before the allowance ran out is still worth keeping.
  }
  if (found.length) await storeSearchHits(found).catch(() => false);
  return true;
}

/** Recent federal IP filings from the copy, refreshing it first when due. */
export async function fetchRecentCases(
  now: Date,
  days: number,
  limit: number,
): Promise<RecentCases> {
  const since = daysBefore(now, days);
  await refreshRecent(now).catch(() => false);
  const stored = await readRecentStored(since, limit).catch(() => undefined);
  if (stored === undefined) return { cases: null, since };
  // An empty copy that nothing can fill is a source never reached, not a quiet month.
  if (stored.length === 0 && !(courtListenerHeaders() && canStore())) return { cases: null, since };
  return { cases: stored, since };
}
