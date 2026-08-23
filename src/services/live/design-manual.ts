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

/* ---------- ranking the manual's answer ---------- */

/**
 * A manual hit with the reasons prop kept or dropped it.
 *
 * THE MANUAL IS A FULL-TEXT SEARCH AND ITS ORDER IS NOT RELEVANCE. That is the
 * fault this exists for, and it was doing real damage. `?query=numeral` answers
 * `dsc` led by `27.01.02` — "Letters or numerals forming representations of
 * ANIMALS" — followed by `27.03.03`, "animals forming letters or numerals". The
 * word "numerals" appears in every entry in category 27, so all twenty match,
 * and the ones about animals happen to come back first. prop kept the first
 * three and classified a convenience-store logo under small mammals.
 *
 * `?query=bands` is the same fault costing the opposite thing. It answers
 * `26.17.08, 20.01.25, 17.01.25, 02.01.24, 26.17.09, 26.17.06, 26.17.05,
 * 26.17.01, …` — a rubber band, a watch band and a marching band ahead of the
 * horizontal, diagonal and straight band codes. Taking the first three kept the
 * rubber band and DISCARDED `26.17.01` and `26.17.06`, which are exactly the
 * two codes USPTO put on 7-Eleven's striped trapezoid. A search for a logo
 * copying that trapezoid therefore could not retrieve it, on codes prop had
 * already been handed.
 *
 * Nothing here invents a code. Every candidate came back from USPTO and is
 * scored on USPTO's own wording; ranking a returned list is not authoring one.
 */
export interface RankedHit extends ManualHit {
  /**
   * How many DISTINCT terms in the same reading reached this code's category.
   *
   * The load-bearing signal, and the only one that separates a rubber band from
   * a horizontal band — nothing in either phrase can. A picture read as
   * "numeral", "quadrilateral" and "bands" reaches category 26 from all three
   * and categories 20, 17 and 02 from one apiece, through a single odd synonym.
   * Agreement across independent observations is what says which sense of the
   * word the picture actually used.
   */
  support: number;
  /**
   * USPTO's own index entry for this code LEADS with the searched word.
   *
   * The manual writes its entries head-first — "Bands, straight", "Bands,
   * diagonal" — so an entry whose head IS the term is the manual's primary
   * listing for that word, while "A single line, band, bar or diagonal" and
   * "Watch bands" merely contain it.
   */
  primary: boolean;
  /** Another term from the same reading that this code's USPTO name mentions. */
  corroborates?: string | undefined;
  score: number;
}

/** Weights. Deliberately small integers: the ordering, not a tuned curve. */
const RANK_WEIGHTS = { primary: 2, corroborates: 1 } as const;

/**
 * The element kinds USPTO builds its COMPOUND sections out of.
 *
 * MANY OF THE MANUAL'S SECTIONS DESCRIBE TWO THINGS AT ONCE, and that is what
 * makes a full-text search over it so misleading. `26.01.08` is "Letters,
 * numerals or punctuation forming or bordering the perimeter of a CIRCLE";
 * `27.01.02` is "Letters or numerals forming representations of ANIMALS". Both
 * match the word "numeral" perfectly and both are wrong for a numeral on a
 * striped panel, because prop never saw a circle and never saw an animal.
 *
 * So a compound section is kept only when the reading reports BOTH halves. The
 * words are USPTO's own — the element kinds its section names are written from,
 * and the eight shapes its geometric divisions are named for. Grouped into
 * families because the manual writes alternatives inside one clause: "Letters,
 * numerals or punctuation" is a list of things any of which satisfies it, not
 * three separate requirements.
 *
 * The honest consequence is that a term can now resolve to NOTHING. "numeral"
 * against a picture with no circle, oval, triangle or animal in it reaches no
 * code at all — which is correct, and is why none of 7-Eleven's own 62 marks
 * carries a numeral code for the 7 in its name. prop already says "USPTO's
 * manual has no code for this", and saying it is better than reaching for the
 * nearest compound and classifying a convenience store under small mammals.
 *
 * 126 of the manual's 1,407 sections name one of these, and reading them
 * confirms they are compounds — "Stars representing a human face or head of an
 * animal", "Grotesque men formed by letters". The residue is a handful that use
 * a family word as their own SUBJECT: `02.07.25` is "Other groups of humans",
 * so a reading that says "crowd" loses it. That costs one broad code out of a
 * category the same reading reaches through "men", "women" and "children", and
 * it is the right way round — a missing code is a gap prop reports, while a
 * wrong one is a finding prop invents.
 */
const ELEMENT_FAMILIES: ReadonlyArray<readonly string[]> = [
  ["letter", "numeral", "punctuation"],
  ["human", "animal", "plant", "object", "map"],
  ["circle"],
  ["oval"],
  ["triangle"],
  ["diamond"],
  ["square"],
  ["rectangle"],
  ["quadrilateral"],
  ["polygon"],
];

/**
 * Lowercased, letters only, and a plural trailing "s" removed.
 *
 * Enough for the manual's vocabulary — "bands" → "band", "numerals" →
 * "numeral", "quadrilaterals" → "quadrilateral" — and short words are left
 * alone so "as" and "is" survive intact.
 */
function stem(word: string): string {
  const plain = word.toLowerCase().replace(/[^a-z]/g, "");
  return plain.length >= 4 && plain.endsWith("s") ? plain.slice(0, -1) : plain;
}

const stemAll = (text: string): string[] => text.split(/\s+/).map(stem).filter(Boolean);

/** The manual's entries read "Head, qualifier" — this is the head. */
const headOf = (matched: string): string => (matched.split(",")[0] ?? "").trim();

/**
 * Reorders each term's hits by how well the whole reading supports them.
 *
 * Takes every term at once ON PURPOSE. A hit cannot be judged from its own term
 * — "bands" is a perfectly good match for a rubber band — only from whether the
 * rest of the picture agrees. Ranking term by term would have no way to know
 * that nothing else in this mark was made of rubber.
 *
 * `describe` supplies USPTO's name for a code. Injected rather than imported so
 * this module stays free of the 87 KB captured manual, and so a test can state
 * exactly which names it is ranking against.
 */
export function rankHits(
  byTerm: ReadonlyMap<string, readonly ManualHit[]>,
  describe: (code: string) => string | undefined,
): Map<string, RankedHit[]> {
  const stems = new Map([...byTerm.keys()].map((term) => [term, stem(term)] as const));
  const said = new Set([...byTerm.keys()].flatMap(stemAll));

  /**
   * A compound section describes two things. Keep it only when the picture had
   * both — see `ELEMENT_FAMILIES`.
   */
  const supported = (name: string): boolean => {
    const words = new Set(stemAll(name));
    return ELEMENT_FAMILIES.every(
      (family) => !family.some((kind) => words.has(kind)) || family.some((kind) => said.has(kind)),
    );
  };

  /*
   * Compounds the picture cannot support are removed BEFORE anything is
   * counted. A category reached only through discarded hits is not a category
   * this reading reached, and letting it vote would restore exactly the
   * agreement the filter just refuted.
   */
  const kept = new Map(
    [...byTerm].map(
      ([term, hits]) => [term, hits.filter((hit) => supported(describe(hit.code) ?? ""))] as const,
    ),
  );

  /* Which terms reached which category. Counted per TERM, never per hit — a
   * word that returns nine codes in one category is still one observation. */
  const termsByCategory = new Map<string, Set<string>>();
  for (const [term, hits] of kept) {
    for (const hit of hits) {
      const category = hit.code.slice(0, 2);
      const seen = termsByCategory.get(category) ?? new Set<string>();
      seen.add(term);
      termsByCategory.set(category, seen);
    }
  }

  const ranked = new Map<string, RankedHit[]>();

  for (const [term, hits] of kept) {
    const own = stems.get(term) ?? stem(term);

    const scored = hits.map((hit): RankedHit => {
      const support = termsByCategory.get(hit.code.slice(0, 2))?.size ?? 0;
      const primary = stem(headOf(hit.matched)) === own;

      /*
       * A code whose USPTO NAME mentions something else the reading reported.
       * "Quadrilaterals with bars, bands and lines" reached through "bands" and
       * naming the quadrilateral prop also saw describes this mark twice over.
       */
      const words = new Set(stemAll(describe(hit.code) ?? ""));
      const corroborates = [...stems].find(
        ([other, otherStem]) => other !== term && words.has(otherStem),
      )?.[0];

      return {
        ...hit,
        support,
        primary,
        corroborates,
        score:
          support +
          (primary ? RANK_WEIGHTS.primary : 0) +
          (corroborates ? RANK_WEIGHTS.corroborates : 0),
      };
    });

    // Code order breaks ties, so the same reading always resolves identically.
    scored.sort((a, b) => b.score - a.score || a.code.localeCompare(b.code));
    ranked.set(term, scored);
  }

  return ranked;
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
  return weighCodes(elements).map(({ code }) => code);
}

/** A code and how much of the picture it accounts for. */
export interface WeightedCode {
  code: string;
  /** Relative evidence, not a probability. Only the ratios between them matter. */
  weight: number;
}

const RANK: Record<ElementConfidence, number> = { certain: 3, likely: 2, possible: 1 };

/**
 * The codes a resolution produced, each carrying how much of the picture it
 * accounts for.
 *
 * ONE OBSERVATION IS ONE UNIT OF EVIDENCE, HOWEVER MANY CODES USPTO OFFERS FOR
 * IT — and that is the correction. The flat list this replaces let a term's
 * influence grow with the number of codes the manual happened to return for it,
 * which has nothing to do with the picture. Measured on a red apple bearing a
 * white cross: "apple" resolved to two codes, "cross" to four and "leaf" to six,
 * so two thirds of the query was about leaves. Apple Inc. holds many marks
 * classified `05.09.05` and nothing else — a perfect, exact answer — and they
 * ranked 494th, outside the pool entirely.
 *
 * So an element's confidence is its total mass and it is SPLIT across whatever
 * codes it reached. A beaver, which resolves to exactly one code, spends all of
 * its weight there; a border that scatters over six spends a sixth on each.
 * Rarity still applies downstream — this decides how much the picture asserts,
 * `codeRarity` decides how much the register's answer is worth.
 *
 * The knock-on effect is that widening a search stopped being expensive. Adding
 * sections to a shape family used to dilute every other term by lengthening the
 * query; now the family shares one element's mass however many members it has.
 */
export function weighCodes(elements: readonly ResolvedElement[]): WeightedCode[] {
  const weight = new Map<string, number>();

  for (const element of elements) {
    if (element.hits.length === 0) continue;
    const share = RANK[element.confidence] / element.hits.length;
    for (const hit of element.hits) {
      weight.set(hit.code, (weight.get(hit.code) ?? 0) + share);
    }
  }

  return [...weight]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([code, value]) => ({ code, weight: value }));
}
