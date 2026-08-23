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
import { buildLandscape, describeLandscape, matchTerm } from "./mark-landscape";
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
    expect(landscape.excludedSample).toContain("PIRATE ISLAND COFFEE");
    expect(landscape.excludedSample).toContain("WORLDPAD");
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
    expect(landscape.excludedSample.some((t) => t.includes("PIRATE"))).toBe(true);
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
