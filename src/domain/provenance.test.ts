/**
 * Guards the rule that decides whether prop tells a user the records in front
 * of them are real.
 *
 * Getting this wrong in either direction is a product-integrity failure:
 * labelling seeded data as live invents evidence, and labelling live data as
 * demo makes real findings look fabricated.
 */
import { describe, expect, it } from "vitest";
import { demoSourceRecords } from "@/domain/demo-data";
import { summarizeProvenance } from "@/domain/types";
import { canonicalize } from "@/services/canonicalize";
import type { Owner, SourceRecord } from "@/domain/types";

const record = (id: string, isDemo: boolean, over: Partial<SourceRecord> = {}): SourceRecord => ({
  id,
  register: "uspto-tsdr",
  retrievedAt: "2026-08-19T21:40:00.000Z",
  url: "https://tsdr.uspto.gov/",
  assetType: "trademark",
  nativeJurisdiction: "US",
  title: "MARK",
  nativeOwnerName: "Testco, LLC",
  nativeStatus: "REGISTERED",
  filingDate: "2020-01-01",
  entityId: "testco",
  isDemo,
  ...over,
});

const owners: Owner[] = [
  { id: "own-testco", name: "Testco, LLC", normalizedKey: "testco", aliases: [] },
];

describe("summarizeProvenance", () => {
  it("reports demo only when every record is seeded", () => {
    expect(summarizeProvenance([{ isDemo: true }, { isDemo: true }])).toEqual({
      demoRecords: 2,
      liveRecords: 0,
      mode: "demo",
    });
  });

  it("reports live only when no record is seeded", () => {
    expect(summarizeProvenance([{ isDemo: false }, { isDemo: false }])).toEqual({
      demoRecords: 0,
      liveRecords: 2,
      mode: "live",
    });
  });

  it("reports mixed when both are present, and counts each side", () => {
    expect(summarizeProvenance([{ isDemo: true }, { isDemo: false }, { isDemo: false }])).toEqual({
      demoRecords: 1,
      liveRecords: 2,
      mode: "mixed",
    });
  });

  it("treats an empty set as demo rather than claiming live coverage", () => {
    // Nothing retrieved must never read as "live records".
    expect(summarizeProvenance([]).mode).toBe("demo");
  });
});

describe("canonical asset provenance", () => {
  it("is demo when every contributing record is demo", () => {
    const { assets } = canonicalize({
      sourceRecords: [
        record("a", true, { registrationNumber: "R-1" }),
        record("b", true, { register: "wipo-brand-db", registrationNumber: "R-1" }),
      ],
      owners,
      assignments: [],
    });
    expect(assets[0]!.isDemo).toBe(true);
  });

  /**
   * The important direction: a seeded row merging into an asset that also has a
   * live row must not let the asset be presented as demo. Otherwise a real
   * register record could be dismissed as illustrative.
   */
  it("is live as soon as any contributing record is live", () => {
    const { assets } = canonicalize({
      sourceRecords: [
        record("demo", true, { registrationNumber: "R-1" }),
        record("live", false, { register: "wipo-brand-db", registrationNumber: "R-1" }),
      ],
      owners,
      assignments: [],
    });
    expect(assets).toHaveLength(1);
    expect(assets[0]!.sourceRecordIds).toEqual(["demo", "live"]);
    expect(assets[0]!.isDemo).toBe(false);
  });

  it("keeps demo and live assets distinct within one collection", () => {
    const { assets } = canonicalize({
      sourceRecords: [
        record("a", true, { registrationNumber: "R-1" }),
        record("b", false, { registrationNumber: "R-2" }),
      ],
      owners,
      assignments: [],
    });
    expect(assets.map((a) => a.isDemo).sort()).toEqual([false, true]);
    expect(summarizeProvenance(assets).mode).toBe("mixed");
  });
});

describe("the shipped demo dataset", () => {
  it("is entirely demo, so nothing in this build can read as live", () => {
    expect(demoSourceRecords.every((r) => r.isDemo)).toBe(true);
    expect(summarizeProvenance(demoSourceRecords).mode).toBe("demo");
  });
});
