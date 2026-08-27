/**
 * The EUIPO requests. Every mapping rule lives in `euipo.ts`, which is pure.
 *
 * TWO CREDENTIALS ON EVERY CALL, AND THAT IS THE REGISTER'S DESIGN.
 * The published security scheme is an AND: the client id travels on
 * `X-IBM-Client-Id` and a bearer token minted from the id AND secret travels on
 * `Authorization`. Sending either alone answers `401 "Invalid client id or
 * secret"` — the same message for both, so the error cannot tell a deployment
 * which half it is missing. `credentials.server.ts` therefore refuses to report
 * the source as configured until both are set.
 *
 * THE TOKEN IS CACHED, BECAUSE MINTING ONE PER SEARCH WOULD DOUBLE EVERY CALL.
 * It is held in module scope with its expiry, refreshed a minute early so a
 * token cannot expire in flight, and dropped on a 401 so a rotated secret
 * recovers on the next request rather than failing until a redeploy.
 */
import type { SourceRecord } from "@/domain/types";
import { euipoBaseUrl, euipoClientId, euipoTokenForm, euipoTokenUrl } from "./credentials.server";
import { requestJson, type HttpError } from "./http.server";
import {
  euipoCoverage,
  toEuipoRecords,
  verbalElementQuery,
  withNiceClass,
  type EuipoCoverage,
  type EuipoSearchResponse,
  type EuipoTrademark,
} from "./euipo";

/**
 * Caps, in one place.
 *
 * `PAGE_SIZE` is the register's documented maximum per page. `MAX_PAGES`
 * bounds a walk so one search cannot spend an afternoon on a term matching
 * thousands — and because the response carries a TRUE `totalElements`, a
 * capped walk can say exactly what it did not read, which the US path can only
 * ever estimate.
 */
const LIMITS = { pageSize: 100, maxPages: 5, timeoutMs: 20_000 } as const;

/* ---------- the token ---------- */

interface CachedToken {
  value: string;
  /** Epoch ms. Already includes the early-refresh margin. */
  expiresAt: number;
}

let cached: CachedToken | undefined;

/** Refresh a minute early, so a token cannot expire between mint and use. */
const EARLY_REFRESH_MS = 60_000;

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
}

/**
 * A bearer token, minted or reused.
 *
 * `undefined` means this deployment has no EUIPO credential — a different thing
 * from a credential that was rejected, which throws. The caller reports the
 * first as `not-checked` and the second as a failure, because § Live sources
 * rule 6 turns on exactly that distinction.
 */
async function accessToken(signal?: AbortSignal): Promise<string | undefined> {
  const now = Date.now();
  if (cached && cached.expiresAt > now) return cached.value;

  const form = euipoTokenForm();
  if (!form) return undefined;

  /*
   * NO TOKEN ENDPOINT IS NOT-CHECKED, exactly like no credential. A non-sandbox
   * base URL resolves to one only when `EUIPO_AUTH_URL` is set, because the
   * derived production host was probed and answers 502 on every path — see
   * `euipoTokenUrl`. Returning here rather than posting to nowhere keeps the
   * distinction § Live sources rule 6 turns on: Bird did not ask, as against
   * Bird asked and was refused.
   */
  const tokenUrl = euipoTokenUrl();
  if (!tokenUrl) return undefined;

  const response = await requestJson<TokenResponse>(tokenUrl, {
    method: "POST",
    body: form,
    timeoutMs: LIMITS.timeoutMs,
    /*
     * The token exchange is not metered, so a retry is safe here in a way a
     * metered POST never is — § Live sources rule 5 forbids retrying those,
     * and this is the exception the rule allows rather than a breach of it.
     */
    retries: 1,
    signal,
  });

  const value = response.access_token?.trim();
  if (!value) {
    /*
     * A 200 carrying no token. Well-formed by every HTTP measure and useless —
     * the same shape of failure as the index's empty-page blip, and it must not
     * be cached or it would poison every later call.
     */
    throw new Error("EUIPO returned no access token");
  }

  const lifetimeMs = (response.expires_in ?? 300) * 1000;
  cached = { value, expiresAt: now + Math.max(lifetimeMs - EARLY_REFRESH_MS, 0) };
  return value;
}

/** Drops the cached token, so a rotated secret recovers on the next request. */
export const forgetEuipoToken = (): void => {
  cached = undefined;
};

async function euipoHeaders(signal?: AbortSignal): Promise<Record<string, string> | undefined> {
  const id = euipoClientId();
  const token = await accessToken(signal);
  if (!id || !token) return undefined;
  return { "X-IBM-Client-Id": id, Authorization: `Bearer ${token}` };
}

/* ---------- requests ---------- */

const isUnauthorized = (error: unknown): boolean =>
  typeof error === "object" && error !== null && (error as HttpError).status === 401;

/**
 * One request, with a single retry after re-minting the token.
 *
 * A cached token can be invalidated server-side before its stated expiry — a
 * rotated secret, a revoked subscription, a gateway restart. Retrying ONCE with
 * a fresh token turns that into a hiccup; retrying more would hammer a genuinely
 * rejected credential.
 */
async function euipoGet<T>(path: string, signal?: AbortSignal): Promise<T | undefined> {
  const headers = await euipoHeaders(signal);
  if (!headers) return undefined;

  const url = `${euipoBaseUrl()}${path}`;
  try {
    return await requestJson<T>(url, { headers, timeoutMs: LIMITS.timeoutMs, signal });
  } catch (error) {
    if (!isUnauthorized(error)) throw error;

    forgetEuipoToken();
    const fresh = await euipoHeaders(signal);
    if (!fresh) return undefined;
    return await requestJson<T>(url, { headers: fresh, timeoutMs: LIMITS.timeoutMs, signal });
  }
}

export interface EuipoTermSearch {
  records: SourceRecord[];
  coverage: EuipoCoverage;
  /** Rows the mapper dropped, and why — reported, never absorbed. */
  skipped: number;
  unresolvedStatuses: number;
  /** Rows the register returned without an applicant name. See § euipo.ts. */
  unattributed: number;
  /** True when the walk hit `MAX_PAGES` rather than the end of the results. */
  cappedByProp: boolean;
}

/**
 * Every EU mark whose text contains a term.
 *
 * Retrieval OVER-FETCHES on purpose: the query is a substring match and
 * `matchTerm` in `mark-landscape.ts` is a phrase rule over whole words that
 * rejects a mid-word hit. One definition of "reads this name", applied to every
 * jurisdiction, rather than each register's query language having an opinion.
 *
 * Returns `undefined` when no credential is configured — `not-checked`, never
 * an empty result. An unconfigured register that reported zero EU marks would
 * be the most misleading thing this product could say.
 */
export async function searchEuipoTerm(
  term: string,
  options: { entityId?: string; niceClass?: string; signal?: AbortSignal } = {},
): Promise<EuipoTermSearch | undefined> {
  const trimmedTerm = term.trim();
  if (!trimmedTerm) return undefined;

  const query = withNiceClass(verbalElementQuery(trimmedTerm), options.niceClass);
  const entityId = options.entityId ?? "eu-landscape";
  const retrievedAt = new Date().toISOString();

  const records: SourceRecord[] = [];
  let skipped = 0;
  let unresolvedStatuses = 0;
  let unattributed = 0;
  let last: EuipoSearchResponse | undefined;
  let rows = 0;
  let cappedByProp = false;

  for (let page = 0; page < LIMITS.maxPages; page += 1) {
    const path =
      `/trademark-search/trademarks?query=${encodeURIComponent(query)}` +
      `&size=${String(LIMITS.pageSize)}&page=${String(page)}`;

    const response = await euipoGet<EuipoSearchResponse>(path, options.signal);
    /*
     * `undefined` here means no credential, which on the FIRST page is
     * `not-checked` — the whole search never ran. Past it the credential was
     * already good enough to reach this point, so the only honest thing left is
     * to keep what was retrieved and let `coverage` say it is partial.
     */
    if (!response) {
      if (page === 0) return undefined;
      break;
    }

    last = response;
    const batch = response.trademarks ?? [];
    rows += batch.length;

    const mapped = toEuipoRecords(response, { entityId, retrievedAt });
    records.push(...mapped.records);
    skipped += mapped.skipped;
    unresolvedStatuses += mapped.unresolvedStatuses;
    unattributed += mapped.unattributed;

    const totalPages = response.totalPages ?? 0;
    if (batch.length === 0 || page + 1 >= totalPages) break;
    if (page + 1 === LIMITS.maxPages) cappedByProp = true;
  }

  return {
    records,
    coverage: euipoCoverage(last ?? {}, rows),
    skipped,
    unresolvedStatuses,
    unattributed,
    cappedByProp,
  };
}

/**
 * One EU mark by its application number.
 *
 * FOUR OUTCOMES, LIKE THE US RECORD SHEET, because three of them are not "no
 * record". A 404 is the register ANSWERING; anything else is the request not
 * completing, and printing the second as the first is § Live sources rule 6
 * broken where it does the most damage.
 */
export type EuipoRecordResult =
  | { outcome: "found"; record: EuipoTrademark }
  | { outcome: "absent" }
  | { outcome: "unavailable"; reason: string }
  | { outcome: "not-configured" };

export async function lookupEuipoMark(
  applicationNumber: string,
  signal?: AbortSignal,
): Promise<EuipoRecordResult> {
  const number = applicationNumber.trim();
  // The register's own shape: nine digits, or a `W` and eight for a Madrid
  // designation. Refusing here saves a request that can only ever 400.
  if (!/^(\d{9}|W\d{8}[A-Z]?)$/.test(number)) return { outcome: "absent" };

  try {
    const record = await euipoGet<EuipoTrademark>(
      `/trademark-search/trademarks/${encodeURIComponent(number)}`,
      signal,
    );
    if (!record) return { outcome: "not-configured" };
    return { outcome: "found", record };
  } catch (error) {
    if (typeof error === "object" && error !== null && (error as HttpError).status === 404) {
      return { outcome: "absent" };
    }
    return {
      outcome: "unavailable",
      reason: error instanceof Error ? error.message : "the request did not complete",
    };
  }
}
