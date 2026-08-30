/**
 * The mark landscape, and the filter that makes its sentence true.
 *
 * The rows below are the REAL first three pages Markbase returns for "pixate",
 * captured off the live index. They are the argument for this module: four
 * genuine hits, then PIRATE, PILATES and PIATEK, then page after page of
 * pirate-themed snack brands — all of which prop used to caption "appears on US
 * register records matching Pixate".
 */
import { describe, expect, it } from "vitest";
import type { IpAsset, StatusBucket } from "@/domain/types";
import {
  EU_REGISTER,
  NEAR_MISS_LIMIT,
  US_REGISTER,
  buildLandscape,
  describeLandscape,
  matchTerm,
  narrowToExact,
  termMatchRank,
  verdictLines,
} from "./mark-landscape";
import { canonicalize } from "./canonicalize";
import { toTrademarkRecords } from "./live/markbase";
import type { MarkbaseRecord } from "./live/markbase";
import fixture from "./live/__fixtures__/markbase-search-pixate.json";

let n = 0;
const mark = (
  title: string,
  over: {
    status?: StatusBucket;
    owner?: string;
    classes?: string[];
    year?: number;
  } = {},
): IpAsset =>
  ({
    id: `a${String(++n)}`,
    entityId: "e",
    type: "trademark",
    title,
    status: "registered",
    statusBucket: over.status ?? "active",
    nativeStatuses: [{ register: "uspto-tm", value: "Registered" }],
    jurisdiction: "US",
    recordedOwnerId: over.owner,
    assertedOwnerIds: [],
    originalOwnerId: undefined,
    authoritativeIdentifier: `id${String(n)}`,
    applicationNumber: `9000000${String(n)}`,
    niceClasses: over.classes ?? [],
    filingYear: over.year,
    relatedAssetIds: [],
    confidence: "medium",
    lastVerifiedAt: "2026-08-23",
    sourceRecordIds: [],
    assignmentIds: [],
    statusEvents: [],
    discrepancyIds: [],
    hasOwnershipConflict: false,
    isDemo: false,
  }) as unknown as IpAsset;

describe("matchTerm", () => {
  it("calls the term standing alone exact", () => {
    expect(matchTerm("PIXATE", "Pixate")).toBe("exact");
    // Punctuation and case are noise; the register is inconsistent about both.
    expect(matchTerm("pixate.", "PIXATE")).toBe("exact");
  });

  it("calls the term as one word of several contains", () => {
    expect(matchTerm("PIXATE FREESTYLE", "Pixate")).toBe("contains");
  });

  it("calls a word growing out of the term prefix", () => {
    // PIXATEL and PIXATELL are exactly the marks somebody weighing "Pixate"
    // needs to see, and prop can define why they are here.
    expect(matchTerm("PIXATEL", "Pixate")).toBe("prefix");
    expect(matchTerm("PIXATELL", "Pixate")).toBe("prefix");
  });

  it("REFUSES the fuzzy neighbours the index also returns", () => {
    /*
     * THE ASSERTION THIS MODULE EXISTS FOR. Every one of these came back from
     * `/search?q=pixate` on the live index, and prop counted them as matches.
     * Whether PIRATE is confusable with PIXATE is a legal judgement on evidence
     * prop does not hold — folding them into a count publishes that judgement
     * as a number.
     */
    for (const text of ["PIRATE MIKE'S", "PILATEA", "PIATEK", "PIRATE'S BOOTY", "PIRATE BRANDS"]) {
      expect(matchTerm(text, "Pixate"), text).toBeUndefined();
    }
  });

  it("does not match on a fragment too short to mean anything", () => {
    // Without a floor, a two-letter term prefixes half the register.
    expect(matchTerm("PIXATE", "pi")).toBeUndefined();
    expect(matchTerm("", "Pixate")).toBeUndefined();
    expect(matchTerm("PIXATE", "")).toBeUndefined();
  });

  it("allows the term's LAST word to be cut short, and only the last", () => {
    // PIXA is PIXATE truncated; the register really does hold spellings like it.
    expect(matchTerm("PIXA", "Pixate")).toBe("prefix");
    expect(matchTerm("MEDIA TEMPL", "Media Temple")).toBe("prefix");
    // MEDIA alone is not MEDIA TEMPLE — it drops a whole word of the phrase.
    expect(matchTerm("MEDIA", "Media Temple")).toBeUndefined();
    expect(matchTerm("PIX", "Pixate")).toBe("prefix");
    expect(matchTerm("PI", "Pixate")).toBeUndefined();
  });
});

/*
 * A MULTI-WORD TERM IS A PHRASE, AND THE OLD RULE READ IT WORD BY WORD.
 *
 * "the term begins with one of the mark's words" was the truncation allowance,
 * and correct while a term was one word. For "Hey you never know" it made `hey`
 * a prefix of the term, so every mark containing HEY counted — the screen read
 * "120 US marks read this name. 57 are live."
 *
 * Every string below is a `word_mark` from the live index for that query, in
 * the order Markbase returned it. The two that count were at the top of page
 * one the whole time.
 */
describe("matchTerm on a multi-word term", () => {
  const TERM = "Hey you never know";

  it("counts the marks that actually read the phrase", () => {
    // Both are NEW YORK STATE LOTTERY marks, and both were being buried.
    expect(matchTerm("HEY, YOU NEVER KNOW", TERM)).toBe("exact");
    expect(matchTerm("HEY YOU NEVER KNOW", TERM)).toBe("exact");
    expect(matchTerm("HEY, YOU NEVER KNOW!", TERM)).toBe("exact");
    // Inside a longer mark, and growing past the end of the phrase.
    expect(matchTerm("HEY YOU NEVER KNOW ABOUT LOVE", TERM)).toBe("contains");
    expect(matchTerm("HEY YOU NEVER KNOWING", TERM)).toBe("prefix");
  });

  it("REFUSES a mark that merely shares the opening word", () => {
    for (const text of [
      "HEY CAVIAR",
      "HEY SNAXY",
      "HEY BUDDY",
      "HEY CHAMP",
      "HEY HEY ELOTE",
      "HEY! YOU LIKE BARBECUE SAUCE?",
      "HEY",
      "HEY ALL YOU COOL CATS AND KITTENS",
      "HEY GIRL YOU CAN",
      "HEY DOC YOU ROCK!",
      "HEY BABY YOU'RE HOT",
    ]) {
      expect(matchTerm(text, TERM), text).toBeUndefined();
    }
  });

  it("REFUSES a mark that shares more than one opening word but not the phrase", () => {
    /*
      The line the `MIN`-on-the-last-word bound draws. HEY YOU is a real mark
      and a real near-miss, but it is not HEY YOU NEVER KNOW — counting it
      would make the allowance mean "shares an opening" rather than "the final
      word is cut short".
    */
    for (const text of [
      "HEY YOU",
      "HEY YOU!",
      "HEY YOU DOWNER",
      "HEY YOU, LOVE",
      "HEY YOU GIFT BOX",
      "HEY YOU, YOU'VE GOT IT ALL",
      "HEY YOU IT'S ME",
      "OH HEY YOU",
    ]) {
      expect(matchTerm(text, TERM), text).toBeUndefined();
    }
  });

  it("ignores the register's punctuation and spacing, not its words", () => {
    // A domain cannot hold an apostrophe, so `buc-ees.com` derives "buc ees"
    // and the register writes BUC-EE'S. They spell the same thing.
    expect(matchTerm("BUC-EE'S", "buc ees")).toBe("exact");
    expect(matchTerm("BUC-EE'S TRAVEL CENTER", "buc ees")).toBe("contains");
    // Not a substring search: word boundaries still decide where a run starts.
    expect(matchTerm("MEDIA TEMPLATE", "Media Temple")).toBeUndefined();
    expect(matchTerm("SHEY YOU NEVER KNOW", TERM)).toBeUndefined();
  });
});

describe("buildLandscape", () => {
  /** The live page-one result set, verbatim. */
  const pageOne = [
    mark("PIXATE", { owner: "GOOGLE LLC", status: "inactive", classes: ["009"], year: 2014 }),
    mark("PIXATE FREESTYLE", {
      owner: "GOOGLE LLC",
      status: "inactive",
      classes: ["009"],
      year: 2014,
    }),
    mark("PIXATEL", {
      owner: "Pixatel Systems Inc",
      status: "inactive",
      classes: ["009", "041", "042"],
      year: 2011,
    }),
    mark("PIXATELL", { owner: "Jeff Lukasavich", status: "pending", classes: ["009"], year: 2023 }),
    mark("REIMAGINE EDUCATION", { owner: "Pixatel Systems Inc" }),
    mark("IMAGINE MATH", { owner: "Pixatel Systems Inc" }),
    mark("WORLDPAD", { owner: "Pixatel Systems Inc." }),
    mark("MBAZAAR", { owner: "PIXATEL SYSTEMS INC." }),
    mark("PIRATE ISLAND COFFEE", { owner: "Pirate Island Coffee LLC" }),
    mark("PILATEAS!", { owner: "Happel, Heather" }),
  ];

  const landscape = buildLandscape("Pixate", pageOne, (a) => a.recordedOwnerId);

  it("counts only the marks whose text answers to the term", () => {
    expect(landscape.marks.map((m) => m.text)).toEqual([
      "PIXATE",
      "PIXATE FREESTYLE",
      "PIXATELL",
      "PIXATEL",
    ]);
  });

  it("EXCLUDES the rest and says how many, rather than dropping them silently", () => {
    /*
     * An unexplained gap between "the index returned ten" and "prop counted
     * four" is exactly the silence this codebase keeps having to fix. The
     * marks a Pixatel-owned WORLDPAD contributes are not marks reading Pixate.
     */
    expect(landscape.excluded).toBe(6);
    expect(landscape.nearMisses.map((m) => m.text)).toContain("PIRATE ISLAND COFFEE");
    expect(landscape.nearMisses.map((m) => m.text)).toContain("WORLDPAD");
  });

  it("splits status back to the mark count exactly", () => {
    // The reconciliation rule every headline number in prop obeys.
    const { active, pending, inactive, undetermined } = landscape.status;
    expect(active + pending + inactive + undetermined).toBe(landscape.marks.length);
    expect(landscape.live).toBe(landscape.status.active + landscape.status.pending);
  });

  it("reports the live count a reader actually weighs", () => {
    // Three of the four are dead; only PIXATELL is still in prosecution. That
    // single figure is the whole reason somebody types a name into prop.
    expect(landscape.live).toBe(1);
    expect(landscape.status.inactive).toBe(3);
  });

  it("puts the strongest match first and the live mark above the dead ones", () => {
    expect(landscape.marks[0]?.text).toBe("PIXATE");
    // Among the two prefix matches, the pending one leads.
    expect(landscape.marks[2]?.status).toBe("pending");
  });

  it("counts a mark once per class it was filed in, not once overall", () => {
    // PIXATEL is in 009, 041 and 042. Classes are a different denominator from
    // marks and the screen has to say so.
    const total = landscape.classes.reduce((sum, c) => sum + c.marks, 0);
    expect(total).toBeGreaterThan(landscape.marks.length);
    expect(landscape.classes[0]).toEqual({ code: "009", marks: 4 });
  });

  it("groups owners by the name the register writes", () => {
    expect(landscape.owners[0]).toEqual({ name: "GOOGLE LLC", marks: 2 });
  });

  /*
   * ONE COMPANY IS ONE OWNER, HOWEVER THE REGISTER SPELLS IT. Keyed on the raw
   * string this listed a company twice and halved its count — measured on IPOD,
   * where "APPLE INC." carries 16 marks and "Apple Inc." another 8, so the
   * largest holder of the word appeared as two mid-sized ones. That is
   * invariant 5, and the reason `normalizeOwnerName` exists at all. The
   * first-recorded spelling survives, per invariant 6.
   */
  it("collapses one company recorded under several spellings", () => {
    const collapsed = buildLandscape(
      "iPod",
      [
        mark("IPOD", { owner: "APPLE INC." }),
        mark("IPOD TOUCH", { owner: "Apple Inc." }),
        mark("IPOD NANO", { owner: "apple inc" }),
        mark("IPODZ", { owner: "Ipodz Worldwide Entertainment Inc." }),
      ],
      (a) => a.recordedOwnerId,
    );

    expect(collapsed.owners[0]).toEqual({ name: "APPLE INC.", marks: 3 });
    expect(collapsed.owners).toHaveLength(2);
  });

  it("orders filing years oldest first and omits marks with no filing date", () => {
    expect(landscape.years).toEqual([
      { year: 2011, marks: 1 },
      { year: 2014, marks: 2 },
      { year: 2023, marks: 1 },
    ]);
  });

  it("survives a term nothing answers to", () => {
    const empty = buildLandscape("Zzyzx", pageOne);
    expect(empty.marks).toEqual([]);
    expect(empty.excluded).toBe(pageOne.length);
    expect(empty.live).toBe(0);
  });
});

describe("describeLandscape", () => {
  it("states the count, the live count and what was not counted", () => {
    const text = describeLandscape(
      buildLandscape("Pixate", [
        mark("PIXATE", { status: "inactive" }),
        mark("PIXATELL", { status: "pending" }),
        mark("PIRATE MIKE'S"),
      ]),
    );

    expect(text).toMatch(/2 US marks reading “Pixate”/);
    expect(text).toMatch(/1 of them live/);
    expect(text).toMatch(/its search is fuzzy/);
  });

  it("never turns an empty result into a claim that the name is free", () => {
    /*
     * The line this must not cross, and the one a reader most wants crossed.
     * The index holds US registrations; unregistered and common-law rights are
     * invisible to it, and "nothing found" is a search result.
     */
    const text = describeLandscape(buildLandscape("Zzyzx", []));
    expect(text).toMatch(/not a finding that the name is free/);
    expect(text).not.toMatch(/available|free to use|safe/i);
  });
});

/**
 * The whole chain, on the index's REAL answer.
 *
 * Three live pages of `/search?q=pixate`, captured verbatim, run through the
 * same mapper and canonicalizer the server uses. This is the test that would
 * have caught the original defect: thirty rows come back, four of them are
 * marks reading Pixate, and prop used to present the owners of the other
 * twenty-six as matches.
 */
describe("the live index answer for “pixate”", () => {
  const landscape = buildLandscape(
    "Pixate",
    canonicalize({
      sourceRecords: toTrademarkRecords(fixture as { hits: MarkbaseRecord[] }, {
        entityId: "tm-landscape",
        retrievedAt: "2026-08-23T00:00:00.000Z",
      }).records,
      owners: [],
      assignments: [],
    }).assets,
  );

  it("counts the four marks that read the term, out of thirty rows", () => {
    expect(fixture.hits.length).toBe(30);
    expect(landscape.marks.map((m) => m.text)).toEqual([
      "PIXATE",
      "PIXATE FREESTYLE",
      "PIXATEL",
      "PIXATELL",
    ]);
  });

  it("excludes the fuzzy tail and can name what it dropped", () => {
    expect(landscape.excluded).toBe(26);
    // The rows that produced "Captain Sundae appears on records matching Pixate".
    expect(landscape.nearMisses.some((m) => m.text.includes("PIRATE"))).toBe(true);
  });

  it("reconciles: the status buckets sum to the marks shown", () => {
    const { active, pending, inactive, undetermined } = landscape.status;
    expect(active + pending + inactive + undetermined).toBe(landscape.marks.length);
  });

  it("resolves status from the register's CODE, not its wording", () => {
    /*
     * The row carries `status_code: 710` and no words at all; the register's
     * own wording, "Cancelled — Section 8", arrives from `tm-status-codes.ts`.
     * Both are shown, because the bucket is what counts and the wording is what
     * a reader recognises.
     */
    const pixate = landscape.marks.find((m) => m.text === "PIXATE");
    expect(pixate?.status).toBe("inactive");
    expect(pixate?.nativeStatus).toMatch(/Cancelled/);
  });

  it("finds every mark reading “Pixate” to be DEAD, which is the real answer", () => {
    /*
     * The figure somebody weighing this name actually wants, and the reason the
     * old screen was useless: four marks read Pixate, Google let two lapse,
     * Pixatel's was cancelled and PIXATELL was abandoned for want of a
     * statement of use. Not one is live.
     *
     * prop says exactly that and stops. It does not say the name is free —
     * unregistered and common-law rights never appear in this index, and the
     * sentence is asserted in `describeLandscape` and pinned below.
     */
    expect(landscape.live).toBe(0);
    expect(landscape.status.inactive).toBe(4);
    expect(describeLandscape(landscape)).toMatch(/none of them live/);
  });
});

describe("near misses", () => {
  it("keeps the excluded marks as RECORDS, with their status", () => {
    /*
     * They were a list of bare strings in a grey footnote, and that hid the
     * one thing a reader weighing a name most needs: for "Pixate" the index
     * also returns PIRATE MIKE'S, which is registered and live. prop still
     * refuses to judge whether it is close enough to matter — it shows it.
     */
    const landscape = buildLandscape("Pixate", [
      mark("PIXATE", { status: "inactive" }),
      mark("PIRATE MIKE'S", { status: "active", owner: "Pirate Mike's, Inc." }),
    ]);

    expect(landscape.nearMisses).toHaveLength(1);
    expect(landscape.nearMisses[0]?.text).toBe("PIRATE MIKE'S");
    expect(landscape.nearMisses[0]?.status).toBe("active");
  });

  it("puts the LIVE near-misses first", () => {
    // A registered near-miss is the one that matters; the index returns them
    // in its own fuzzy order, which is not that.
    const landscape = buildLandscape("Pixate", [
      mark("PIXATE", { status: "inactive" }),
      mark("PIATEK", { status: "inactive" }),
      mark("PILATEA", { status: "active" }),
      mark("PIRATE PICKLES", { status: "pending" }),
    ]);

    expect(landscape.nearMisses.map((m) => m.status)).toEqual(["active", "pending", "inactive"]);
  });

  it("caps the list while still reporting the full excluded count", () => {
    const many = Array.from({ length: 30 }, (_, i) => mark(`PIRATE ${String(i)}`));
    const landscape = buildLandscape("Pixate", [mark("PIXATE"), ...many]);

    expect(landscape.excluded).toBe(30);
    expect(landscape.nearMisses).toHaveLength(NEAR_MISS_LIMIT);
  });
});

describe("termMatchRank", () => {
  it("puts a mark that IS the term above one that merely contains it", () => {
    expect(termMatchRank("INSTAGRAM", "Instagram")).toBe(0);
    expect(termMatchRank("INSTAGRAM DIRECT", "Instagram")).toBe(1);
    expect(termMatchRank("INSTAGRAMS", "Instagram")).toBe(2);
  });

  it("ignores the register's punctuation, exactly as matchTerm does", () => {
    /*
     * BUC-EE'S and `buc-ees.com` both fold to `bucees`, so the apostrophe and
     * the hyphen cannot decide whether a mark is an exact answer. This is the
     * rule `matchTerm` already holds; a second opinion about it here is the
     * defect invariant 5 forbids.
     */
    expect(termMatchRank("BUC-EE'S", "buc ees")).toBe(0);
    expect(termMatchRank("BUC-EE'S TRAVEL CENTER", "buc ees")).toBe(1);
  });

  it("sorts a non-match LAST rather than dropping it", () => {
    // An ordering that removes rows is a filter wearing the wrong name.
    expect(termMatchRank("PIRATE", "Pixate")).toBe(3);
    expect(termMatchRank("PIRATE", "Pixate")).toBeGreaterThan(termMatchRank("PIXATEL", "Pixate"));
  });

  it("never disagrees with matchTerm about what an exact match is", () => {
    for (const [text, term] of [
      ["INSTAGRAM", "Instagram"],
      ["INSTAGRAM DIRECT", "Instagram"],
      ["HEY, YOU NEVER KNOW", "Hey you never know"],
      ["HEY YOU", "Hey you never know"],
      ["PIRATE", "Pixate"],
    ] as const) {
      const rank = termMatchRank(text, term);
      const match = matchTerm(text, term);
      expect(rank === 0).toBe(match === "exact");
      expect(rank === 3).toBe(match === undefined);
    }
  });

  it("is a stable ordering: equal grades keep the order they arrived in", () => {
    const rows = ["INSTAGRAM DIRECT", "INSTAGRAM SHOP", "INSTAGRAM"];
    const ordered = rows
      .map((text, i) => ({ text, i, rank: termMatchRank(text, "Instagram") }))
      .sort((a, b) => a.rank - b.rank || a.i - b.i)
      .map((r) => r.text);
    // The exact one leads; the two `contains` keep the index's own order.
    expect(ordered).toEqual(["INSTAGRAM", "INSTAGRAM DIRECT", "INSTAGRAM SHOP"]);
  });
});

describe("verdictLines", () => {
  const of = (marks: IpAsset[]) => verdictLines(buildLandscape("Pixate", marks));

  it("leads with the count and the live figure", () => {
    expect(
      of([mark("PIXATE", { status: "inactive" }), mark("PIXATEL", { status: "active" })]),
    ).toEqual({ count: "2 US marks have this name.", live: "1 is live." });
  });

  it("says none are live when none are", () => {
    // The measured answer for "Pixate", and the sentence a reader acts on.
    expect(of([mark("PIXATE", { status: "inactive" })]).live).toBe("None of them are live.");
  });

  it("NEVER says the name is available", () => {
    /*
     * The line this must not cross. "No live mark" and "free to use" are
     * different claims and only the first is one prop can make — unregistered
     * and common-law rights never appear in this index.
     */
    for (const marks of [
      [] as IpAsset[],
      [mark("PIXATE", { status: "inactive" })],
      [mark("PIXATE", { status: "active" })],
    ]) {
      const lines = of(marks);
      expect(`${lines.count} ${lines.live}`).not.toMatch(/available|free|safe|clear|taken/i);
    }
  });

  it("handles the singular and the all-live case without reading oddly", () => {
    expect(of([mark("PIXATE", { status: "active" })])).toEqual({
      count: "1 US mark has this name.",
      live: "It is live.",
    });
    expect(
      of([mark("PIXATE", { status: "active" }), mark("PIXATEL", { status: "pending" })]).live,
    ).toBe("All of them are live.");
  });
});

/*
  ONE ARITHMETIC, TWO REGISTERS — AND THE WORDS THAT MUST NOT BE COPIED.

  `matchTerm` decides what "reads this name" means for every jurisdiction, so
  the counts and the buckets are shared. Three sentences would be FALSE if the
  US wording were reused for the EU, and each is a claim a reader could act on:
  the adjective (a US mark and an EU mark are two different rights), what
  answered (a third-party index whose search is fuzzy, versus the register
  itself), and what a zero does not mean.
*/
describe("the register voice", () => {
  const withMarks = (count: number, live: number) =>
    buildLandscape(
      "Spots",
      Array.from({ length: count }, (_, i) =>
        mark("SPOTS", { status: i < live ? "active" : "inactive" }),
      ),
    );

  it("names the register in the verdict", () => {
    expect(verdictLines(withMarks(3, 1), US_REGISTER).count).toBe("3 US marks have this name.");
    expect(verdictLines(withMarks(3, 1), EU_REGISTER).count).toBe("3 EU marks have this name.");
  });

  it("defaults to the US voice, so every existing caller is unchanged", () => {
    expect(verdictLines(withMarks(3, 1)).count).toBe("3 US marks have this name.");
  });

  it("names the register when nothing was found", () => {
    expect(verdictLines(buildLandscape("Spots", []), EU_REGISTER).count).toBe(
      "No EU mark has this name.",
    );
  });

  /*
    THE EU CAVEAT IS A DIFFERENT FACT, NOT A REWORDING. In the US what a zero
    misses is unregistered and common-law rights. In the EU it is the national
    registers: an EU mark is ONE right covering 27 member states, so a mark
    registered in France alone sits at INPI and never appears here.
  */
  it("says what a zero does not mean, per register", () => {
    const empty = buildLandscape("Spots", []);
    expect(describeLandscape(empty, US_REGISTER)).toContain("common-law rights");
    expect(describeLandscape(empty, EU_REGISTER)).toContain("27 member states");
    expect(describeLandscape(empty, EU_REGISTER)).not.toContain("common-law");
  });

  /*
    AND THE EU SIDE MUST NOT CALL EUIPO "THE INDEX" OR ITS SEARCH "FUZZY".
    Markbase is a third-party index ranked by closeness; EUIPO is the register
    answering a substring query. Saying the register's search is fuzzy would be
    a claim about somebody else's system that happens to be untrue.
  */
  it("does not describe the EU register as a fuzzy third-party index", () => {
    const empty = buildLandscape("Spots", []);
    expect(describeLandscape(empty, US_REGISTER)).toContain("the index");
    expect(describeLandscape(empty, EU_REGISTER)).not.toContain("index");
    expect(describeLandscape(empty, EU_REGISTER)).not.toContain("fuzzy");
    expect(describeLandscape(empty, EU_REGISTER)).toContain("the register");
  });

  it("keeps the arithmetic identical across voices", () => {
    const landscape = withMarks(5, 2);
    for (const voice of [US_REGISTER, EU_REGISTER]) {
      expect(verdictLines(landscape, voice).live).toBe("2 are live.");
    }
    expect(landscape.status.active + landscape.status.inactive).toBe(landscape.marks.length);
  });
});

describe("a class count is the count its own filter returns", () => {
  /*
   * A chip reading 25 above a list of 18 is two numbers for one filter, and
   * § Quantification requires every headline number to equal what the
   * corresponding filter returns. `classes` counts a mark once per class it is
   * filed in — the right denominator for "how crowded is this class" and the
   * wrong one for a chip that narrows a list.
   */
  it("counts each class over the marks the filter would keep", () => {
    const landscape = buildLandscape("alpha", [
      mark("ALPHA", { classes: ["009"] }),
      mark("ALPHA BETA", { classes: ["009", "025"] }),
      mark("ALPHA GAMMA", { classes: ["025"] }),
    ]);

    for (const entry of landscape.classes) {
      const filtered = landscape.marks.filter((m) => m.niceClasses.includes(entry.code));
      expect(filtered.length, `class ${entry.code}`).toBe(entry.marks);
    }
  });
});

describe("narrowing a landscape to exact matches", () => {
  /*
   * WHAT A BULK CHECK ASKS. Someone pasting seventeen brand names is asking
   * "is this one taken" once per line, and the wide count answers a different
   * question — measured on a real list, "Fark" returns sixty US marks reading
   * the word, of which one is the name.
   */
  const wide = () =>
    buildLandscape(
      "Fark",
      [
        mark("FARK", { owner: "Fark Inc.", classes: ["042"], year: 2003 }),
        mark("FARKLE", { owner: "Other LLC", status: "inactive", classes: ["041"], year: 2011 }),
        mark("FARK OFF", { owner: "Other LLC", status: "inactive", year: 2014 }),
        mark("FARKO", { owner: "Third Co", status: "pending", classes: ["009"] }),
        mark("PIRATE", { owner: "Nobody" }),
      ],
      (a) => a.recordedOwnerId,
    );

  it("keeps only the marks that ARE the term", () => {
    const landscape = narrowToExact(wide());
    expect(landscape.marks.map((m) => m.text)).toEqual(["FARK"]);
    expect(landscape.wider).toBe(3);
  });

  it("uses matchTerm's own grading, never a second opinion", () => {
    // Invariant 5 at a filter: whatever `matchTerm` calls exact is what
    // survives, so INSTAGRAM DIRECT falls out of "Instagram" here for exactly
    // the reason it sorts second in `termMatchRank`.
    const landscape = narrowToExact(
      buildLandscape("Instagram", [mark("INSTAGRAM"), mark("INSTAGRAM DIRECT")]),
    );
    expect(landscape.marks.map((m) => m.text)).toEqual(["INSTAGRAM"]);
    expect(matchTerm("INSTAGRAM DIRECT", "Instagram")).not.toBe("exact");
  });

  it("RECONCILES: the buckets still sum to the marks it kept", () => {
    // § Quantification, and the whole reason the narrowing is not done on the
    // screen: a filtered list beside unfiltered totals is two answers.
    const landscape = narrowToExact(wide());
    const { active, pending, inactive, undetermined } = landscape.status;
    expect(active + pending + inactive + undetermined).toBe(landscape.marks.length);
    expect(landscape.live).toBe(landscape.status.active + landscape.status.pending);
  });

  it("recomputes the classes, owners and years rather than carrying them over", () => {
    const landscape = narrowToExact(wide());
    expect(landscape.classes).toEqual([{ code: "042", marks: 1 }]);
    expect(landscape.owners).toEqual([{ name: "Fark Inc.", marks: 1 }]);
    expect(landscape.years).toEqual([{ year: 2003, marks: 1 }]);
  });

  it("carries the index's own fuzzy tail through untouched", () => {
    // `excluded` and the narrowing are different facts: an excluded row does
    // not read the term at all, and one dropped here does.
    const before = wide();
    const after = narrowToExact(before);
    expect(after.excluded).toBe(before.excluded);
    expect(after.excluded).toBe(1);
    expect(after.nearMisses).toEqual(before.nearMisses);
  });

  it("is a no-op, and sets no `wider`, when every match was already exact", () => {
    const landscape = narrowToExact(buildLandscape("Fark", [mark("FARK"), mark("fark")]));
    expect(landscape.marks).toHaveLength(2);
    expect(landscape.wider).toBeUndefined();
  });

  it("SAYS “exactly”, because it is a narrower claim than the wide count", () => {
    const verdict = verdictLines(narrowToExact(wide()));
    expect(verdict.count).toBe("1 US mark is exactly this name.");
    expect(verdict.live).toBe("It is live.");
  });

  it("names what the narrowing dropped, so the panel and the link agree", () => {
    /*
     * "1 US mark is exactly this name" above a link offering to see all 4 is a
     * contradiction on one screen unless the gap is explained. It is.
     */
    const line = describeLandscape(narrowToExact(wide()));
    expect(line).toContain("exactly “Fark”");
    expect(line).toContain("3 more read");
  });

  it("does not report an empty narrowing as an empty register", () => {
    /*
     * § Live sources rule 6 in a sentence. Every mark reads the name and none
     * IS it — saying "no US mark has this name" would be a wider claim than
     * the register supports, with the wider matches one tap below.
     */
    const landscape = narrowToExact(buildLandscape("Fark", [mark("FARKLE"), mark("FARKO")]));
    expect(landscape.marks).toHaveLength(0);
    expect(landscape.wider).toBe(2);

    const verdict = verdictLines(landscape);
    expect(verdict.count).toBe("No US mark is exactly this name.");
    expect(verdict.live).toBe("2 read it inside a longer mark.");
    expect(describeLandscape(landscape)).toContain("2 more read");
  });
});
