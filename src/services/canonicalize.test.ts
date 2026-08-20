import { describe, expect, it } from "vitest";
import { demoAssignments, demoOwners, demoSourceRecords } from "@/domain/demo-data";
import type { Owner, SourceRecord } from "@/domain/types";
import { canonicalize } from "./canonicalize";

const record = (over: Partial<SourceRecord> & Pick<SourceRecord, "id">): SourceRecord => ({
  register: "uspto-tsdr",
  retrievedAt: "2026-08-19T21:40:00.000Z",
  url: "https://tsdr.uspto.gov/",
  assetType: "trademark",
  nativeJurisdiction: "US",
  title: "TESTMARK",
  nativeOwnerName: "Testco, LLC",
  nativeStatus: "REGISTERED",
  filingDate: "2020-01-01",
  entityId: "testco",
  isDemo: true,
  ...over,
});

const owners: Owner[] = [
  { id: "own-testco", name: "Testco, LLC", normalizedKey: "testco", aliases: [] },
  { id: "own-other", name: "Other Holdings, Inc.", normalizedKey: "other holdings", aliases: [] },
];

describe("source-record deduplication", () => {
  it("collapses two registers describing the same right into one canonical asset", () => {
    const result = canonicalize({
      sourceRecords: [
        record({
          id: "a",
          register: "uspto-tsdr",
          registrationNumber: "R-1",
          applicationNumber: "A-1",
        }),
        record({
          id: "b",
          register: "wipo-brand-db",
          registrationNumber: "R-1",
          applicationNumber: "A-1",
          nativeStatus: "Registered",
        }),
      ],
      owners,
      assignments: [],
    });

    expect(result.assets).toHaveLength(1);
    expect(result.deduplicatedRecords).toBe(1);
  });

  it("preserves every contributing source record as provenance", () => {
    const result = canonicalize({
      sourceRecords: [
        record({ id: "a", registrationNumber: "R-1" }),
        record({ id: "b", register: "wipo-brand-db", registrationNumber: "R-1" }),
        record({ id: "c", register: "euipo-esearch", registrationNumber: "R-1" }),
      ],
      owners,
      assignments: [],
    });

    expect(result.assets[0]!.sourceRecordIds).toEqual(["a", "b", "c"]);
    expect(result.assets[0]!.nativeStatuses).toHaveLength(3);
  });

  it("matches on identifier regardless of how the register punctuates it", () => {
    const result = canonicalize({
      sourceRecords: [
        record({ id: "a", applicationNumber: "17/902,441" }),
        record({ id: "b", register: "wipo-brand-db", applicationNumber: "17902441" }),
      ],
      owners,
      assignments: [],
    });
    expect(result.assets).toHaveLength(1);
  });

  it("does not merge the same identifier across jurisdictions or asset types", () => {
    const result = canonicalize({
      sourceRecords: [
        record({ id: "a", registrationNumber: "R-1", nativeJurisdiction: "US" }),
        record({ id: "b", registrationNumber: "R-1", nativeJurisdiction: "EU" }),
        record({ id: "c", registrationNumber: "R-1", assetType: "patent" }),
      ],
      owners,
      assignments: [],
    });
    expect(result.assets).toHaveLength(3);
    expect(result.deduplicatedRecords).toBe(0);
  });

  it("links counterparts instead of collapsing them out of the count", () => {
    const result = canonicalize({
      sourceRecords: [
        record({ id: "a", registrationNumber: "R-US", nativeJurisdiction: "US" }),
        record({ id: "b", registrationNumber: "R-EU", nativeJurisdiction: "EU" }),
      ],
      owners,
      assignments: [],
    });

    expect(result.assets).toHaveLength(2);
    const [us, eu] = result.assets;
    expect(us!.relatedAssetIds).toContain(eu!.id);
    expect(eu!.relatedAssetIds).toContain(us!.id);
  });

  it("resolves assignments to assets by the identifiers the conveyance names", () => {
    const result = canonicalize({
      sourceRecords: [record({ id: "a", registrationNumber: "R-1" })],
      owners,
      assignments: [
        {
          id: "asg-x",
          appliesToIdentifiers: ["R-1"],
          assetIds: [],
          recordedAt: "2021-01-01",
          conveyance: "Assignment of the entire interest",
          assignorName: "Other Holdings, Inc.",
          assigneeName: "Testco, LLC",
          register: "uspto-assignments",
        },
      ],
    });

    const asset = result.assets[0]!;
    expect(asset.assignmentIds).toEqual(["asg-x"]);
    expect(result.assignments[0]!.assetIds).toEqual([asset.id]);
    // The earliest assignor becomes the original applicant.
    expect(asset.originalOwnerId).toBe("own-other");
    expect(asset.recordedOwnerId).toBe("own-testco");
  });
});

describe("ownership conflict derivation", () => {
  it("reports no resolved owner when sources disagree", () => {
    const result = canonicalize({
      sourceRecords: [
        record({ id: "a", registrationNumber: "R-1", nativeOwnerName: "Testco, LLC" }),
        record({
          id: "b",
          register: "uspto-assignments",
          registrationNumber: "R-1",
          nativeOwnerName: "Other Holdings, Inc.",
        }),
      ],
      owners,
      assignments: [],
    });

    const asset = result.assets[0]!;
    expect(asset.hasOwnershipConflict).toBe(true);
    expect(asset.recordedOwnerId).toBeUndefined();
    expect(asset.assertedOwnerIds).toHaveLength(2);
    expect(asset.confidence).toBe("low");
    expect(result.derivedDiscrepancies).toHaveLength(1);
    expect(result.derivedDiscrepancies[0]!.kind).toBe("ownership");
    expect(asset.discrepancyIds).toEqual([result.derivedDiscrepancies[0]!.id]);
  });

  it("treats formatting-only differences as agreement, not conflict", () => {
    const result = canonicalize({
      sourceRecords: [
        record({ id: "a", registrationNumber: "R-1", nativeOwnerName: "Testco, LLC" }),
        record({
          id: "b",
          register: "wipo-brand-db",
          registrationNumber: "R-1",
          nativeOwnerName: "TESTCO L.L.C.",
        }),
      ],
      owners,
      assignments: [],
    });

    const asset = result.assets[0]!;
    expect(asset.hasOwnershipConflict).toBe(false);
    expect(asset.recordedOwnerId).toBe("own-testco");
    expect(result.derivedDiscrepancies).toHaveLength(0);
  });
});

describe("the seeded dataset", () => {
  const result = canonicalize({
    sourceRecords: demoSourceRecords,
    owners: demoOwners,
    assignments: demoAssignments,
  });

  it("is deterministic", () => {
    const again = canonicalize({
      sourceRecords: demoSourceRecords,
      owners: demoOwners,
      assignments: demoAssignments,
    });
    expect(again.assets.map((a) => a.id)).toEqual(result.assets.map((a) => a.id));
  });

  it("accounts for every source record exactly once", () => {
    const referenced = result.assets.flatMap((a) => a.sourceRecordIds);
    expect(referenced).toHaveLength(demoSourceRecords.length);
    expect(new Set(referenced).size).toBe(demoSourceRecords.length);
  });

  it("keeps assets + collapsed duplicates equal to the source-record count", () => {
    expect(result.assets.length + result.deduplicatedRecords).toBe(demoSourceRecords.length);
  });

  it("contains at least one unresolved ownership conflict to demonstrate", () => {
    expect(result.derivedDiscrepancies.length).toBeGreaterThan(0);
    expect(result.assets.some((a) => a.hasOwnershipConflict)).toBe(true);
  });

  it("resolves every assignment to at least one canonical asset", () => {
    for (const assignment of result.assignments) {
      expect(assignment.assetIds.length).toBeGreaterThan(0);
    }
  });

  it("gives every asset a unique id", () => {
    const ids = result.assets.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("uses only DEMO-prefixed identifiers so nothing reads as a live register number", () => {
    for (const source of demoSourceRecords) {
      for (const identifier of [
        source.applicationNumber,
        source.registrationNumber,
        source.publicationNumber,
      ]) {
        if (identifier) expect(identifier.startsWith("DEMO-")).toBe(true);
      }
    }
  });
});
