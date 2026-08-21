import { describe, expect, it } from "vitest";
import type { AssetFilters, IpAsset, IpProfile } from "@/domain/types";
import { emptyFilters } from "@/domain/types";
import {
  fixturePatentRecords,
  fixtureProfile,
  fixtureSourceRecords,
  fixtureTrademarkRecords,
} from "./live/__fixtures__/profiles";
import {
  applyFilters,
  computeMetrics,
  filingTrend,
  jurisdictionFootprint,
  ownershipClarity,
  sortAssets,
  statusDistribution,
  typeDistribution,
} from "./quantify";

const asset = (over: Partial<IpAsset> & Pick<IpAsset, "id">): IpAsset => ({
  entityId: "e",
  type: "trademark",
  title: "MARK",
  status: "registered",
  statusBucket: "active",
  nativeStatuses: [],
  jurisdiction: "United States",
  recordedOwnerId: "own-a",
  assertedOwnerIds: ["own-a"],
  originalOwnerId: "own-a",
  authoritativeIdentifier: over.id,
  filingDate: "2020-01-01",
  filingYear: 2020,
  relatedAssetIds: [],
  confidence: "high",
  lastVerifiedAt: "2026-08-19T21:40:00.000Z",
  sourceRecordIds: ["s"],
  assignmentIds: [],
  statusEvents: [],
  discrepancyIds: [],
  hasOwnershipConflict: false,
  isDemo: true,
  ...over,
});

const provenance = { sourceRecords: 0, deduplicatedRecords: 0 };

describe("ownership clarity", () => {
  it("counts only assets with one resolved owner and no unresolved conflict", () => {
    const assets = [
      asset({ id: "1" }),
      asset({ id: "2" }),
      asset({
        id: "3",
        recordedOwnerId: undefined,
        assertedOwnerIds: ["own-a", "own-b"],
        hasOwnershipConflict: true,
      }),
      asset({ id: "4" }),
    ];
    expect(ownershipClarity(assets)).toBe(75);
  });

  it("requires BOTH conditions — a conflicted asset never counts as clear", () => {
    // recordedOwnerId set but conflict flagged: still excluded.
    expect(ownershipClarity([asset({ id: "1", hasOwnershipConflict: true })])).toBe(0);
    // no conflict but no resolved owner: still excluded.
    expect(ownershipClarity([asset({ id: "1", recordedOwnerId: undefined })])).toBe(0);
  });

  it("is 100% when every asset has a single resolved owner", () => {
    expect(ownershipClarity([asset({ id: "1" }), asset({ id: "2" })])).toBe(100);
  });

  it("is 0% for an empty collection rather than dividing by zero", () => {
    expect(ownershipClarity([])).toBe(0);
    expect(computeMetrics([], provenance).ownershipClarityPct).toBe(0);
  });

  it("ignores non-ownership discrepancies", () => {
    // A coverage note attached to an asset must not reduce ownership clarity.
    const assets = [asset({ id: "1", discrepancyIds: ["disc-coverage-x"] })];
    expect(ownershipClarity(assets)).toBe(100);
  });
});

describe("metric derivation", () => {
  const assets = [
    asset({ id: "1", type: "trademark", statusBucket: "active" }),
    asset({ id: "2", type: "trademark", statusBucket: "pending", status: "pending" }),
    asset({
      id: "3",
      type: "patent",
      statusBucket: "inactive",
      status: "expired",
      jurisdiction: "European Union",
      recordedOwnerId: "own-b",
      assignmentIds: ["asg-1"],
    }),
    asset({
      id: "4",
      type: "patent",
      statusBucket: "active",
      status: "granted",
      assignmentIds: ["asg-1", "asg-2"],
    }),
  ];

  it("splits type and status totals back to the collection size", () => {
    const m = computeMetrics(assets, provenance);
    expect(m.identifiableAssets).toBe(4);
    expect(m.trademarks + m.patents).toBe(m.identifiableAssets);
    expect(m.active + m.pending + m.inactive + m.undetermined).toBe(m.identifiableAssets);
  });

  it("counts distinct normalized jurisdictions, owners and assignment events", () => {
    const m = computeMetrics(assets, provenance);
    expect(m.jurisdictions).toBe(2);
    expect(m.recordedOwnerEntities).toBe(2);
    expect(m.assignmentEvents).toBe(2); // asg-1 shared by two assets, counted once
  });
});

describe("headline metrics reconcile with the asset explorer", () => {
  const filtered = (profile: IpProfile, patch: Partial<AssetFilters>) =>
    applyFilters(profile.assets, { ...emptyFilters, ...patch }).length;

  /**
   * Real register data in three shapes: patents only, trademarks only, and the
   * mixed portfolio a live profile actually has. The mixed case is the one that
   * catches cross-type mistakes; the single-type cases catch a metric that only
   * happens to reconcile when both are present.
   */
  const cases: Array<[string, IpProfile]> = [
    ["patents only", fixtureProfile(fixturePatentRecords, [])],
    ["trademarks only", fixtureProfile(fixtureTrademarkRecords, [])],
    ["patents and trademarks", fixtureProfile(fixtureSourceRecords)],
  ];

  it.each(cases)("reconciles for %s", (_label, p) => {
    const m = p.metrics;

    // Every headline count equals what the matching filter returns.
    expect(filtered(p, {})).toBe(m.identifiableAssets);
    expect(filtered(p, { type: "trademark" })).toBe(m.trademarks);
    expect(filtered(p, { type: "patent" })).toBe(m.patents);
    expect(filtered(p, { status: "active" })).toBe(m.active);
    expect(filtered(p, { status: "pending" })).toBe(m.pending);
    expect(filtered(p, { status: "inactive" })).toBe(m.inactive);
    expect(filtered(p, { status: "undetermined" })).toBe(m.undetermined);

    // Totals split exactly.
    expect(m.trademarks + m.patents).toBe(m.identifiableAssets);
    expect(m.active + m.pending + m.inactive + m.undetermined).toBe(m.identifiableAssets);

    // An undated asset is excluded from the trend but never from the total.
    const trendTotal = filingTrend(p.assets).reduce((t, y) => t + y.trademarks + y.patents, 0);
    expect(trendTotal + m.undatedAssets).toBe(m.identifiableAssets);

    // Charts sum to the same collection.
    const sum = (slices: Array<{ count: number }>) => slices.reduce((t, s) => t + s.count, 0);
    expect(sum(typeDistribution(p.assets))).toBe(m.identifiableAssets);
    expect(sum(statusDistribution(p.assets))).toBe(m.identifiableAssets);
    expect(sum(jurisdictionFootprint(p.assets))).toBe(m.identifiableAssets);

    // Source rows either became an asset or collapsed into one.
    expect(m.identifiableAssets + m.deduplicatedRecords).toBe(m.sourceRecords);
  });

  it("counts a mixed portfolio as the sum of its parts", () => {
    const patents = fixtureProfile(fixturePatentRecords, []);
    const marks = fixtureProfile(fixtureTrademarkRecords, []);
    const both = fixtureProfile(fixtureSourceRecords);

    expect(both.metrics.patents).toBe(patents.metrics.patents);
    expect(both.metrics.trademarks).toBe(marks.metrics.trademarks);
    expect(both.metrics.identifiableAssets).toBe(
      patents.metrics.identifiableAssets + marks.metrics.identifiableAssets,
    );
  });

  it("never reports a live record as demo", () => {
    const p = fixtureProfile();
    expect(p.provenance.mode).toBe("live");
    expect(p.isDemo).toBe(false);
    expect(p.assets.every((a) => a.isDemo === false)).toBe(true);
  });
});
