/**
 * The portfolio reading's honesty guarantees.
 *
 * This is the only thing on a profile page a reader cannot recompute from the
 * records, so the things worth pinning are not arithmetic — they are the
 * constraints that stop a model's prose reading as a measurement.
 *
 * The first of those is that there is NO SCORE. This started as a 0–100 figure
 * with bands, and the number had no referent: unlike "ownership clarity 83%",
 * "64 / 100" could not be checked against anything, and the invented band
 * thresholds gave it the shape of a rating it had not earned.
 */
import { describe, expect, it } from "vitest";
import {
  buildDigest,
  FALLBACK_LIMIT,
  normalizeReadingResult,
  READING_DISCLAIMER,
  READING_PROMPT,
  READING_SCHEMA,
} from "./portfolio-reading";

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

describe("no score, anywhere", () => {
  it("has no score field in the schema", () => {
    /*
     * THE CHANGE THIS FILE EXISTS TO PIN. A 0–100 figure sitting under a column
     * of traceable metrics borrows their credibility without having a
     * denominator of its own. Words can be checked against the records above
     * them; a number nobody defined cannot be checked against anything.
     */
    const keys = Object.keys(READING_SCHEMA.properties);

    expect(keys).not.toContain("score");
    expect(keys).not.toContain("band");
    expect(keys).not.toContain("rating");
    expect(keys).toEqual(["headline", "observations", "gaps", "limits"]);
  });

  it("forbids the model producing one anyway", () => {
    expect(READING_PROMPT).toMatch(/do NOT give a score, a rating, a grade/i);
    expect(READING_PROMPT).toMatch(/describing, not ranking/i);
  });

  it("says so on screen, so nobody looks for a number that is not there", () => {
    expect(READING_DISCLAIMER).toMatch(/not a score/i);
  });
});

describe("buildDigest", () => {
  it("carries NO entity name and no owner names", () => {
    /*
     * Handed "Nike" a model writes about Nike from memory, and that prose is
     * traceable to nothing on the page. Handed a portfolio it writes about the
     * portfolio. Same rule as the logo prompt forbidding brand names.
     */
    const digest = buildDigest(profile);

    expect(Object.keys(digest)).not.toContain("entity");
    expect(Object.keys(digest)).not.toContain("owners");
    expect(JSON.stringify(digest)).not.toMatch(/entityName|ownerName/);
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

describe("normalizeReadingResult", () => {
  const answer = (over: Record<string, unknown> = {}) => ({
    headline: "Nine marks across three classes, mostly registered.",
    observations: [
      { text: "Two brand families.", evidence: "SUPER FUELS in 035/043, SUPER 7 in 009." },
    ],
    gaps: ["No filings recorded after 2021."],
    limits: ["US registers only."],
    ...over,
  });

  it("keeps a well-formed reading intact", () => {
    const reading = normalizeReadingResult(answer());

    expect(reading?.headline).toMatch(/Nine marks/);
    expect(reading?.observations).toHaveLength(1);
    expect(reading?.gaps).toEqual(["No filings recorded after 2021."]);
  });

  /*
    AND IT NAMES NOTHING THAT WROTE IT. This type carried a label for whatever
    answered and the panel appended "Written by <it>" — § vendor anonymity, on
    a customer's screen. The absence of the field is what makes it unprintable;
    the same shape of leak sat on `ArticleSubject` at the same time.
  */
  it("names nothing that produced it", () => {
    expect(Object.keys(normalizeReadingResult(answer()) ?? {})).not.toContain("model");
  });

  it("DROPS an observation with no evidence, because that is a claim with no citation", () => {
    // The evidence is what makes the prose checkable. An observation without it
    // is exactly the thing this feature must not put on screen.
    const reading = normalizeReadingResult(
      answer({
        observations: [
          { text: "Two brand families.", evidence: "SUPER FUELS in 035/043." },
          { text: "Feels like a strong portfolio.", evidence: "" },
          { text: "", evidence: "9 trademarks." },
        ],
      }),
    );

    expect(reading?.observations).toHaveLength(1);
    expect(reading?.observations[0]?.text).toBe("Two brand families.");
  });

  it("REFUSES a headline with nothing behind it", () => {
    /*
     * A sentence with no observations under it is the shape this replaced — an
     * assertion with no evidence. Better to show nothing than to show that.
     */
    expect(normalizeReadingResult(answer({ observations: [] }))).toBeUndefined();
    expect(
      normalizeReadingResult(answer({ observations: [{ text: "Strong.", evidence: "" }] })),
    ).toBeUndefined();
  });

  it("refuses an answer with no headline", () => {
    expect(normalizeReadingResult(answer({ headline: "   " }))).toBeUndefined();
    expect(normalizeReadingResult(null)).toBeUndefined();
    expect(normalizeReadingResult("a reading")).toBeUndefined();
  });

  it("NEVER returns an empty limits list", () => {
    /*
     * The caveat is the part that keeps this honest. A missing one presents a
     * partial-coverage reading as a complete one.
     */
    expect(normalizeReadingResult(answer({ limits: [] }))?.limits).toEqual([FALLBACK_LIMIT]);
    expect(normalizeReadingResult(answer({ limits: undefined }))?.limits).toEqual([FALLBACK_LIMIT]);
  });

  it("allows gaps to be empty, because a portfolio may have none worth naming", () => {
    // Unlike limits: "nothing missing" is a real answer, "no caveats" is not.
    expect(normalizeReadingResult(answer({ gaps: [] }))?.gaps).toEqual([]);
  });
});

describe("what the prompt forbids", () => {
  it("rules out valuation, legal risk and registrability", () => {
    expect(READING_PROMPT).toMatch(/do NOT estimate monetary value/i);
    expect(READING_PROMPT).toMatch(/registrable, enforceable, infringing/i);
  });

  it("rules out recommending what to file", () => {
    // A gap is an observation about the records. "You should file in 042" is
    // advice on evidence prop does not hold.
    expect(READING_PROMPT).toMatch(/do NOT recommend what to file or protect/i);
    expect(READING_PROMPT).toMatch(/never as advice/i);
  });

  it("forbids the model naming or guessing the company", () => {
    expect(READING_PROMPT).toMatch(/not given the company's name/i);
    expect(READING_PROMPT).toMatch(/do NOT name or speculate about the company/i);
  });

  it("requires every observation to quote the data", () => {
    expect(READING_PROMPT).toMatch(/must quote figures from the data/i);
    expect(READING_SCHEMA.properties.observations.items.required).toContain("evidence");
  });

  it("requires limits on every answer", () => {
    expect(READING_SCHEMA.required).toContain("limits");
    expect(READING_PROMPT).toMatch(/"limits" must always list/i);
  });
});

describe("the disclaimer shown under every reading", () => {
  it("says it is not a valuation and not an opinion on registrability", () => {
    expect(READING_DISCLAIMER).toMatch(/not a valuation/i);
    expect(READING_DISCLAIMER).toMatch(/registrable or enforceable/i);
  });

  it("says the model never sees the company name", () => {
    expect(READING_DISCLAIMER).toMatch(/never the company's name/i);
  });

  it("tells the reader to check it against the records", () => {
    // The whole difference between this and a score: it can be checked.
    expect(READING_DISCLAIMER).toMatch(/check each observation against the records/i);
  });
});
