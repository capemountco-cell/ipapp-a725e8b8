/**
 * The Markbase mappers, against responses captured off the live index.
 *
 * The load-bearing test here is the saturating total. Both `/search` and
 * `/owner` report exactly 1000 for any result set at least that large, and read
 * as a total it understates a large portfolio without any sign that it did.
 * Everything else in this file is the usual adapter discipline: nothing
 * invented, owners filtered, rows dropped rather than guessed at, and the drops
 * counted.
 */
import { describe, expect, it } from "vitest";
import { bucketForStatus, normalizeOwnerName } from "../normalize";
import ownerFixture from "./__fixtures__/markbase-owner.json";
import mixedFixture from "./__fixtures__/markbase-owner-mixed.json";
import searchFixture from "./__fixtures__/markbase-search.json";
import suggestFixture from "./__fixtures__/markbase-suggest.json";
import clearanceFixture from "./__fixtures__/markbase-clearance.json";
import type {
  MarkbaseClearanceResponse,
  MarkbaseOwnerResponse,
  MarkbaseSearchResponse,
  MarkbaseSuggestResponse,
} from "./markbase";
import {
  HIT_TOTAL_CEILING,
  MAX_MARKS_PER_SEARCH,
  groupTrademarkOwners,
  isSaturated,
  ownerRecordTotal,
  parseMarkList,
  parseSerialList,
  toIsoDate,
  toSimilarMarks,
  toSuggestions,
  toTrademarkRecords,
} from "./markbase";

const owner = ownerFixture as MarkbaseOwnerResponse;
const mixed = mixedFixture as MarkbaseOwnerResponse;
const search = searchFixture as MarkbaseSearchResponse;

const RETRIEVED = "2026-08-21T10:00:00.000Z";
const map = (response: { hits?: MarkbaseOwnerResponse["hits"] }, ownerKey?: string) =>
  toTrademarkRecords(response, { entityId: "usp:test", ownerKey, retrievedAt: RETRIEVED });

describe("the saturating total", () => {
  it("recognises the ceiling as a floor, not a count", () => {
    // Verified live: "Nike, Inc." reports 1000 while its own status facets sum
    // to 6122. A screen that prints 1000 as the portfolio size is wrong by
    // 5122 records and says nothing about it.
    expect(isSaturated(HIT_TOTAL_CEILING)).toBe(true);
    expect(isSaturated(HIT_TOTAL_CEILING + 1)).toBe(true);
    expect(isSaturated(999)).toBe(false);
    expect(isSaturated(0)).toBe(false);
    expect(isSaturated(undefined)).toBe(false);
  });

  it("recovers the real owner total from the status facets", () => {
    // `by_status` is computed over the whole matched set rather than the
    // returned page, so it survives the ceiling.
    const total = ownerRecordTotal(owner);
    const facetSum = Object.values(owner.by_status ?? {}).reduce((a, b) => a + b, 0);

    expect(total).toBe(facetSum);
    expect(total).toBeGreaterThan(owner.hits!.length);
  });

  it("never uses the class facets for a record count", () => {
    /*
     * A mark registered in three classes appears three times in `by_class`, so
     * summing it double-counts. Live, Nike's class facets sum to 7692 against
     * 6122 real records — using them would overstate a portfolio by a quarter.
     */
    const byClass = Object.values(mixed.by_class ?? {}).reduce((a, b) => a + b, 0);
    const byStatus = Object.values(mixed.by_status ?? {}).reduce((a, b) => a + b, 0);

    expect(ownerRecordTotal(mixed)).toBe(byStatus);
    expect(ownerRecordTotal(mixed)).not.toBe(byClass);
  });

  it("falls back to the reported total when no facets came back", () => {
    expect(ownerRecordTotal({ total_hits: 7, hits: [] })).toBe(7);
    expect(ownerRecordTotal({ hits: [{ serial_number: "1" }] })).toBe(1);
    expect(ownerRecordTotal({})).toBe(0);
  });
});

describe("owner filtering", () => {
  it("keeps only the researched entity and counts who else matched", () => {
    // The index matches owner names as substrings, so a search for "Halcyon"
    // returns seven unrelated companies. Merging them is exactly the entity
    // conflation the domain invariants forbid.
    const key = normalizeOwnerName("Halcyon Tech, Inc.");
    const result = map(mixed, key);

    expect(result.records.length).toBeGreaterThan(0);
    for (const record of result.records) {
      expect(normalizeOwnerName(record.nativeOwnerName)).toBe(key);
    }
    expect(result.otherOwners).toBeGreaterThan(0);
    expect(result.otherOwnerNames.length).toBe(result.otherOwners);
  });

  it("reports what it excluded rather than dropping it silently", () => {
    const result = map(mixed, normalizeOwnerName("Halcyon Tech, Inc."));
    const kept = result.records.length;

    expect(kept + result.otherOwners + result.skipped).toBeLessThanOrEqual(mixed.hits!.length);
    // Every excluded owner is nameable, so the coverage note can say who.
    expect(result.otherOwnerNames.every((n) => n.length > 0)).toBe(true);
  });

  it("keeps every owner when no key is given", () => {
    // The similar-marks look-up is the one case: a conflicting mark is
    // interesting precisely because someone else owns it.
    expect(map(mixed).otherOwners).toBe(0);
    expect(map(mixed).records.length).toBeGreaterThan(map(mixed, "halcyon tech").records.length);
  });
});

describe("record mapping", () => {
  const records = map(owner, normalizeOwnerName("Halcyon Tech, Inc.")).records;

  it("produces records at all from the captured response", () => {
    expect(records.length).toBeGreaterThan(0);
  });

  it("carries a filing date, which the previous index never published", () => {
    /*
     * The reason this index was adopted. Every mark used to land in
     * `undatedAssets`, which left the filing-activity chart flat at zero for
     * trademarks — on a chart titled "Filing activity", that reads as a company
     * that has never filed a mark.
     */
    expect(records.every((r) => r.filingDate !== undefined)).toBe(true);
    expect(records.every((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.filingDate!))).toBe(true);
  });

  it("resolves status from the numeric code and carries it on the record", () => {
    // Without `resolvedStatus`, canonicalization re-reads the label and USPTO's
    // wording defeats it — see tm-status-codes.test.ts.
    for (const record of records) {
      expect(record.resolvedStatus, record.nativeStatus).toBeDefined();
      expect(bucketForStatus(record.resolvedStatus!)).not.toBe(undefined);
    }
  });

  it("links every record back to TSDR by its serial number", () => {
    for (const record of records) {
      expect(record.url).toContain(record.applicationNumber!);
      expect(record.url).toContain("tsdr.uspto.gov");
    }
  });

  it("marks every record as a live retrieval, in the US register", () => {
    expect(records.every((r) => r.isDemo === false)).toBe(true);
    expect(records.every((r) => r.nativeJurisdiction === "US")).toBe(true);
    // Owner country is where the OWNER sits, which is a different question — a
    // Japanese company's US registration is still a US right.
    expect(records.every((r) => r.register === "uspto-tsdr")).toBe(true);
  });

  it("drops a row it cannot identify and counts it", () => {
    const result = map({
      hits: [
        { serial_number: "1", word_mark: "REAL", owner_name: "Co" },
        { word_mark: "NO SERIAL", owner_name: "Co" },
        { serial_number: "2", owner_name: "Co" },
        { serial_number: "3", word_mark: "NO OWNER" },
      ],
    });

    expect(result.records).toHaveLength(1);
    expect(result.skipped).toBe(3);
  });

  it("treats the all-zero registration number as absent, not as a number", () => {
    const result = map({
      hits: [
        { serial_number: "1", word_mark: "A", owner_name: "Co", registration_number: "0000000" },
        { serial_number: "2", word_mark: "B", owner_name: "Co", registration_number: "5551234" },
      ],
    });

    expect(result.records[0]!.registrationNumber).toBeUndefined();
    expect(result.records[1]!.registrationNumber).toBe("5551234");
  });
});

describe("toIsoDate", () => {
  it("converts the index's YYYYMMDD", () => {
    expect(toIsoDate("20210624")).toBe("2021-06-24");
  });

  it("refuses a partial date rather than inventing a day", () => {
    // USPTO records partial dates with zeroed components. Constructing a date
    // from one would place an event on a day nothing happened.
    expect(toIsoDate("20210000")).toBeUndefined();
    expect(toIsoDate("20210600")).toBeUndefined();
  });

  it("leaves anything malformed absent", () => {
    for (const value of ["", "2021", "not-a-date", null, undefined]) {
      expect(toIsoDate(value)).toBeUndefined();
    }
  });
});

describe("groupTrademarkOwners", () => {
  it("collapses spelling variants onto one owner and ranks by holdings", () => {
    const groups = groupTrademarkOwners(mixed);
    expect(groups.length).toBeGreaterThan(1);

    for (let i = 1; i < groups.length; i += 1) {
      expect(groups[i - 1]!.marks).toBeGreaterThanOrEqual(groups[i]!.marks);
    }
    expect(new Set(groups.map((g) => g.key)).size).toBe(groups.length);
  });

  it("finds a company through a mark it brands, not just its own name", () => {
    // How a search for a BRAND reaches the company behind it — a patent
    // applicant facet cannot make that leap.
    const groups = groupTrademarkOwners(search);
    expect(groups.length).toBeGreaterThan(0);
    expect(groups.every((g) => g.displayName.length > 0)).toBe(true);
  });
});

describe("toSuggestions", () => {
  const suggestions = toSuggestions(suggestFixture as MarkbaseSuggestResponse);

  it("carries the owner and status, not just the mark text", () => {
    // "NIKE" appears on hundreds of records held by unrelated people. A bare
    // list of mark texts is not a choice a researcher can make.
    expect(suggestions.length).toBeGreaterThan(0);
    for (const s of suggestions) {
      expect(s.mark.length).toBeGreaterThan(0);
      expect(s.owner.length).toBeGreaterThan(0);
      expect(s.status.length).toBeGreaterThan(0);
    }
  });

  it("never repeats a serial number", () => {
    const serials = suggestions.map((s) => s.serialNumber);
    expect(new Set(serials).size).toBe(serials.length);
  });
});

describe("toSimilarMarks", () => {
  const similar = toSimilarMarks(clearanceFixture as MarkbaseClearanceResponse);

  it("keeps the records and the similarity figure", () => {
    expect(similar.length).toBeGreaterThan(0);
    for (const m of similar) {
      expect(m.serialNumber.length).toBeGreaterThan(0);
      expect(m.similarity).toBeGreaterThan(0);
    }
  });

  it("drops the index's own risk verdict", () => {
    /*
     * The index returns `risk: "high" | "medium" | "low"` and a
     * `highest_risk` summary. CLAUDE.md § Out of scope forbids legal-risk
     * scores, and a vendor's three-bucket verdict on whether a mark is safe to
     * file is exactly that — not derived from anything the reader can inspect.
     * Repeating it would have prop assert a legal conclusion it has no basis
     * for.
     */
    for (const m of similar) {
      expect(Object.keys(m)).not.toContain("risk");
    }
    expect(JSON.stringify(similar)).not.toMatch(/"risk"/);
  });

  it("ranks by similarity, highest first", () => {
    for (let i = 1; i < similar.length; i += 1) {
      expect(similar[i - 1]!.similarity).toBeGreaterThanOrEqual(similar[i]!.similarity);
    }
  });
});

describe("parseMarkList", () => {
  it("splits on commas and trims", () => {
    expect(parseMarkList("nike, adidas ,puma").marks).toEqual(["nike", "adidas", "puma"]);
  });

  it("keeps the reader's own spelling", () => {
    // The query is echoed beside each result. Rewriting it makes the results
    // look like they answered a different question.
    expect(parseMarkList("NiKe").marks).toEqual(["NiKe"]);
  });

  it("collapses duplicates case-insensitively", () => {
    expect(parseMarkList("nike, NIKE, Nike").marks).toEqual(["nike"]);
  });

  it("ignores empty segments", () => {
    expect(parseMarkList(" , nike, ,, adidas ,").marks).toEqual(["nike", "adidas"]);
    expect(parseMarkList("").marks).toEqual([]);
    expect(parseMarkList("   ").marks).toEqual([]);
  });

  it("caps the list and counts what it dropped", () => {
    // Silently cutting the list would answer for 50 of 60 marks and present it
    // as the answer for all 60.
    const many = Array.from({ length: MAX_MARKS_PER_SEARCH + 7 }, (_, i) => `mark${i}`).join(",");
    const parsed = parseMarkList(many);

    expect(parsed.marks).toHaveLength(MAX_MARKS_PER_SEARCH);
    expect(parsed.dropped).toBe(7);
  });
});

describe("parseSerialList", () => {
  it("keeps only things shaped like a USPTO serial number", () => {
    const parsed = parseSerialList("90792662, 87512521, NIKE, 123");
    expect(parsed.marks).toEqual(["90792662", "87512521"]);
  });

  it("returns nothing when the list holds no serial at all", () => {
    expect(parseSerialList("nike, adidas").marks).toEqual([]);
  });
});
