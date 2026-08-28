/**
 * The requests that retrieve a mark's Board proceedings.
 *
 * `ttab.ts` holds the reasoning, the query and the parsing, and is pure. This
 * makes the calls and nothing else.
 *
 * NO CREDENTIAL, which is the only reason this channel exists. Probed live,
 * TTABVUE is server-rendered and public — the same keyless surface a mark's
 * drawing and its status view come from — so a deployment with no key of any
 * kind still answers "has this mark been opposed?".
 */
import { requestText } from "./http.server";
import { type TtabResult, answered, parseProceedings, readProceedings, searchUrl } from "./ttab";

/** A result page for one serial is tens of kilobytes; this sits well inside it. */
const LIMITS = { timeoutMs: 12_000, retries: 1 } as const;

export async function fetchProceedings(serial: string, signal?: AbortSignal): Promise<TtabResult> {
  const clean = serial.replace(/\D/g, "");
  if (!clean) return { outcome: "absent" };

  let page: string;
  try {
    page = await requestText(searchUrl(clean, "All"), { ...LIMITS, signal });
  } catch {
    // Deliberately no detail. § What a reader is never told — the reader can
    // act on "not retrieved" and on nothing else, and the log keeps the rest.
    return { outcome: "unavailable" };
  }

  // A page that is not TTABVUE's cannot be read as an answer, and an empty
  // result IS its search form — see § An empty result is TTABVUE's search form.
  if (!answered(page)) return { outcome: "unavailable" };

  const rows = parseProceedings(page);
  if (!rows.length) return { outcome: "absent" };

  /*
   * THE SECOND REQUEST IS ONLY MADE WHEN THERE IS SOMETHING TO ASK ABOUT.
   *
   * `procstatus=Pending` returns the subset the Board still has open, so the
   * set difference gives every row its status exactly. The ordinary record has
   * no proceedings at all and pays for one request; only a contested one pays
   * for two, which is the shape § Live sources already asks of every metered
   * path even though neither of these is metered.
   *
   * A FAILURE HERE LOSES THE STATUS, NEVER THE PROCEEDINGS. `pendingNumbers`
   * stays `undefined`, every row's `pending` stays `undefined`, and `limitsOf`
   * says the open/closed question was not checked — rather than the whole panel
   * failing, or every proceeding silently reading as closed.
   */
  let pendingNumbers: Set<string> | undefined;
  try {
    const live = await requestText(searchUrl(clean, "Pending"), { ...LIMITS, signal });
    if (answered(live)) {
      pendingNumbers = new Set(parseProceedings(live).map((row) => row.number));
    }
  } catch {
    pendingNumbers = undefined;
  }

  return { outcome: "found", ...readProceedings(rows, clean, pendingNumbers) };
}
