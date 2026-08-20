/**
 * Quantification + normalization service.
 * All profile metrics derive from the same asset collection, so any filtered
 * total always reconciles with the headline counts.
 */
import type {
  AssetFilters,
  DistributionSlice,
  FilingTrendPoint,
  IpAsset,
  IpProfile,
  Metrics,
  Owner,
} from "@/domain/types";
import {
  assetService,
  assignmentRegister,
  discrepancyRegistry,
  findingsService,
  getEntity,
  ownerDirectory,
  patentRegister,
  sourceRegistry,
} from "./registers";
import { getRefreshedAt } from "./store";

export function computeMetrics(assets: IpAsset[]): Metrics {
  const jurisdictions = new Set(assets.map((a) => a.jurisdiction));
  const owners = new Set(assets.map((a) => a.recordedOwnerId));
  const assignmentEvents = new Set(assets.flatMap((a) => a.assignmentIds)).size;
  const clean = assets.filter((a) => a.discrepancyIds.length === 0).length;
  return {
    identifiableAssets: assets.length,
    trademarks: assets.filter((a) => a.type === "trademark").length,
    patents: assets.filter((a) => a.type === "patent").length,
    active: assets.filter((a) => a.statusBucket === "active").length,
    pending: assets.filter((a) => a.statusBucket === "pending").length,
    inactive: assets.filter((a) => a.statusBucket === "inactive").length,
    jurisdictions: jurisdictions.size,
    recordedOwnerEntities: owners.size,
    assignmentEvents,
    ownershipClarityPct: assets.length ? Math.round((clean / assets.length) * 100) : 0,
    highConfidence: assets.filter((a) => a.confidence === "high").length,
  };
}

function trend(assets: IpAsset[]): FilingTrendPoint[] {
  const byYear = new Map<number, FilingTrendPoint>();
  for (const a of assets) {
    const point = byYear.get(a.filingYear) ?? { year: a.filingYear, trademarks: 0, patents: 0 };
    if (a.type === "trademark") point.trademarks += 1;
    else point.patents += 1;
    byYear.set(a.filingYear, point);
  }
  return [...byYear.values()].sort((a, b) => a.year - b.year);
}

const tally = (assets: IpAsset[], keyOf: (a: IpAsset) => string, labelOf?: (k: string) => string): DistributionSlice[] => {
  const counts = new Map<string, number>();
  for (const a of assets) counts.set(keyOf(a), (counts.get(keyOf(a)) ?? 0) + 1);
  return [...counts.entries()]
    .map(([key, count]) => ({ key, label: labelOf ? labelOf(key) : key, count }))
    .sort((a, b) => b.count - a.count);
};

export function buildProfile(entityId: string): IpProfile | undefined {
  const entity = getEntity(entityId);
  if (!entity) return undefined;

  const assets = assetService.forEntity(entityId);
  const owners: Owner[] = ownerDirectory.forAssets(assets);
  const assignments = assignmentRegister.forAssets(assets);
  const discrepancies = discrepancyRegistry.byIds(assets.flatMap((a) => a.discrepancyIds));

  const recentActivity = [
    ...assignments.map((x) => ({
      id: `act-${x.id}`,
      at: x.recordedAt,
      label: `${x.conveyance} recorded`,
      detail: `${x.assignorName} → ${x.assigneeName}${x.reelFrame ? ` · reel/frame ${x.reelFrame}` : ""}`,
    })),
    ...assets.flatMap((a) =>
      a.statusEvents.map((e) => ({
        id: `act-${e.id}`,
        at: e.at,
        label: `${a.title} — ${e.code}`,
        detail: e.description,
        assetId: a.id,
      })),
    ),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 12);

  return {
    entity,
    owners,
    assets,
    assignments,
    families: patentRegister.families(entityId),
    sources: sourceRegistry.byIds([...new Set(assets.flatMap((a) => a.sourceIds))]),
    discrepancies,
    findings: findingsService.forAssets(assets),
    metrics: computeMetrics(assets),
    filingTrend: trend(assets),
    typeDistribution: tally(assets, (a) => a.type, (k) => (k === "trademark" ? "Trademarks" : "Patents")),
    jurisdictionFootprint: tally(assets, (a) => a.jurisdiction),
    ownerBreakdown: tally(assets, (a) => a.recordedOwnerId, (k) => ownerDirectory.byId(k)?.name ?? k),
    recentActivity,
    lastCheckedAt: getRefreshedAt(entityId) ?? "2026-08-19T21:40:00.000Z",
    isDemo: true,
  };
}

export function applyFilters(assets: IpAsset[], f: AssetFilters): IpAsset[] {
  const q = f.q.trim().toLowerCase();
  return assets.filter((a) => {
    if (q) {
      const hay = [a.title, a.serialNumber, a.registrationNumber, a.applicationNumber, a.publicationNumber, a.goodsAndServices, a.abstract]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (f.type !== "all" && a.type !== f.type) return false;
    if (f.status !== "all" && a.statusBucket !== f.status) return false;
    if (f.ownerId !== "all" && a.recordedOwnerId !== f.ownerId) return false;
    if (f.jurisdiction !== "all" && a.jurisdiction !== f.jurisdiction) return false;
    if (f.filingYear !== "all" && String(a.filingYear) !== f.filingYear) return false;
    if (f.niceClass !== "all" && !(a.niceClasses ?? []).includes(f.niceClass)) return false;
    if (f.assignmentHistory === "with" && a.assignmentIds.length === 0) return false;
    if (f.assignmentHistory === "without" && a.assignmentIds.length > 0) return false;
    if (f.confidence !== "all" && a.confidence !== f.confidence) return false;
    return true;
  });
}
