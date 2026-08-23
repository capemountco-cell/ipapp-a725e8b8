/**
 * USPTO design search codes — visual similarity without a model.
 *
 * WHAT THESE ARE. Every trademark with a figurative element is classified by a
 * USPTO examiner into a hierarchical taxonomy of design elements, and the
 * classification travels on the record. The Apple logo carries `031507`,
 * `031526`, `040107`, `090301`. Two marks sharing codes share the visual
 * elements an examiner catalogued them under.
 *
 * WHY THIS AND NOT AN IMAGE MODEL. There is no bulk source of USPTO trademark
 * drawings — the bulk catalogue was queried directly and all eight trademark
 * products are labelled "(No Images)", while patents get TIFF and PDF sets.
 * Assembling a corpus means 6.4M individual keyed requests. These codes are
 * already on records prop retrieves anyway, cost nothing, and are the
 * classification examiners themselves search with, which makes a match here
 * something a reader can check rather than a number prop invented.
 *
 * WHAT IT CANNOT DO. It cannot start from an uploaded image. Turning a picture
 * into a design code is the classifier all over again. This answers "what
 * resembles this REGISTERED mark", never "what resembles my logo".
 *
 * Pure — no I/O, so the ranking is testable without a network.
 */

import { CATEGORY_FREQUENCY, FREQUENCY_SAMPLE, SECTION_FREQUENCY } from "./design-code-frequency";
import { DESIGN_CODE_NAMES } from "./design-code-names";
import type { WeightedCode } from "./design-manual";

/** A parsed code. USPTO writes them dotted; the index sends them bare. */
export interface DesignCode {
  /** As the index supplies it: `031507`. */
  raw: string;
  /** As USPTO writes it: `03.15.07`. */
  formatted: string;
  /** Broadest tier — the kind of thing depicted. */
  category: string;
  /** Middle tier, within the category. */
  division: string;
  /** The specific element. */
  section: string;
}

/**
 * `031507` → `03.15.07`.
 *
 * Six digits, three tiers of two. Anything else is returned as `undefined`
 * rather than padded or truncated into a code that would then match the wrong
 * things — a malformed code is better absent than silently reinterpreted.
 *
 * The dotted form is USPTO's own notation and is what an examiner would
 * recognise. Names come from `describeCode`, which reads USPTO's captured
 * manual — never from a label written here.
 */
export function parseDesignCode(raw: string | null | undefined): DesignCode | undefined {
  const digits = (raw ?? "").replace(/\D/g, "");
  if (digits.length !== 6) return undefined;

  const [category, division, section] = [
    digits.slice(0, 2),
    digits.slice(2, 4),
    digits.slice(4, 6),
  ] as [string, string, string];

  return {
    raw: digits,
    formatted: `${category}.${division}.${section}`,
    category,
    division,
    section,
  };
}

export function parseDesignCodes(raw: readonly (string | null | undefined)[] | null | undefined) {
  const seen = new Set<string>();
  const out: DesignCode[] = [];
  for (const value of raw ?? []) {
    const code = parseDesignCode(value);
    if (!code || seen.has(code.raw)) continue;
    seen.add(code.raw);
    out.push(code);
  }
  return out;
}

/**
 * How much credit a pair of codes earns, by how deep their agreement runs.
 *
 * The tiers are the taxonomy's own. Two marks on the identical section depict
 * the same catalogued element; two in the same division depict related ones;
 * a shared category alone is very weak — it says only that both contain, say,
 * some kind of plant, which a large share of all figurative marks do.
 *
 * The category weight is deliberately small for that reason. Set it much higher
 * and every mark in a populous category ranks as similar to every other, which
 * produces a list that is long, confident and useless.
 */
export const CODE_WEIGHTS = { section: 1, division: 0.45, category: 0.12 } as const;

/* ---------- USPTO's geometric grid ---------- */

/**
 * Category 26's shape divisions: circles, ovals, triangles, diamonds, squares,
 * rectangles, quadrilaterals, polygons.
 *
 * They form a GRID. Every one carries the same section numbers with the same
 * meanings — `.01` carrier borders, `.02` plain, `.12` with bars and bands,
 * `.13` two of them, `.28` miscellaneous designs with that overall shape — so
 * only the division says which shape it is. `design-codes.test.ts` verifies the
 * grid against USPTO's own captured names rather than trusting this comment.
 *
 * 26.17 (lines, bands, bars) and 26.19 (solids) are deliberately absent. Their
 * sections mean directions and forms, not the same grid.
 */
export const SHAPE_DIVISIONS = [
  "2601",
  "2603",
  "2605",
  "2607",
  "2609",
  "2611",
  "2613",
  "2615",
] as const;

/**
 * The four-sided divisions, and the reason this whole section exists.
 *
 * A DIAMOND, A SQUARE, A RECTANGLE AND A QUADRILATERAL ARE ALL FOUR-SIDED, AND
 * WHICH ONE AN EXAMINER PICKS IS NOT PREDICTABLE FROM THE DRAWING. USPTO
 * classified 7-Eleven's tapered striped panel as `26.07.28` — "Diamond shapes
 * (miscellaneous overall shape)". Any honest reading of that panel, or of a
 * logo copying it, calls it a quadrilateral and lands in `26.13`. Two adjacent
 * cells of the same grid, describing the same figure, and an exact-section
 * search can never cross between them: measured on the live index, a correct
 * quadrilateral reading retrieved none of 7-Eleven's marks out of 88,167
 * matches, while the same reading widened across the family put the trapezoid
 * at rank 141 of 104,143 — inside the pool the comparison actually ranks.
 *
 * This is not a rule about 7-Eleven. It is a rule about a taxonomy that offers
 * four names for one shape and no way to tell which was used.
 */
export const FOUR_SIDED_DIVISIONS = ["2607", "2609", "2611", "2613"] as const;

/**
 * The sections that describe a shape as the mark's OWN OUTLINE.
 *
 * `.01` carriers and border fields, `.28` miscellaneous designs with that
 * overall shape. A plain shape word is evidence of exactly this much: that the
 * mark has that outline. Whether there are two of them, whether one is shaded,
 * whether the border is decorative — those are other sections, and the word
 * says nothing about them.
 *
 * `.02` (plain) AND `.21` (shaded) WERE TRIED HERE AND MEASURABLY MADE THINGS
 * WORSE. The case for them looked strong: 7-Eleven's two registered logo marks
 * are `260921 + 261302` and `260901 + 261302`, a shaded square and a plain
 * quadrilateral, so uploading the GENUINE logo could not retrieve the company
 * that owns it. Adding both sections did not fix that — and it cost the one
 * case that worked. `26.01.21`, shaded circles, is one of the commonest codes
 * in the register; including it took the Buc-ee's beaver search from 23,509
 * candidates to 130,060 and dropped the correct answer from rank 2 to rank 88.
 *
 * A shape word cannot carry a mark that is only ever described by its shape.
 * That is a limit of the classification, not a cut that can be tuned.
 */
export const SHAPE_OUTLINE_SECTIONS = ["01", "28"] as const;

/**
 * Sections that describe the shape AND something else, and must survive intact.
 *
 * `.08` letters forming its perimeter, `.09` made of figures, objects, humans,
 * plants or animals, `.11` those comprising it, `.12` with bars, bands and
 * lines. Each is strictly more specific than the outline, so collapsing one
 * into `.01`/`.28` throws away the best information prop has.
 *
 * IT DID EXACTLY THAT, AND IT COST THE GUCCI CONTROL. Gucci's interlocking GG
 * is registered under `26.01.11` — "letters, numerals, punctuation, geometric
 * figures, objects, humans, plants or animals comprising a CIRCLE". A reading
 * of "letter" and "circle" reaches `26.01.08`, its immediate neighbour; the
 * expansion then replaced it with a generic circle outline, and the search went
 * from finding Gucci at rank 174 to not finding it in 500. The one code that
 * described what the mark actually is got traded for two that describe a ring.
 *
 * Verified against USPTO's captured names in `design-codes.test.ts`.
 */
export const SHAPE_COMPOUND_SECTIONS = ["08", "09", "11", "12"] as const;

const shapeDivisions: ReadonlySet<string> = new Set(SHAPE_DIVISIONS);
const fourSided: ReadonlySet<string> = new Set(FOUR_SIDED_DIVISIONS);
const compoundSections: ReadonlySet<string> = new Set(SHAPE_COMPOUND_SECTIONS);

/**
 * Rewrites shape codes into the outline of their shape family.
 *
 * A code in a shape division is REPLACED, not supplemented — see
 * `SHAPE_OUTLINE_SECTIONS` for why. Everything else passes through untouched,
 * so a beaver stays a beaver and a band stays a band.
 *
 * WEIGHT IS CONSERVED. A code carrying one share becomes a family of sixteen
 * carrying a sixteenth each, so widening the search never costs the other terms
 * anything — which is what makes a family this broad safe to ask for at all.
 * Codes landing on the same family member accumulate, so a reading that says
 * both "square" and "quadrilateral" asserts the four-sided outline twice as
 * strongly as one that says either alone, exactly as it should.
 *
 * Order is by weight, so `weighCodes`'s ranking still shows through.
 */
export function expandShapeFamily(codes: readonly WeightedCode[]): WeightedCode[] {
  const weight = new Map<string, number>();
  const add = (code: string, value: number) => weight.set(code, (weight.get(code) ?? 0) + value);

  for (const entry of codes) {
    const code = parseDesignCode(entry.code);
    const division = code ? `${code.category}${code.division}` : "";

    // A compound section says more than the outline does — see
    // `SHAPE_COMPOUND_SECTIONS`. It passes through with its full weight.
    if (!code || !shapeDivisions.has(division) || compoundSections.has(code.section)) {
      add(entry.code.replace(/\D/g, "") || entry.code, entry.weight);
      continue;
    }

    const family = fourSided.has(division) ? FOUR_SIDED_DIVISIONS : [division];
    const share = entry.weight / (family.length * SHAPE_OUTLINE_SECTIONS.length);
    for (const sibling of family) {
      for (const section of SHAPE_OUTLINE_SECTIONS) add(`${sibling}${section}`, share);
    }
  }

  return [...weight]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([code, value]) => ({ code, weight: value }));
}

/* ---------- rarity ---------- */

/**
 * How much a shared code is worth, given how common it is.
 *
 * THE PROBLEM THIS SOLVES, observed on live data. Ranking by raw agreement puts
 * a lion mark next to a raspberry mark, because both carry codes for the
 * geometric borders and lines around the artwork rather than because either
 * depicts an animal. Those decorative codes sit on a large share of all
 * figurative marks — they are the design equivalent of "the" and "of", and
 * counting them equally drowns the codes that actually describe the subject.
 *
 * This is inverse document frequency, normalised into `(0, 1]`, floored so a
 * ubiquitous code is discounted rather than erased — two marks really do share
 * something when they share a border, just not much.
 */
export type CodeWeight = (code: DesignCode) => number;

/**
 * The floor. A ubiquitous code is discounted, never erased — two marks really
 * do share something when they share a border, and a mark sharing one should
 * still rank above a mark sharing nothing at all.
 *
 * Low deliberately, and the number is chosen against a measurement rather than
 * to taste. On the sampled register a genuine subject code scores around 0.15,
 * and marks commonly share three or four decorative codes at once because a
 * single frame is classified under several. A floor of 0.08 let three shared
 * borders (0.24) outrank one shared animal (0.15) — which is the exact ranking
 * this whole mechanism exists to prevent. At 0.02 it takes seven.
 */
export const MIN_RARITY = 0.02;

/** Marks carrying a code, and marks counted, from a measured sample. */
export interface FrequencySample {
  marks: number;
  bySection: ReadonlyMap<string, number>;
  byCategory: ReadonlyMap<string, number>;
}

const EMPTY_SAMPLE: FrequencySample = { marks: 0, bySection: new Map(), byCategory: new Map() };

export function codeRarity(
  pool: readonly (readonly DesignCode[])[],
  /**
   * A frequency table measured across the register — see
   * `design-code-frequency.ts`. Omit it and rarity is estimated from the pool
   * alone, which is what the shipped path deliberately does not do.
   */
  prior: FrequencySample = EMPTY_SAMPLE,
): CodeWeight {
  /*
   * THE PRIOR IS NOT AN OPTIMISATION, IT IS THE THING THAT MAKES THIS WORK.
   *
   * Rarity was first estimated from the query's own pool, on the reasoning that
   * a code common in this class carries no information about this class. That
   * reasoning is sound and the sample size defeats it. Half the corpus is
   * standard-character marks carrying no classification at all, so a pool of two
   * hundred rows yields twenty to forty classified ones — and at n=30 every
   * individual code looks rare, including the borders.
   *
   * Measured across 45 classes instead, the picture is unambiguous: category 26
   * — geometric figures, the borders and frames drawn around artwork — sits on
   * roughly two thirds of all design-classified marks, and fifteen of the
   * sixteen most common individual codes are decorative. That is a fact about
   * the taxonomy, and it cannot be recovered from thirty rows.
   *
   * The two observations are POOLED rather than blended by a tuned weight:
   * counts add, totals add. It is the same estimator over more evidence, it
   * needs no coefficient anyone would have to justify, and with no prior
   * supplied it reduces exactly to the pool-only behaviour.
   */
  const bySection = new Map(prior.bySection);
  const byCategory = new Map(prior.byCategory);
  const marks = prior.marks + pool.length;
  if (marks === 0) return () => 1;

  for (const codes of pool) {
    // Counted once per MARK, not once per occurrence — otherwise a single mark
    // classified under six sections of one category would inflate that
    // category's apparent commonness on its own.
    for (const raw of new Set(codes.map((c) => c.raw))) {
      bySection.set(raw, (bySection.get(raw) ?? 0) + 1);
    }
    for (const category of new Set(codes.map((c) => c.category))) {
      byCategory.set(category, (byCategory.get(category) ?? 0) + 1);
    }
  }

  const ceiling = Math.log(marks + 1);
  const idf = (seen: number) => Math.log((marks + 1) / (seen + 1)) / ceiling;

  /*
   * BOTH TIERS, MULTIPLIED — and the category tier is what makes this work.
   *
   * Section frequency alone is not enough. Any single border code is
   * individually uncommon even in the measured sample — there are dozens of
   * them — so section-only rarity scores each one as informative, and the lion
   * still comes back ranked against the raspberry because both are in a
   * rectangle.
   *
   * Its CATEGORY is not uncommon at all, and that is the signal. Discounting a
   * code by how ordinary its whole category is demotes decorative
   * classification without a hardcoded list of which categories are decorative.
   * That the measurement is right is now checkable: USPTO's own manual names
   * category 26 "Geometric figures and solids" and 27 "Forms of writing", the
   * two the counts single out. The ranking still derives from the counts, not
   * from those names — a taxonomy revision must not silently change scoring.
   */
  return (code) => {
    const combined = idf(bySection.get(code.raw) ?? 0) * idf(byCategory.get(code.category) ?? 0);
    return Math.min(1, Math.max(MIN_RARITY, combined));
  };
}

function pairWeight(a: DesignCode, b: DesignCode): number {
  if (a.raw === b.raw) return CODE_WEIGHTS.section;
  if (a.category === b.category && a.division === b.division) return CODE_WEIGHTS.division;
  if (a.category === b.category) return CODE_WEIGHTS.category;
  return 0;
}

/**
 * The strongest agreement one code finds anywhere in a set, discounted by how
 * common the agreement is. `Math.min` of the two rarities is the conservative
 * reading: a match is only as informative as its more ordinary half.
 */
const bestAgainst = (code: DesignCode, others: readonly DesignCode[], rarity: CodeWeight): number =>
  others.reduce(
    (best, other) =>
      Math.max(best, pairWeight(code, other) * Math.min(rarity(code), rarity(other))),
    0,
  );

/**
 * Similarity of two marks' design classifications, 0 to 1.
 *
 * Scored in BOTH directions and divided by the combined size, which makes it
 * symmetric — `similarity(a, b)` and `similarity(b, a)` are the same number.
 * A one-directional best-match average is not symmetric, and an asymmetric
 * similarity produces rankings that change depending on which mark you happened
 * to open, which is indefensible in a research tool.
 *
 * Dividing by the combined size also stops a heavily-classified mark from
 * dominating: a mark with twelve codes that shares one of them with a
 * two-code mark scores low, correctly — they have one element in common out of
 * fourteen, not "one out of two".
 */
export function designSimilarity(
  a: readonly DesignCode[],
  b: readonly DesignCode[],
  /** Omit for unweighted agreement — see `codeRarity` for why you rarely should. */
  rarity: CodeWeight = () => 1,
): number {
  if (a.length === 0 || b.length === 0) return 0;

  const forward = a.reduce((sum, code) => sum + bestAgainst(code, b, rarity), 0);
  const backward = b.reduce((sum, code) => sum + bestAgainst(code, a, rarity), 0);

  return (forward + backward) / (a.length + b.length);
}

/* ---------- names ---------- */

// Typed explicitly: a `readonly [string, string]` tuple array widens the Map's
// value to `unknown` under this project's strictness settings.
const NAMES: ReadonlyMap<string, string> = new Map<string, string>(DESIGN_CODE_NAMES);

/**
 * What USPTO calls a code, at whatever depth it is given.
 *
 * `03.09.02` → "Small mammals other than rabbits, mice…", `26` → "Geometric
 * figures and solids". Accepts a code at any tier, so a category or division
 * match can be named as readily as an exact one.
 *
 * THIS WAS BELIEVED IMPOSSIBLE and the belief was wrong, which is worth a note
 * because it shaped the earlier design. This module used to argue that naming a
 * category meant inventing register vocabulary, since USPTO published the names
 * only through an application with no reachable data endpoint. The endpoint
 * exists: `tmdesigncodes.uspto.gov` proxies a browse route that returns a whole
 * category per request, with no credential. Every name here is USPTO's own —
 * `design-code-names.ts` is captured, not authored.
 *
 * Returns `undefined` rather than a placeholder for anything unrecognised. A
 * code prop cannot name is shown as the bare number, which is honest; inventing
 * a plausible name for it is the one outcome to avoid.
 */
export function describeCode(code: string): string | undefined {
  const digits = (code ?? "").replace(/\D/g, "");
  if (digits.length === 0 || digits.length > 6 || digits.length % 2 !== 0) return undefined;

  const dotted = (digits.match(/\d{2}/g) ?? []).join(".");
  return NAMES.get(dotted);
}

/** A code with USPTO's name attached, for display. */
export interface NamedCode {
  code: string;
  name: string | undefined;
}

export const nameCodes = (codes: readonly string[]): NamedCode[] =>
  codes.map((code) => ({ code, name: describeCode(code) }));

export interface SharedDesign {
  /** Codes both marks carry exactly. The strongest evidence. */
  section: string[];
  /** Same category and division, different section. */
  division: string[];
  /** Same category only. Weak, and shown as such. */
  category: string[];
}

/**
 * What two marks actually have in common, so the score can be shown its work.
 *
 * A similarity figure with nothing behind it is the kind of number this product
 * does not publish. Every ranking prop shows is accompanied by the codes that
 * produced it, and each one is a value USPTO put on the record.
 */
export function sharedDesign(a: readonly DesignCode[], b: readonly DesignCode[]): SharedDesign {
  const section = new Set<string>();
  const division = new Set<string>();
  const category = new Set<string>();

  for (const code of a) {
    for (const other of b) {
      if (code.raw === other.raw) section.add(code.formatted);
      else if (code.category === other.category && code.division === other.division) {
        division.add(`${code.category}.${code.division}`);
      } else if (code.category === other.category) category.add(code.category);
    }
  }

  // A pair that already agreed at a deeper tier is not also reported at a
  // shallower one — "shares 03.15.07 and also shares category 03" counts the
  // same agreement twice and reads as more evidence than there is.
  const deeperCategories = new Set([...section, ...division].map((value) => value.slice(0, 2)));
  const deeperDivisions = new Set([...section].map((value) => value.slice(0, 5)));

  return {
    section: [...section].sort(),
    division: [...division].filter((d) => !deeperDivisions.has(d)).sort(),
    category: [...category].filter((c) => !deeperCategories.has(c)).sort(),
  };
}

/* ---------- drawings ---------- */

/**
 * USPTO mark drawing codes, as the index reports them.
 *
 * `4` is a standard-character mark: registered as text with no claim to any
 * particular styling, so its "drawing" is just the words set in a default face
 * and there is nothing visual to compare. Those marks carry no design codes
 * either, which is consistent.
 */
export const DRAWING_CODE = {
  notAssigned: "0",
  typeset: "1",
  designOnly: "2",
  designWithWords: "3",
  standardCharacter: "4",
  stylisedWithDesign: "5",
  noDrawing: "6",
} as const;

/** Whether this mark has a figurative drawing worth showing or comparing. */
export function hasFigurativeDrawing(markDrawingCode: string | null | undefined): boolean {
  const code = (markDrawingCode ?? "").trim();
  return (
    code === DRAWING_CODE.typeset ||
    code === DRAWING_CODE.designOnly ||
    code === DRAWING_CODE.designWithWords ||
    code === DRAWING_CODE.stylisedWithDesign
  );
}

/**
 * The public TSDR drawing for a mark.
 *
 * Established by probing: this path serves a PNG with NO credential, while
 * `tsdrapi.uspto.gov/ts/cd/rawImage/{serial}` — the documented API route —
 * answers 401 without a TSDR key. Same registry, same image, and this one is
 * reachable, so prop can show a mark's drawing today rather than after a key
 * request. It is USPTO's own host, so the image is served from the register
 * rather than copied into prop.
 */
export function markDrawingUrl(serial: string): string {
  return `https://tsdr.uspto.gov/img/${encodeURIComponent(serial.trim())}/large`;
}

/**
 * The shipped rarity model: the measured register-wide sample, ready to pool
 * with whatever a query retrieves.
 *
 * Assembled once at module load rather than per search — it is 829 entries and
 * every design comparison needs it.
 */
export const REGISTER_FREQUENCY: FrequencySample = {
  marks: FREQUENCY_SAMPLE.classified,
  bySection: new Map(SECTION_FREQUENCY),
  byCategory: new Map(CATEGORY_FREQUENCY),
};

/* ---------- Nice classes ---------- */

/** Nice has 45 classes. `046` is not a narrower search, it is an empty one. */
export const NICE_CLASS_COUNT = 45;

/**
 * Nice classes from a typed list: `035, 43` → `["035", "043"]`.
 *
 * AN EMPTY BOX MUST PARSE TO NO CLASSES, and getting that wrong is what made
 * every unfiltered logo search return nothing at all. `"".split(/[,\s]+/)`
 * yields one EMPTY string, and `padStart(3, "0")` turned that into `"000"` — a
 * class that has never existed. The search then filtered the index to it,
 * matched nothing, and the screen reported "no mark in the indexed set carries
 * any of these design codes" directly beneath a hint reading "leave empty to
 * search every class prop has indexed".
 *
 * That is the failure this codebase keeps meeting from a new direction: a
 * request that never really ran, reported as a finding. Here it was the worst
 * version of it, because the finding was "nothing resembles your logo".
 *
 * The RANGE is checked for the same reason and not for tidiness. A class
 * outside 1–45 cannot match a row, so accepting one would narrow a search to
 * nothing while looking like a filter.
 */
export function parseNiceClasses(value: string): string[] {
  const out = new Set<string>();

  for (const part of value.split(/[,\s]+/)) {
    const trimmed = part.trim();
    // Dropped BEFORE padding. This is the whole bug: padding an empty string
    // invents a class rather than skipping one.
    if (!trimmed || !/^\d{1,3}$/.test(trimmed)) continue;

    const number = Number(trimmed);
    if (number < 1 || number > NICE_CLASS_COUNT) continue;
    out.add(String(number).padStart(3, "0"));
  }

  return [...out];
}
