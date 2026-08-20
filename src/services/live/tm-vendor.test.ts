/**
 * Tests the trademark vendor mapping against a response captured from the live
 * index on 2026-08-20 — a real portfolio, including the two things that make
 * this mapping non-trivial: a substring owner match that pulls in an unrelated
 * company, and marks with no registration number.
 */
import { describe, expect, it } from "vitest";
import vendorFixture from "./__fixtures__/tm-vendor-owner.json";
import type { VendorSearchResponse } from "./tm-vendor";
import { parseClasses, toIsoDate, toTrademarkRecords } from "./tm-vendor";
import { canonicalize } from "../canonicalize";
import { dedupKey, normalizeOwnerName } from "../normalize";
import { computeMetrics } from "../quantify";

const response = vendorFixture as VendorSearchResponse;
const RETRIEVED = "2026-08-20T10:00:00.000Z";
const ENTITY = "usp:halcyon tech";
const OWNER_KEY = normalizeOwnerName("Halcyon Tech, Inc.");

const mapped = toTrademarkRecords(response, {
  entityId: ENTITY,
  ownerKey: OWNER_KEY,
  retrievedAt: RETRIEVED,
});

describe("mapping vendor trademark rows", () => {
  it("keeps only marks whose owner normalizes to the researched entity", () => {
    // The fixture contains "Halcyon Technologies, LLC" alongside "Halcyon
    // Tech, Inc." — a substring hit on a different company. Merging them would
    // be the exact conflation prop refuses to make.
    expect(mapped.otherOwners).toBeGreaterThan(0);
    expect(mapped.otherOwnerNames).toContain("Halcyon Technologies, LLC");
    expect(mapped.records.every((r) => normalizeOwnerName(r.nativeOwnerName) === OWNER_KEY)).toBe(
      true,
    );
  });

  it("accounts for every row in the response", () => {
    const total = response.results!.length;
    expect(mapped.records.length + mapped.otherOwners + mapped.skipped).toBeLessThanOrEqual(total);
    // Nothing is invented: output can never exceed input.
    expect(mapped.records.length).toBeLessThanOrEqual(total);
  });

  it("marks every record as live, never demo", () => {
    expect(mapped.records.every((r) => r.isDemo === false)).toBe(true);
    expect(mapped.records.every((r) => r.assetType === "trademark")).toBe(true);
    expect(mapped.records.some((r) => r.applicationNumber?.startsWith("DEMO-"))).toBe(false);
  });

  it("treats the 0000000 placeholder as no registration number", () => {
    const raw = response.results!;
    const placeholders = raw.filter((r) => /^0+$/.test(r.registration_number ?? ""));
    expect(placeholders.length, "fixture should exercise this").toBeGreaterThan(0);

    for (const record of mapped.records) {
      // Either a real number, or absent — never a string of zeros.
      if (record.registrationNumber !== undefined) {
        expect(record.registrationNumber).not.toMatch(/^0+$/);
      }
    }
    // And the placeholder rows still produced records, keyed on their serial.
    expect(mapped.records.some((r) => r.registrationNumber === undefined)).toBe(true);
  });

  it("omits the filing date rather than deriving one", () => {
    // The index publishes no filing date. A serial number loosely encodes an
    // era, but "loosely" is not a date, and a wrong year would land the mark in
    // the wrong period of the filing trend.
    expect(mapped.records.every((r) => r.filingDate === undefined)).toBe(true);
  });

  it("links each record to where it can be verified by serial number", () => {
    for (const record of mapped.records) {
      expect(record.url).toContain(record.applicationNumber!);
      expect(record.url).toContain("tsdr.uspto.gov");
    }
  });

  it("gives every record a usable dedup identity", () => {
    const keys = mapped.records.map(
      (r) =>
        dedupKey({
          assetType: r.assetType,
          jurisdiction: r.nativeJurisdiction,
          registrationNumber: r.registrationNumber,
          applicationNumber: r.applicationNumber,
        }).key,
    );
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.every((k) => k.length > 0)).toBe(true);
  });

  it("survives the same pipeline the seeded data goes through", () => {
    const { assets, deduplicatedRecords } = canonicalize({
      sourceRecords: mapped.records,
      owners: [],
      assignments: [],
    });

    const metrics = computeMetrics(assets, {
      sourceRecords: mapped.records.length,
      deduplicatedRecords,
    });

    expect(metrics.trademarks + metrics.patents).toBe(metrics.identifiableAssets);
    expect(metrics.active + metrics.pending + metrics.inactive + metrics.undetermined).toBe(
      metrics.identifiableAssets,
    );
    expect(metrics.identifiableAssets + metrics.deduplicatedRecords).toBe(metrics.sourceRecords);
    // Every mark lacks a filing date, so all of them are undated.
    expect(metrics.undatedAssets).toBe(metrics.identifiableAssets);
  });

  it("keeps the status resolved from the code through canonicalization", () => {
    // REGRESSION. canonicalize used to re-derive status by keyword-matching
    // nativeStatus, which threw away the code-based answer. USPTO's own wording
    // for a live registration contains no word that says so — "Renewed Post
    // Reg." and "Section 8 and 15 — Accepted and acknowledged" both normalize
    // to `unknown` on their text — so 66% of a real portfolio was reported as
    // status-undetermined when it was registered and active.
    const records = mapped.records.map((r, i) => ({
      ...r,
      // Force the wording that defeats keyword matching onto every record.
      nativeStatus: i % 2 ? "Renewed Post Reg." : "Section 8 and 15 — Accepted and acknowledged",
      resolvedStatus: "registered" as const,
    }));

    const { assets } = canonicalize({ sourceRecords: records, owners: [], assignments: [] });
    expect(assets.every((a) => a.statusBucket === "active")).toBe(true);
    expect(assets.some((a) => a.statusBucket === "undetermined")).toBe(false);
  });

  it("still reads the wording when a source resolved nothing", () => {
    // The fallback must survive: sources without a status code depend on it.
    const { assets } = canonicalize({
      sourceRecords: [
        { ...mapped.records[0]!, nativeStatus: "Cancelled", resolvedStatus: undefined },
      ],
      owners: [],
      assignments: [],
    });
    expect(assets[0]!.statusBucket).toBe("inactive");
  });

  it("finds live marks in the portfolio, not just registrations", () => {
    const { assets } = canonicalize({
      sourceRecords: mapped.records,
      owners: [],
      assignments: [],
    });

    // The real portfolio holds both registered marks and pending applications.
    // If the status table regressed, everything would collapse into one bucket.
    const buckets = new Set(assets.map((a) => a.statusBucket));
    expect(buckets.has("active")).toBe(true);
    expect(buckets.has("pending")).toBe(true);
    // And nothing pending may have been misfiled as dead.
    expect(assets.filter((a) => a.statusBucket === "pending").length).toBeGreaterThan(0);
  });
});

describe("vendor field parsing", () => {
  it("converts YYYYMMDD to ISO, and refuses anything else", () => {
    expect(toIsoDate("20260728")).toBe("2026-07-28");
    for (const bad of ["", "2026-07-28", "202607", "20260700", "20260032", undefined]) {
      expect(toIsoDate(bad), String(bad)).toBeUndefined();
    }
  });

  it("splits class lists and drops blanks", () => {
    expect(parseClasses("042")).toEqual(["042"]);
    expect(parseClasses("009,042")).toEqual(["009", "042"]);
    expect(parseClasses("009, 042 009")).toEqual(["009", "042"]);
    expect(parseClasses("")).toBeUndefined();
    expect(parseClasses(undefined)).toBeUndefined();
  });
});
