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
import type { ManualResponse, ResolvedElement, SeenElement } from "./design-manual";
import { parseManualHits } from "./design-manual";

const MANUAL_URL = "https://tmdesigncodes.uspto.gov/dscm/proxy/api/search";

/**
 * Caps, because a vision model can report a lot of elements.
 *
 * `terms` bounds requests per search; `hitsPerTerm` stops one broad word
 * ("star" returns seventeen codes) from swamping the classification with a
 * single observation's worth of evidence.
 */
export const MANUAL_LIMITS = {
  terms: 12,
  hitsPerTerm: 3,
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
  const resolved: ResolvedElement[] = [];

  for (const element of elements.slice(0, MANUAL_LIMITS.terms)) {
    const response = await lookupTerm(element.term, signal);
    const hits = response
      ? parseManualHits(response, element.term).slice(0, MANUAL_LIMITS.hitsPerTerm)
      : [];
    resolved.push({ ...element, hits });
  }

  return resolved;
}
