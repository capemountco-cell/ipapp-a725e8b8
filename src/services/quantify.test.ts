import { describe, expect, it } from "vitest";
import { demoEntities } from "@/domain/demo-data";
import type { AssetFilters, IpAsset, IpProfile } from "@/domain/types";
import { emptyFilters } from "@/domain/types";
import { demoSource } from "./demo-source";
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
  const entityIds = demoEntities.map((e) => e.id);

  const filtered = (profile: IpProfile, patch: Partial<AssetFilters>) =>
    applyFilters(profile.assets, { ...emptyFilters, ...patch }).length;

  it.each(entityIds)("reconciles for %s", async (entityId) => {
    const profile = await demoSource.profile(entityId);
    expect(profile).toBeDefined();
    const p = profile!;
    const m = p.metrics;

    // Every headline count equals what the matching filter returns.
    expect(filtered(p, {})).toBe(m.identifiableAssets);
    expect(filtered(p, { type: "trademark" })).toBe(m.trademarks);
    expect(filtered(p, { type: "patent" })).toBe(m.patents);
    expect(filtered(p, { status: "active" })).toBe(m.active);
    expect(filtered(p, { status: "pending" })).toBe(m.pending);
    expect(filtered(p, { status: "inactive" })).toBe(m.inactive);
    expect(filtered(p, { assignmentHistory: "with" })).toBe(
      p.assets.filter((a) => a.assignmentIds.length > 0).length,
    );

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
    expect(sum(p.ownerBreakdown)).toBe(m.identifiableAssets);
    expect(
      filingTrend(p.assets).reduce((total, point) => total + point.trademarks + point.patents, 0),
    ).toBe(m.identifiableAssets);

    // Distribution slice counts equal the filter that the slice drills into.
    for (const slice of jurisdictionFootprint(p.assets)) {
      expect(filtered(p, { jurisdiction: slice.key })).toBe(slice.count);
    }
    for (const slice of statusDistribution(p.assets)) {
      expect(filtered(p, { status: slice.key as AssetFilters["status"] })).toBe(slice.count);
    }

    // Owner and jurisdiction cardinality match the metric.
    expect(new Set(p.assets.map((a) => a.jurisdiction)).size).toBe(m.jurisdictions);
    expect(new Set(p.assets.map((a) => a.recordedOwnerId).filter(Boolean)).size).toBe(
      m.recordedOwnerEntities,
    );

    // Clarity is recomputed from the same rows.
    expect(m.ownershipClarityPct).toBe(ownershipClarity(p.assets));

    // Provenance adds up: canonical assets + collapsed duplicates = raw rows.
    expect(m.identifiableAssets + m.deduplicatedRecords).toBe(m.sourceRecords);
  });

  it("keeps an ecosystem view equal to the sum of its members", async () => {
    const group = await demoSource.profile("veyra-group");
    const members = await Promise.all(
      ["veyra-opco", "veyra-holdings", "veyra-emea"].map((id) => demoSource.profile(id)),
    );
    const memberTotal = members.reduce((total, p) => total + (p?.assets.length ?? 0), 0);
    expect(group!.metrics.identifiableAssets).toBe(memberTotal);
  });

  it("never silently combines two unrelated entities that share a name", async () => {
    const labs = await demoSource.profile("halcyon-labs");
    const brewing = await demoSource.profile("halcyon-brewing");
    const overlap = labs!.assets.filter((a) => brewing!.assets.some((b) => b.id === a.id));
    expect(overlap).toHaveLength(0);
  });
});

describe("entity resolution", () => {
  it("resolves an exact company name with a stated reason", async () => {
    const candidates = await demoSource.entities.resolve("Veyra OpCo, LLC");
    expect(candidates[0]!.entityId).toBe("veyra-opco");
    expect(candidates[0]!.matchStrength).toBe("high");
    expect(candidates[0]!.matchReason).toMatch(/Exact match/);
  });

  it("offers both unrelated owners for an ambiguous query", async () => {
    const candidates = await demoSource.entities.resolve("Halcyon");
    const ids = candidates.map((c) => c.entityId);
    expect(ids).toContain("halcyon-labs");
    expect(ids).toContain("halcyon-brewing");
  });

  it("returns nothing rather than a bad guess", async () => {
    expect(await demoSource.entities.resolve("zzzznotarealthing")).toHaveLength(0);
    expect(await demoSource.entities.resolve("   ")).toHaveLength(0);
  });

  it("resolves a trademark string to the entity that holds it", async () => {
    const candidates = await demoSource.entities.resolve("TIDEGLASS");
    const opco = candidates.find((c) => c.entityId === "veyra-opco");
    expect(opco).toBeDefined();
    expect(opco!.matchReason).toMatch(/trademark record/);
  });

  it("resolves a patent title to the entity that holds it", async () => {
    const candidates = await demoSource.entities.resolve("Compliant actuator");
    const labs = candidates.find((c) => c.entityId === "halcyon-labs");
    expect(labs).toBeDefined();
    expect(labs!.matchReason).toMatch(/patent record/);
  });

  it("resolves a register identifier regardless of punctuation", async () => {
    for (const query of ["DEMO-RG-612088", "demo rg 612088"]) {
      const candidates = await demoSource.entities.resolve(query);
      const opco = candidates.find((c) => c.entityId === "veyra-opco");
      expect(opco, `query "${query}" did not resolve`).toBeDefined();
      expect(opco!.matchReason).toMatch(/register identifier/);
    }
  });

  it("ranks a match on the entity's own name above one on a name it mentions", async () => {
    // veyra-group names "Veyra OpCo, LLC" as a relationship; the company itself must win.
    const candidates = await demoSource.entities.resolve("Veyra OpCo, LLC");
    expect(candidates[0]!.entityId).toBe("veyra-opco");
  });

  it("surfaces the ecosystem alongside the owning entity for a record match", async () => {
    const ids = (await demoSource.entities.resolve("ORBWEAVE")).map((c) => c.entityId);
    expect(ids).toContain("veyra-opco");
    expect(ids).toContain("veyra-group");
  });

  it("lists one candidate per entity, never a duplicate", async () => {
    for (const query of ["Veyra", "Halcyon", "LUMENFLOW"]) {
      const ids = (await demoSource.entities.resolve(query)).map((c) => c.entityId);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("keeps every documented example query working", async () => {
    for (const example of await demoSource.entities.examples()) {
      const candidates = await demoSource.entities.resolve(example.query);
      expect(candidates.length, `example "${example.query}" resolved nothing`).toBeGreaterThan(0);
    }
  });
});

describe("filtering and sorting", () => {
  it("filters to unresolved conflicts only", async () => {
    const profile = await demoSource.profile("veyra-opco");
    const conflicted = applyFilters(profile!.assets, { ...emptyFilters, conflicts: "unresolved" });
    expect(conflicted.length).toBeGreaterThan(0);
    for (const a of conflicted) expect(a.discrepancyIds.length).toBeGreaterThan(0);
  });

  it("searches titles, numbers and classifications", async () => {
    const profile = await demoSource.profile("veyra-opco");
    const byNumber = applyFilters(profile!.assets, { ...emptyFilters, q: "DEMO-RG-612088" });
    expect(byNumber).toHaveLength(1);
    expect(byNumber[0]!.title).toBe("VEYRA");
  });

  it("sorts without dropping or duplicating rows", async () => {
    const profile = await demoSource.profile("veyra-group");
    const assets = profile!.assets;
    for (const key of ["filed-desc", "filed-asc", "title-asc", "status", "type"] as const) {
      const sorted = sortAssets(assets, key);
      expect(sorted).toHaveLength(assets.length);
      expect(new Set(sorted.map((a) => a.id)).size).toBe(assets.length);
    }
    const newest = sortAssets(assets, "filed-desc");
    const dated = newest.filter((a) => !!a.filingDate);
    expect(dated[0]!.filingDate! >= dated[dated.length - 1]!.filingDate!).toBe(true);
    // Undated assets sort last in both directions — they have no position.
    const positions = newest.map((a) => (a.filingDate ? 0 : 1));
    expect(positions).toEqual([...positions].sort());
  });
});
