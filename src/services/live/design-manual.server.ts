/**
 * Requests to USPTO's Design Search Code Manual. Server-only.
 *
 * No credential — this is a public USPTO route. It still lives behind the
 * server boundary because every outbound request in prop goes through
 * `http.server.ts`, which times out, retries only transient failures and
 * redacts anything sensitive from errors.
 *
 * The endpoint was long recorded here as unreachable. It is not: the manual
 * application at `tmdesigncodes.uspto.gov` proxies its own API, and
 * `?query=<term>` answers with the codes matching that word. The earlier
 * conclusion came from probing the wrong parameter name.
 */
import { requestJson } from "./http.server";
import type { ManualHit, ManualResponse, ResolvedElement, SeenElement } from "./design-manual";
import { parseManualHits, rankHits } from "./design-manual";
import { describeCode } from "./design-codes";

const MANUAL_URL = "https://tmdesigncodes.uspto.gov/dscm/proxy/api/search";

/**
 * Caps, because a vision model can report a lot of elements.
 *
 * `terms` bounds requests per search; `hitsPerTerm` stops one broad word
 * ("star" returns seventeen codes) from swamping the classification with a
 * single observation's worth of evidence.
 *
 * `hitsPerTerm` WAS 3, AND A CAP ON AN UNRANKED LIST IS A COIN TOSS. The manual
 * answers a full-text search and returns its hits in no useful order, so taking
 * the first three took whichever three USPTO happened to serialise first:
 * `?query=bands` led with a rubber band and a watch band and put the horizontal,
 * diagonal and straight band codes sixth, seventh and eighth. Those last two are
 * on 7-Eleven's striped trapezoid, so a logo copying it could not be retrieved.
 *
 * The cap is still needed and is still small — what changed is that `rankHits`
 * decides WHICH ones it keeps. Six rather than three because the manual's own
 * primary listings for one word run to about that many: "Bands, curved",
 * "Bands, diagonal", "Bands, horizontal", "Bands, straight", "Bands, vertical",
 * "Bands, wavy" are six senses of one thing and a mark may be any of them.
 */
export const MANUAL_LIMITS = {
  terms: 12,
  hitsPerTerm: 6,
} as const;

/** Codes USPTO's manual returns for one plain-English term. */
export async function lookupTerm(
  term: string,
  signal?: AbortSignal | undefined,
): Promise<ManualResponse | undefined> {
  const query = term.trim();
  if (!query) return undefined;

  const url = new URL(MANUAL_URL);
  url.searchParams.set("query", query);

  return requestJson<ManualResponse>(url.toString(), { signal, timeoutMs: 20_000 }).catch(
    () => undefined,
  );
}

/**
 * Resolves what a vision model saw into codes USPTO assigns.
 *
 * Sequential rather than parallel, deliberately. This is an unmetered public
 * government endpoint being used on someone's behalf; a dozen terms is a dozen
 * quick requests, and firing them at once to save a second is not a trade worth
 * making against a service that owes prop nothing.
 *
 * A term that resolves to nothing is KEPT, with no hits. "prop saw a cape and
 * USPTO's manual has no code for it" is a real and useful thing for a result to
 * say — dropping it silently would make the reading look tidier than it was.
 */
export async function resolveElements(
  elements: readonly SeenElement[],
  signal?: AbortSignal | undefined,
): Promise<ResolvedElement[]> {
  const wanted = elements.slice(0, MANUAL_LIMITS.terms);

  /*
   * EVERY HIT IS COLLECTED BEFORE ANY IS DROPPED, and that ordering is the fix.
   * The cap used to be applied per term as each response arrived, which meant a
   * term was judged with no knowledge of the rest of the picture — and nothing
   * inside the word "bands" can tell a rubber band from the band across a
   * striped sign. `rankHits` sees all of them at once and scores each on
   * whether the other things prop saw agree with it.
   */
  const byTerm = new Map<string, ManualHit[]>();
  for (const element of wanted) {
    if (byTerm.has(element.term)) continue;
    const response = await lookupTerm(element.term, signal);
    byTerm.set(element.term, response ? parseManualHits(response, element.term) : []);
  }

  const ranked = rankHits(byTerm, describeCode);

  return wanted.map((element) => ({
    ...element,
    hits: (ranked.get(element.term) ?? []).slice(0, MANUAL_LIMITS.hitsPerTerm),
  }));
}
