/**
 * The one request that retrieves a mark's prosecution history.
 *
 * `tsdr-prosecution.ts` holds the reasoning, the vocabulary and the parsing,
 * and is pure. This makes the call and nothing else.
 *
 * NO CREDENTIAL, WHICH IS WHY THIS IS POSSIBLE AT ALL. Probed live: TSDR's
 * documented API (`tsdrapi.uspto.gov/ts/cd/casestatus/...`) answers `401`
 * without a TSDR key, and so does every document route under it. The STATUS
 * VIEW is server-rendered and public — the same keyless surface a mark's
 * drawing is served from — so a deployment with no TSDR key still reaches it.
 */
import { requestText } from "./http.server";
import {
  type ProsecutionResult,
  parseMadridBasis,
  parseProsecutionHistory,
  readProsecution,
} from "./tsdr-prosecution";

/** Only what a page this size needs; the history sits well inside it. */
const LIMITS = { timeoutMs: 12_000, retries: 1 } as const;

export async function fetchProsecution(
  serial: string,
  signal?: AbortSignal,
): Promise<ProsecutionResult> {
  const clean = serial.replace(/\D/g, "");
  if (!clean) return { outcome: "absent" };

  let page: string;
  try {
    page = await requestText(`https://tsdr.uspto.gov/statusview/sn${clean}`, {
      ...LIMITS,
      signal,
    });
  } catch {
    // Deliberately no detail. § What a reader is never told — the reader can
    // act on "not retrieved" and on nothing else, and the server log keeps the
    // rest.
    return { outcome: "unavailable" };
  }

  const events = parseProsecutionHistory(page);
  if (!events.length) return { outcome: "absent" };
  return { outcome: "found", ...readProsecution(events), madridBasis: parseMadridBasis(page) };
}
