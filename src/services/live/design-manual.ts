/**
 * USPTO's Design Search Code Manual — pure mapping.
 *
 * WHAT THIS IS FOR, AND WHY IT IS THE WHOLE TRICK. prop needs to go from a
 * picture to design codes. Assigning a code is an examiner's judgement, and a
 * model that emitted codes directly would be inventing register vocabulary —
 * the one thing this codebase does not do.
 *
 * So the work is split. A vision model supplies ONLY plain English: "a beaver",
 * "a baseball cap", "a circle". USPTO's own manual turns those words into codes.
 * The model never sees a code and never produces one; every code that reaches a
 * result came back from USPTO. What prop is doing is looking words up in the
 * register's own index, which is exactly what a human filer does.
 *
 * That also makes the step inspectable. A result can show "prop read this as a
 * beaver, which USPTO codes 03.09.02 — Small mammals other than rabbits, mice…"
 * and a reader who disagrees can see precisely where it went wrong.
 *
 * Pure: no I/O. `design-manual.server.ts` makes the requests.
 */

/** The manual's response for one search. Codes carry `<em>` markup inline. */
export interface ManualResponse {
  /** Code → text fragments. USPTO marks matched terms with `<em>`. */
  dsc?: Record<string, string[]> | undefined;
  highlight?: Record<string, string[]> | undefined;
}

/** One code the manual returned for a term prop supplied. */
export interface ManualHit {
  /** Six-digit dotted code, as USPTO writes it. */
  code: string;
  /** The term prop searched, so a result can show its own reasoning. */
  term: string;
  /** USPTO's own wording for why this matched — the matched synonym. */
  matched: string;
}

const TAG = /<[^>]+>/g;
const SECTION = /^\d{2}\.\d{2}\.\d{2}$/;

/**
 * `<em>` markup appears INSIDE the response's keys, not only its values.
 *
 * A search for "03.09" returns the key `"<em>03.09</em>.02"`. Parsing values
 * while trusting keys yields codes with markup embedded, which then match
 * nothing and fail silently — the result is simply empty, never an error.
 */
export const stripMarkup = (value: string): string => value.replace(TAG, "").trim();

/**
 * Codes the manual returned, keeping only full six-digit sections.
 *
 * The manual also returns category and division rows, plus prose sections of
 * its own front matter keyed `intro`. Only a section is specific enough to
 * search a mark by, so the rest is dropped rather than padded into one.
 *
 * Category and division rows also arrive in a DIFFERENT SHAPE — their label is
 * split into single characters, so "Animals" is `["A","n","i","m","a","l","s"]`.
 * Nothing here reads those; `design-code-names.ts` carries the names instead.
 */
export function parseManualHits(response: ManualResponse, term: string): ManualHit[] {
  const source = response.dsc ?? response.highlight ?? {};
  const hits: ManualHit[] = [];

  for (const [rawKey, fragments] of Object.entries(source)) {
    const code = stripMarkup(rawKey);
    if (!SECTION.test(code)) continue;

    /*
     * The matched synonym, not the scope note. A section's fragments are a list
     * of terms it covers — "Aardvarks", "Beavers", "Squirrels" — plus a long
     * note. USPTO wraps whichever term matched in `<em>`, so the fragment
     * carrying markup is the one that explains this hit. Falling back to the
     * shortest fragment keeps a label rather than a paragraph.
     */
    const marked = (fragments ?? []).find((fragment) => TAG.test(fragment));
    TAG.lastIndex = 0;
    const texts = (fragments ?? []).map(stripMarkup).filter(Boolean);
    if (texts.length === 0) continue;

    const matched = marked
      ? stripMarkup(marked)
      : texts.reduce((shortest, text) => (text.length < shortest.length ? text : shortest));

    hits.push({ code, term, matched });
  }

  return hits;
}

/** How confident prop is that a term really describes the picture. */
export type ElementConfidence = "certain" | "likely" | "possible";

/**
 * One thing a vision model reported seeing.
 *
 * Deliberately holds no code. The model's entire output is English; codes are
 * attached afterwards, by USPTO.
 */
export interface SeenElement {
  /** What it is, in the plainest word available: "beaver", "baseball cap". */
  term: string;
  /** Where in the mark, if it helps a reader place it. */
  note?: string | undefined;
  confidence: ElementConfidence;
}

/** A term resolved through the manual, with everything needed to show its work. */
export interface ResolvedElement extends SeenElement {
  hits: ManualHit[];
}

/**
 * The codes a resolution produced, deduplicated and ordered.
 *
 * Ordered by how many separate terms landed on them: a code two independent
 * observations agree on describes the mark better than one a single uncertain
 * term reached.
 */
export function codesFrom(elements: readonly ResolvedElement[]): string[] {
  const weight = new Map<string, number>();
  const RANK: Record<ElementConfidence, number> = { certain: 3, likely: 2, possible: 1 };

  for (const element of elements) {
    for (const hit of element.hits) {
      weight.set(hit.code, (weight.get(hit.code) ?? 0) + RANK[element.confidence]);
    }
  }

  return [...weight].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([code]) => code);
}
