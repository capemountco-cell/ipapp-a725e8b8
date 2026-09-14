/**
 * The one request that retrieves a mark's prosecution history.
 *
 * `tsdr-prosecution.ts` holds the reasoning, the vocabulary and the parsing,
 * and is pure. This makes the call and nothing else.
 *
 * NO CREDENTIAL, WHICH IS WHY THIS IS POSSIBLE AT ALL. Probed live: TSDR's
 * documented API (`tsdrapi.uspto.gov/ts/cd/casestatus/...`) answers `401`
 * without a TSDR key, and so does every document route UNDER THAT HOST. The
 * STATUS VIEW is server-rendered and public — the same keyless surface a
 * mark's drawing is served from — so a deployment with no TSDR key still
 * reaches it.
 *
 * AND THE SECOND HALF OF THAT USED TO READ "every document route", FULL STOP,
 * WHICH WAS NEVER MEASURED AND IS FALSE. `tsdr.uspto.gov/documentviewer` and
 * the `tsdrsec.uspto.gov` proxy it names both answer `200` with no credential
 * — so the office action itself was reachable the whole time this file said it
 * was not, and a card on five record surfaces told readers the letter could
 * not be read. See `office-action.server.ts`, which reads it. A documented
 * limit that is really a description of one's own code is the worst kind,
 * because it stops anyone looking.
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
