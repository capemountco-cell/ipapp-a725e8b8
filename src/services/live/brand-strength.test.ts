/**
 * The portfolio assessment's honesty guarantees.
 *
 * This is the only figure in prop that is a JUDGEMENT rather than a count, so
 * the things worth pinning are not the arithmetic — they are the constraints
 * that keep a model's opinion from reading like a measurement.
 */
import { describe, expect, it } from "vitest";
import {
  bandFor,
  buildDigest,
  FALLBACK_LIMIT,
  normalizeStrength,
  STRENGTH_DISCLAIMER,
  STRENGTH_PROMPT,
  STRENGTH_SCHEMA,
} from "./brand-strength";

const profile = {
  metrics: {
    identifiableAssets: 12,
    trademarks: 9,
    patents: 3,
    active: 7,
    pending: 3,
    inactive: 1,
    undetermined: 1,
    jurisdictions: 1,
    recordedOwnerEntities: 2,
    assignmentEvents: 4,
    ownershipClarityPct: 83,
    dataCompletenessPct: 91,
  },
  assets: [
    { title: "SUPER FUELS", classifications: ["035", "043"], filingDate: "2021-04-02" },
    { title: "SUPER FUELS", classifications: ["043"], filingDate: "2021-04-02" },
    { title: "SUPER 7", classifications: ["009"], filingDate: "2019-01-10" },
    { title: "  ", classifications: [], filingDate: undefined },
  ],
  filingTrend: [
    { year: 2019, trademarks: 1, patents: 0 },
    { year: 2021, trademarks: 2, patents: 1 },
    { year: 2020, trademarks: 0, patents: 2 },
  ],
  coverage: { fromYear: 2019, toYear: 2021 },
  registers: [{ label: "USPTO" }],
};

describe("buildDigest", () => {
  it("carries NO entity name and no owner names", () => {
    /*
     * THE WHOLE DESIGN, not a detail. A model handed "Nike" returns a number
     * about Nike — its own prior — and that number is not traceable to any
     * record on the page. Handed a portfolio it returns a number about the
     * portfolio. Only the second is a finding prop can stand behind, which is
     * the same reason the logo prompt forbids naming the brand.
     */
    const digest = buildDigest(profile);
    const serialized = JSON.stringify(digest);

    expect(Object.keys(digest)).not.toContain("entity");
    expect(Object.keys(digest)).not.toContain("owners");
    expect(serialized).not.toMatch(/entityName|ownerName/);
  });

  it("takes its figures straight from the metrics", () => {
    const digest = buildDigest(profile);

    expect(digest.assets).toBe(12);
    expect(digest.trademarks).toBe(9);
    expect(digest.ownershipClarityPct).toBe(83);
    expect(digest.registers).toEqual(["USPTO"]);
  });

  it("deduplicates mark wording, so one name in eight classes is one name", () => {
    expect(buildDigest(profile).markSample).toEqual(["SUPER FUELS", "SUPER 7"]);
  });

  it("collects distinct classes, sorted", () => {
    expect(buildDigest(profile).classes).toEqual(["009", "035", "043"]);
  });

  it("orders filings most recent first and sums the two types", () => {
    expect(buildDigest(profile).recentFilings).toEqual([
      { year: 2021, count: 3 },
      { year: 2020, count: 2 },
      { year: 2019, count: 1 },
    ]);
  });
});

describe("normalizeStrength", () => {
  const answer = (over: Record<string, unknown> = {}) => ({
    score: 64,
    band: "established",
    summary: "Nine marks across three classes, mostly registered.",
    factors: [{ label: "Class coverage", finding: "Three Nice classes.", effect: "raises" }],
    limits: ["US registers only."],
    ...over,
  });

  it("derives the band from the score rather than trusting the model's", () => {
    /*
     * A model that returns 82 with "developing" would put a contradiction on
     * screen. The number is the answer; the band is a label for it, and only
     * one of them can be the authority.
     */
    expect(normalizeStrength(answer({ score: 82, band: "developing" }))?.band).toBe("extensive");
    expect(normalizeStrength(answer({ score: 10, band: "extensive" }))?.band).toBe("limited");
  });

  it("clamps a score outside 0-100 instead of rendering it", () => {
    expect(normalizeStrength(answer({ score: 140 }))?.score).toBe(100);
    expect(normalizeStrength(answer({ score: -5 }))?.score).toBe(0);
  });

  it("DROPS a factor with no finding, because that is a claim with no citation", () => {
    // The factors are what make the score inspectable. One with a label and no
    // evidence is exactly the thing this feature must not put on screen.
    const value = normalizeStrength(
      answer({
        factors: [
          { label: "Class coverage", finding: "Three Nice classes.", effect: "raises" },
          { label: "Vibes", finding: "", effect: "raises" },
          { label: "", finding: "Something.", effect: "lowers" },
        ],
      }),
    );

    expect(value?.factors).toHaveLength(1);
    expect(value?.factors[0]?.label).toBe("Class coverage");
  });

  it("reads an unrecognised effect as neutral, never as raising", () => {
    // A formatting slip must not be able to strengthen the reading.
    expect(
      normalizeStrength(
        answer({ factors: [{ label: "X", finding: "Y", effect: "definitely raises" }] }),
      )?.factors[0]?.effect,
    ).toBe("neutral");
  });

  it("NEVER returns an empty limits list", () => {
    /*
     * The caveat is the part that keeps this honest. A missing one presents a
     * partial-coverage judgement as a complete one.
     */
    expect(normalizeStrength(answer({ limits: [] }))?.limits).toEqual([FALLBACK_LIMIT]);
    expect(normalizeStrength(answer({ limits: undefined }))?.limits).toEqual([FALLBACK_LIMIT]);
  });

  it("refuses an answer with no usable score rather than defaulting to one", () => {
    // A default would be a judgement prop never made, sitting on screen looking
    // exactly like one it did.
    expect(normalizeStrength(answer({ score: "high" }))).toBeUndefined();
    expect(normalizeStrength(null)).toBeUndefined();
    expect(normalizeStrength("64")).toBeUndefined();
  });

  it("records which model formed the view", () => {
    expect(normalizeStrength(answer(), "gpt-5-nano")?.model).toBe("gpt-5-nano");
  });
});

describe("bandFor", () => {
  it("puts each score in one band, with no gap between them", () => {
    expect(bandFor(0)).toBe("limited");
    expect(bandFor(34)).toBe("limited");
    expect(bandFor(35)).toBe("developing");
    expect(bandFor(59)).toBe("developing");
    expect(bandFor(60)).toBe("established");
    expect(bandFor(79)).toBe("established");
    expect(bandFor(80)).toBe("extensive");
    expect(bandFor(100)).toBe("extensive");
  });
});

describe("what the prompt forbids", () => {
  it("rules out valuation, legal risk and registrability", () => {
    /*
     * These stay out of scope even though portfolio strength came in. Each is
     * a conclusion someone could be harmed by relying on, decided on evidence
     * prop does not hold.
     */
    expect(STRENGTH_PROMPT).toMatch(/do NOT estimate monetary value/i);
    expect(STRENGTH_PROMPT).toMatch(/registrable, enforceable, infringing/i);
  });

  it("forbids the model naming or guessing the company", () => {
    expect(STRENGTH_PROMPT).toMatch(/not given the company's name/i);
    expect(STRENGTH_PROMPT).toMatch(/do NOT name or speculate about the company/i);
  });

  it("requires every factor to quote the data", () => {
    expect(STRENGTH_PROMPT).toMatch(/must quote figures from the data/i);
    expect(STRENGTH_SCHEMA.properties.factors.items.required).toContain("finding");
  });

  it("requires limits on every answer", () => {
    expect(STRENGTH_SCHEMA.required).toContain("limits");
    expect(STRENGTH_PROMPT).toMatch(/"limits" must always list/i);
  });
});

describe("the disclaimer shown under every score", () => {
  it("says it is not a valuation and not an opinion on registrability", () => {
    expect(STRENGTH_DISCLAIMER).toMatch(/not a valuation/i);
    expect(STRENGTH_DISCLAIMER).toMatch(/registrable or enforceable/i);
  });

  it("says the model never sees the company name", () => {
    // The reader is entitled to know the score describes their records rather
    // than the model's memory of a brand.
    expect(STRENGTH_DISCLAIMER).toMatch(/never the company's name/i);
  });
});
