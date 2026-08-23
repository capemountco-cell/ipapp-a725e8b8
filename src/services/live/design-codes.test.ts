import { describe, expect, it } from "vitest";

import { FREQUENCY_SAMPLE } from "./design-code-frequency";
import {
  CODE_WEIGHTS,
  FOUR_SIDED_DIVISIONS,
  MIN_RARITY,
  REGISTER_FREQUENCY,
  SHAPE_COMPOUND_SECTIONS,
  SHAPE_DIVISIONS,
  SHAPE_OUTLINE_SECTIONS,
  codeRarity,
  describeCode,
  designSimilarity,
  expandShapeFamily,
  hasFigurativeDrawing,
  markDrawingUrl,
  parseDesignCode,
  parseNiceClasses,
  NICE_CLASS_COUNT,
  parseDesignCodes,
  sharedDesign,
} from "./design-codes";

const codes = (...raw: string[]) => parseDesignCodes(raw);

/** One unit of evidence per code, which is what the old flat list assumed. */
const weigh = (raw: string[]) => raw.map((code) => ({ code, weight: 1 }));
const codesOf = (out: { code: string }[]) => out.map(({ code }) => code);

describe("parseDesignCode", () => {
  it("splits six digits into the taxonomy's three tiers", () => {
    expect(parseDesignCode("031507")).toEqual({
      raw: "031507",
      formatted: "03.15.07",
      category: "03",
      division: "15",
      section: "07",
    });
  });

  it("accepts the dotted form USPTO writes and the bare form the index sends", () => {
    expect(parseDesignCode("03.15.07")).toEqual(parseDesignCode("031507"));
  });

  it("rejects anything that is not six digits rather than padding it", () => {
    // A short code padded to six digits would be a DIFFERENT, real code, and
    // would then match marks that have nothing to do with this one.
    for (const bad of ["", "0315", "0315071", "abcdef", " ", null, undefined]) {
      expect(parseDesignCode(bad)).toBeUndefined();
    }
  });

  it("drops malformed entries from a list without dropping the rest", () => {
    expect(parseDesignCodes(["031507", "nope", null, "040107"]).map((c) => c.formatted)).toEqual([
      "03.15.07",
      "04.01.07",
    ]);
  });

  it("deduplicates codes that arrive in both notations", () => {
    expect(parseDesignCodes(["03.15.07", "031507"])).toHaveLength(1);
  });
});

describe("designSimilarity", () => {
  it("is symmetric", () => {
    // An asymmetric score would rank differently depending on which mark the
    // reader happened to open first, which is indefensible in a research tool.
    const a = codes("031507", "260121", "240102");
    const b = codes("031507", "270301");
    expect(designSimilarity(a, b)).toBeCloseTo(designSimilarity(b, a), 12);
  });

  it("scores an identical classification at the full section weight", () => {
    const a = codes("031507", "040107");
    expect(designSimilarity(a, a)).toBeCloseTo(CODE_WEIGHTS.section, 12);
  });

  it("ranks the tiers in taxonomy order: exact, then division, then category", () => {
    const subject = codes("031507");
    const exact = designSimilarity(subject, codes("031507"));
    const division = designSimilarity(subject, codes("031526"));
    const category = designSimilarity(subject, codes("030101"));
    const unrelated = designSimilarity(subject, codes("260121"));

    expect(exact).toBeGreaterThan(division);
    expect(division).toBeGreaterThan(category);
    expect(category).toBeGreaterThan(unrelated);
    expect(unrelated).toBe(0);
  });

  it("returns 0 when either mark carries no classification", () => {
    // Standard-character marks are the common case here — they are registered
    // as text with no figurative element, so there is nothing to compare.
    expect(designSimilarity(codes("031507"), [])).toBe(0);
    expect(designSimilarity([], codes("031507"))).toBe(0);
    expect(designSimilarity([], [])).toBe(0);
  });

  it("does not let a heavily classified mark dominate on one shared code", () => {
    const twoCodes = codes("031507", "040107");
    const many = codes("031507", "260121", "270301", "240102", "050102", "090301");
    // One element in common out of eight, not "one out of two".
    expect(designSimilarity(twoCodes, many)).toBeLessThan(
      designSimilarity(twoCodes, codes("031507", "040107")),
    );
    expect(designSimilarity(twoCodes, many)).toBeLessThan(0.3);
  });

  it("never exceeds 1", () => {
    const a = codes("031507", "031526", "040107");
    expect(designSimilarity(a, a)).toBeLessThanOrEqual(1);
  });
});

describe("codeRarity", () => {
  const decorative = "260117";
  const subject = "030101";

  /** A pool where a border code is everywhere and an animal code is not. */
  const pool = [
    ...Array.from({ length: 40 }, () => codes(decorative, "260121")),
    codes(subject, decorative),
    codes("050102"),
  ];

  it("discounts a code that sits on most of the pool", () => {
    const rarity = codeRarity(pool);
    expect(rarity(codes(decorative)[0]!)).toBeLessThan(rarity(codes(subject)[0]!));
  });

  it("floors the discount rather than erasing it", () => {
    // Two marks really do share something when they share a border. Just not much.
    const rarity = codeRarity(pool);
    expect(rarity(codes(decorative)[0]!)).toBeGreaterThanOrEqual(MIN_RARITY);
  });

  it("never exceeds 1, so a rarity weight can only ever discount", () => {
    const rarity = codeRarity(pool);
    for (const raw of [decorative, subject, "999999", "050102"]) {
      expect(rarity(codes(raw)[0]!)).toBeLessThanOrEqual(1);
    }
  });

  it("falls back to unweighted agreement with nothing measured at all", () => {
    expect(codeRarity([])(codes(subject)[0]!)).toBe(1);
  });

  it("uses a measured prior when the pool alone is too small to mean anything", () => {
    /*
     * The real failure this guards. A pool of five classified marks makes every
     * code in it look rare, including the border codes that in fact sit on two
     * thirds of the register — so a match on a border outranks a match on the
     * subject. The prior is what carries that knowledge into a small pool.
     */
    const tinyPool = [
      codes(decorative, subject),
      codes("050102"),
      codes("270301"),
      codes("090305"),
      codes("160307"),
    ];
    const prior = {
      marks: 3000,
      bySection: new Map([
        [decorative, 900],
        [subject, 40],
      ]),
      byCategory: new Map([
        ["26", 2000],
        ["03", 120],
      ]),
    };

    const poolOnly = codeRarity(tinyPool);
    const withPrior = codeRarity(tinyPool, prior);

    // Seen once in five, the border code looks exactly as rare as the animal
    // code — the pool cannot tell them apart at all.
    expect(poolOnly(codes(decorative)[0]!)).toBeCloseTo(poolOnly(codes(subject)[0]!), 10);

    // Measured across the register they are nothing alike.
    expect(withPrior(codes(decorative)[0]!)).toBeLessThan(withPrior(codes(subject)[0]!));
    expect(withPrior(codes(subject)[0]!) / withPrior(codes(decorative)[0]!)).toBeGreaterThan(2.5);
  });

  it("pools the prior and the observation rather than replacing one with the other", () => {
    // Counts add and totals add — the same estimator over more evidence, with
    // no blending coefficient anyone would have to justify. A code absent from
    // the prior but everywhere in the pool must still be discounted.
    const prior = { marks: 100, bySection: new Map(), byCategory: new Map() };
    const localOnly = Array.from({ length: 60 }, () => codes("990101"));
    const rarity = codeRarity(localOnly, prior);
    expect(rarity(codes("990101")[0]!)).toBeLessThan(rarity(codes("880202")[0]!));
  });

  it("ranks a shared subject above several shared decorative codes", () => {
    // This is the whole reason rarity exists. Ranked on raw agreement, a lion
    // mark comes back beside a raspberry mark because both are drawn inside a
    // border — the decorative codes outnumber the one that says "animal".
    const rarity = codeRarity(pool);
    const lion = codes(subject, decorative, "260121");
    const raspberry = codes(decorative, "260121");
    const otherAnimal = codes("030121");

    expect(designSimilarity(lion, otherAnimal, rarity)).toBeGreaterThan(
      designSimilarity(lion, raspberry, rarity),
    );
  });

  it("counts a code once per mark, not once per occurrence", () => {
    // A single mark classified under six sections of one category would
    // otherwise inflate that category's apparent commonness on its own.
    const oneBusyMark = [codes("260101", "260102", "260103", "260104", "260105", "260106")];
    const rarity = codeRarity([...oneBusyMark, codes("030101"), codes("050102")]);
    expect(rarity(codes("260101")[0]!)).toBeGreaterThan(MIN_RARITY);
  });
});

describe("the measured register frequency", () => {
  it("is a real sample, large enough to mean something", () => {
    // A vacuous table would make every assertion below pass while the ranking
    // silently reverted to pool-only behaviour.
    expect(FREQUENCY_SAMPLE.classified).toBeGreaterThan(1000);
    expect(REGISTER_FREQUENCY.bySection.size).toBeGreaterThan(500);
    expect(REGISTER_FREQUENCY.marks).toBe(FREQUENCY_SAMPLE.classified);
  });

  it("counts marks, so no code can appear on more marks than were classified", () => {
    for (const [code, count] of REGISTER_FREQUENCY.bySection) {
      expect(count, `${code} counted more times than there are marks`).toBeLessThanOrEqual(
        FREQUENCY_SAMPLE.classified,
      );
    }
    for (const [category, count] of REGISTER_FREQUENCY.byCategory) {
      expect(count, `category ${category}`).toBeLessThanOrEqual(FREQUENCY_SAMPLE.classified);
    }
  });

  it("holds the fact the whole ranking depends on: decorative codes dominate", () => {
    /*
     * Category 26 — the geometric figures drawn around artwork — sits on about
     * two thirds of all design-classified marks. Every ranking decision here
     * follows from that measurement, so if a re-capture ever produced a table
     * where it did not, the rarity model would quietly stop working and this
     * test is what would say so.
     */
    const share = (REGISTER_FREQUENCY.byCategory.get("26") ?? 0) / FREQUENCY_SAMPLE.classified;
    expect(share).toBeGreaterThan(0.4);

    const commonest = [...REGISTER_FREQUENCY.bySection]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([code]) => code.slice(0, 2));
    // Decorative categories, not subject ones, at the top of the register.
    expect(commonest.every((category) => category === "26" || category === "27")).toBe(true);
  });

  it("ranks a subject match above several decorative ones, on real numbers", () => {
    // The LION case, from live data: a lion mark and a raspberry mark share
    // THREE border codes; the lion and another animal share one division. The
    // animal must win. It did not before the register-wide sample existed.
    const rarity = codeRarity([], REGISTER_FREQUENCY);
    const lion = codes("030101", "030121", "261702", "261705", "261709");
    const raspberry = codes("261702", "261705", "261709");
    const anotherAnimal = codes("030121", "260121");

    expect(designSimilarity(lion, anotherAnimal, rarity)).toBeGreaterThan(
      designSimilarity(lion, raspberry, rarity),
    );
  });
});

describe("sharedDesign", () => {
  it("reports each tier of agreement separately", () => {
    const shared = sharedDesign(codes("031507", "040107", "260121"), codes("031507", "041526"));
    expect(shared.section).toEqual(["03.15.07"]);
    expect(shared.category).toEqual(["04"]);
  });

  it("reports a division match when the sections differ", () => {
    expect(sharedDesign(codes("031507"), codes("031526")).division).toEqual(["03.15"]);
  });

  it("does not also report a shallower tier for a pair that already matched deeper", () => {
    // "shares 03.15.07 and also shares category 03" counts one agreement twice
    // and reads as more evidence than there is.
    const shared = sharedDesign(codes("031507"), codes("031507"));
    expect(shared.section).toEqual(["03.15.07"]);
    expect(shared.division).toEqual([]);
    expect(shared.category).toEqual([]);
  });

  it("is symmetric", () => {
    const a = codes("031507", "260121");
    const b = codes("031526", "260121");
    expect(sharedDesign(a, b)).toEqual(sharedDesign(b, a));
  });

  it("finds nothing between unrelated classifications", () => {
    expect(sharedDesign(codes("031507"), codes("260121"))).toEqual({
      section: [],
      division: [],
      category: [],
    });
  });
});

describe("drawings", () => {
  it("treats standard-character marks as having nothing to compare", () => {
    // Registered as text with no claim to styling — the "drawing" is the words
    // in a default face, and these marks carry no design codes either.
    expect(hasFigurativeDrawing("4")).toBe(false);
    expect(hasFigurativeDrawing("6")).toBe(false);
    expect(hasFigurativeDrawing("0")).toBe(false);
    expect(hasFigurativeDrawing(null)).toBe(false);
  });

  it("accepts every drawing code that carries a figurative element", () => {
    for (const code of ["1", "2", "3", "5"]) expect(hasFigurativeDrawing(code)).toBe(true);
  });

  it("points at USPTO's own host so the drawing is served from the register", () => {
    expect(markDrawingUrl("99129182")).toBe("https://tsdr.uspto.gov/img/99129182/large");
    expect(markDrawingUrl(" 99129182 ")).toBe("https://tsdr.uspto.gov/img/99129182/large");
  });
});

describe("parseNiceClasses", () => {
  it("returns NOTHING for an empty box", () => {
    /*
     * THE REGRESSION THIS EXISTS FOR, and it made the logo search useless.
     *
     * `"".split(/[,\s]+/)` yields one EMPTY string, and the old parser padded
     * that to "000" — a Nice class that has never existed. Every search with
     * the box left empty then filtered the index to class 000, matched nothing,
     * and reported "no mark in the indexed set carries any of these design
     * codes" directly beneath a hint reading "leave empty to search every class
     * prop has indexed".
     *
     * An empty filter must mean NO filter. Never a filter on nothing.
     */
    expect(parseNiceClasses("")).toEqual([]);
    expect(parseNiceClasses("   ")).toEqual([]);
    expect(parseNiceClasses(",")).toEqual([]);
    expect(parseNiceClasses(" , , ")).toEqual([]);
  });

  it("pads and splits a typed list", () => {
    expect(parseNiceClasses("035, 43")).toEqual(["035", "043"]);
    expect(parseNiceClasses("9")).toEqual(["009"]);
    expect(parseNiceClasses("35 43 9")).toEqual(["035", "043", "009"]);
  });

  it("drops a class outside the 45 that exist", () => {
    // Not tidiness: a class outside the range cannot match a row, so accepting
    // one narrows a search to nothing while looking like a filter.
    expect(parseNiceClasses("000")).toEqual([]);
    expect(parseNiceClasses("046")).toEqual([]);
    expect(parseNiceClasses("999")).toEqual([]);
    expect(parseNiceClasses(String(NICE_CLASS_COUNT))).toEqual(["045"]);
  });

  it("ignores anything that is not a number", () => {
    expect(parseNiceClasses("beaver")).toEqual([]);
    expect(parseNiceClasses("35, beaver, 43")).toEqual(["035", "043"]);
  });

  it("deduplicates, so one class is not sent twice", () => {
    expect(parseNiceClasses("35, 035, 35")).toEqual(["035"]);
  });
});

describe("rarity measured from the index rather than a small sample", () => {
  /*
   * WHAT WENT WRONG ON SCREEN. The shipped prior was captured from 1,947
   * classified marks and records `270102` — a stylised-lettering code — as
   * appearing ONCE. Rarity therefore treated it as near-unique evidence, and a
   * red numeral in a square came back ranked against fish logos, paw prints and
   * a letter A: everything sharing "this mark contains styled characters" and
   * nothing else.
   *
   * Measured across prop's own index of 686,197 marks, that code is on 1,518 of
   * them and its CATEGORY is on 77,720. These are the real figures.
   */
  const INDEX_SAMPLE = {
    marks: 686_197,
    bySection: new Map([
      ["270102", 1_518], // stylised lettering — the decorative one
      ["030902", 1_009], // small mammals — the distinctive one
    ]),
    byCategory: new Map([
      ["27", 77_720], // forms of writing: 11% of the index
      ["03", 40_000],
    ]),
  };

  it("ranks a shared ANIMAL above a shared lettering code", () => {
    const subject = parseDesignCodes(["27.01.02", "03.09.02"]);
    const lettering = parseDesignCodes(["27.01.02"]);
    const animal = parseDesignCodes(["03.09.02"]);

    const rarity = codeRarity([lettering, animal], INDEX_SAMPLE);

    expect(designSimilarity(subject, animal, rarity)).toBeGreaterThan(
      designSimilarity(subject, lettering, rarity),
    );
  });

  it("would have got that BACKWARDS on the tiny sample", () => {
    /*
     * The regression, stated as a fact rather than a worry. On the shipped
     * sample the lettering code looks 350x rarer than it is, so it outranks the
     * animal — which is exactly the list that reached the screen.
     */
    const stale = {
      marks: 1_947,
      bySection: new Map([
        ["270102", 1],
        ["030902", 30],
      ]),
      byCategory: new Map([
        ["27", 200],
        ["03", 300],
      ]),
    };

    const subject = parseDesignCodes(["27.01.02", "03.09.02"]);
    const lettering = parseDesignCodes(["27.01.02"]);
    const animal = parseDesignCodes(["03.09.02"]);
    const rarity = codeRarity([lettering, animal], stale);

    expect(designSimilarity(subject, lettering, rarity)).toBeGreaterThan(
      designSimilarity(subject, animal, rarity),
    );
  });
});

/**
 * USPTO's geometric grid, and the case it exists for.
 *
 * A tapered striped panel is a quadrilateral to any honest reader. USPTO
 * classified 7-Eleven's as `26.07.28` — a DIAMOND. Both cells describe the same
 * figure, and an exact-section search cannot cross between them, so a logo
 * copying that panel could not retrieve the mark it was copying.
 */
describe("the shape family", () => {
  it("is a real grid, checked against USPTO's own names", () => {
    /*
     * The claim this rule rests on: every shape division carries the same
     * section numbers meaning the same things. Asserted from the captured
     * manual rather than from a comment, so a taxonomy revision fails here
     * instead of silently changing what a search retrieves.
     */
    for (const division of SHAPE_DIVISIONS) {
      expect(describeCode(division), `division ${division} has no name`).toBeTruthy();
      for (const section of SHAPE_OUTLINE_SECTIONS) {
        expect(describeCode(`${division}${section}`), `${division}.${section}`).toBeTruthy();
      }
    }
  });

  it("names all four four-sided divisions as four-sided figures", () => {
    const names = FOUR_SIDED_DIVISIONS.map((d) => describeCode(d));
    expect(names).toEqual(["Diamonds", "Squares", "Rectangles", "Quadrilaterals"]);
  });

  it("widens a quadrilateral across every division USPTO might have used", () => {
    // The assertion the whole rule exists for: 26.07.28 must be reachable from
    // a reading that said "quadrilateral", because that is the cell USPTO put
    // 7-Eleven's panel in.
    const widened = codesOf(expandShapeFamily(weigh(["261302"])));
    expect(widened).toContain("260728");
    expect(widened).toContain("261328");
    expect(widened).toContain("260928");
    expect(widened).toContain("261128");
  });

  it("keeps a shape to its OWN family when it is not four-sided", () => {
    // A circle is not confusable with a rectangle, and widening it there would
    // buy nothing and cost precision.
    expect(codesOf(expandShapeFamily(weigh(["260102"])))).toEqual(["260101", "260128"]);
  });

  it("replaces a shape's other sections rather than adding to them", () => {
    /*
     * A plain shape word is evidence that the mark has that outline, and
     * nothing more — not that there are two of them, or that one is shaded.
     * Carrying all thirteen quadrilateral sections dilutes the query.
     */
    const widened = codesOf(expandShapeFamily(weigh(["261313", "261321"])));
    expect(widened).not.toContain("261313");
    expect(widened).not.toContain("261321");
  });

  it("PRESERVES a compound section rather than flattening it to an outline", () => {
    /*
     * `26.01.11` is "letters, numerals … comprising a CIRCLE", and it is the
     * code Gucci's interlocking GG is actually registered under. Collapsing a
     * compound into `.01`/`.28` trades the one code that describes what the
     * mark IS for two that describe a ring — measured, that took the Gucci
     * control from rank 174 to not found in 500.
     */
    for (const section of SHAPE_COMPOUND_SECTIONS) {
      const code = `2601${section}`;
      expect(codesOf(expandShapeFamily(weigh([code])))).toEqual([code]);
    }
  });

  it("names every compound section as describing two things", () => {
    // Checked against USPTO's own wording, so a taxonomy revision fails here
    // rather than silently changing what a search keeps.
    for (const section of SHAPE_COMPOUND_SECTIONS) {
      const name = describeCode(`2613${section}`) ?? describeCode(`2601${section}`) ?? "";
      expect(name, `26.xx.${section}`).toMatch(
        /letters|numerals|figures|objects|humans|plants|animals|bars|bands|lines/i,
      );
    }
  });

  it("leaves everything that is not a shape alone", () => {
    // A beaver stays a beaver; a band stays a band. 26.17 is lines and bands,
    // whose sections are directions and not part of the grid.
    expect(codesOf(expandShapeFamily(weigh(["030902", "261701", "261706"])))).toEqual([
      "030902",
      "261701",
      "261706",
    ]);
  });

  it("CONSERVES weight when it widens", () => {
    /*
     * The property that makes a family this broad safe to ask for: widening
     * splits one observation's mass, it never manufactures more. Without this
     * every added family member diluted every other term in the query.
     */
    const before = weigh(["261302"]);
    const after = expandShapeFamily(before);
    const sum = (xs: { weight: number }[]) => xs.reduce((t, x) => t + x.weight, 0);
    expect(sum(after)).toBeCloseTo(sum(before), 10);
    expect(after.length).toBe(FOUR_SIDED_DIVISIONS.length * SHAPE_OUTLINE_SECTIONS.length);
  });
});
