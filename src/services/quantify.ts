/**
 * Quantification selectors — pure, and the ONLY place headline numbers exist.
 *
 * Every function here takes the canonical asset collection as an argument, so a
 * filtered total and a headline total are always computed the same way from the
 * same rows. No number is hard-coded anywhere else in the app.
 */
import type {
  ActivityItem,
  AssetFilters,
  AssetSortKey,
  AssignmentEvent,
  DistributionSlice,
  FilingTrendPoint,
  IpAsset,
  Metrics,
  Owner,
  Register,
} from "@/domain/types";

/** Fields checked by the data-completeness percentage, per canonical asset. */
const COMPLETENESS_FIELDS = 6;

const completenessScore = (asset: IpAsset): number => {
  let score = 0;
  if (asset.authoritativeIdentifier) score += 1;
  if (asset.filingDate) score += 1;
  if (asset.jurisdiction) score += 1;
  if (asset.status !== "unknown") score += 1;
  if (asset.recordedOwnerId) score += 1;
  const classified = asset.type === "trademark" ? asset.niceClasses : asset.cpcClasses;
  if (classified?.length) score += 1;
  return score;
};

const pct = (numerator: number, denominator: number) =>
  denominator === 0 ? 0 : Math.round((numerator / denominator) * 100);

/**
 * Ownership clarity: the share of canonical assets that have exactly one
 * resolved current recorded owner AND no unresolved ownership conflict.
 * Both conditions are required — an asset whose sources disagree has no
 * resolved owner and is excluded.
 */
export const ownershipClarity = (assets: IpAsset[]): number =>
  pct(assets.filter((a) => !!a.recordedOwnerId && !a.hasOwnershipConflict).length, assets.length);

export function computeMetrics(
  assets: IpAsset[],
  provenance: { sourceRecords: number; deduplicatedRecords: number },
): Metrics {
  const jurisdictions = new Set(assets.map((a) => a.jurisdiction));
  const recordedOwners = new Set(
    assets.map((a) => a.recordedOwnerId).filter((id): id is string => !!id),
  );
  const assignmentEvents = new Set(assets.flatMap((a) => a.assignmentIds));
  const completeness = assets.reduce((sum, a) => sum + completenessScore(a), 0);

  return {
    identifiableAssets: assets.length,
    trademarks: assets.filter((a) => a.type === "trademark").length,
    patents: assets.filter((a) => a.type === "patent").length,
    active: assets.filter((a) => a.statusBucket === "active").length,
    pending: assets.filter((a) => a.statusBucket === "pending").length,
    inactive: assets.filter((a) => a.statusBucket === "inactive").length,
    undetermined: assets.filter((a) => a.statusBucket === "undetermined").length,
    undatedAssets: assets.filter((a) => !a.filingDate).length,
    jurisdictions: jurisdictions.size,
    recordedOwnerEntities: recordedOwners.size,
    assignmentEvents: assignmentEvents.size,
    ownershipClarityPct: ownershipClarity(assets),
    dataCompletenessPct: pct(completeness, assets.length * COMPLETENESS_FIELDS),
    highConfidence: assets.filter((a) => a.confidence === "high").length,
    sourceRecords: provenance.sourceRecords,
    deduplicatedRecords: provenance.deduplicatedRecords,
  };
}

/**
 * Filing activity by year.
 *
 * Assets with no published filing date are omitted — a timeline cannot place
 * them, and inventing a year would put a mark in a period it may not belong to.
 * The count they are missing from is stated by `undatedAssets` in the metrics.
 */
export function filingTrend(assets: IpAsset[]): FilingTrendPoint[] {
  const byYear = new Map<number, FilingTrendPoint>();
  for (const asset of assets) {
    const year = asset.filingYear;
    if (year === undefined) continue;

    const point = byYear.get(year) ?? { year, trademarks: 0, patents: 0 };
    if (asset.type === "trademark") point.trademarks += 1;
    else point.patents += 1;
    byYear.set(year, point);
  }
  const points = [...byYear.values()].sort((a, b) => a.year - b.year);
  if (points.length === 0) return points;

  // Fill gap years so the trend reads as a timeline rather than a ranking.
  const filled: FilingTrendPoint[] = [];
  for (let year = points[0]!.year; year <= points[points.length - 1]!.year; year += 1) {
    filled.push(byYear.get(year) ?? { year, trademarks: 0, patents: 0 });
  }
  return filled;
}

function tally(
  assets: IpAsset[],
  keyOf: (a: IpAsset) => string,
  labelOf: (key: string) => string = (k) => k,
): DistributionSlice[] {
  const counts = new Map<string, number>();
  for (const asset of assets) {
    const key = keyOf(asset);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([key, count]) => ({ key, label: labelOf(key), count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

export const typeDistribution = (assets: IpAsset[]): DistributionSlice[] =>
  tally(
    assets,
    (a) => a.type,
    (k) => (k === "trademark" ? "Trademarks" : "Patents"),
  );

export const statusDistribution = (assets: IpAsset[]): DistributionSlice[] =>
  tally(
    assets,
    (a) => a.statusBucket,
    (k) => (k === "undetermined" ? "Status undetermined" : k.charAt(0).toUpperCase() + k.slice(1)),
  );

export const jurisdictionFootprint = (assets: IpAsset[]): DistributionSlice[] =>
  tally(assets, (a) => a.jurisdiction);

export const ownerBreakdown = (assets: IpAsset[], owners: Owner[]): DistributionSlice[] =>
  tally(
    assets,
    (a) => a.recordedOwnerId ?? "unresolved",
    (key) =>
      key === "unresolved"
        ? "Unresolved — sources disagree"
        : (owners.find((o) => o.id === key)?.name ?? key),
  );

export function recentActivity(assets: IpAsset[], assignments: AssignmentEvent[]): ActivityItem[] {
  const assetIds = new Set(assets.map((a) => a.id));
  const items: ActivityItem[] = [
    ...assignments
      .filter((x) => x.assetIds.some((id) => assetIds.has(id)))
      .map((x) => ({
        id: `act-${x.id}`,
        at: x.recordedAt,
        label: `${x.conveyance} recorded`,
        detail: `${x.assignorName} → ${x.assigneeName}${x.reelFrame ? ` · reel/frame ${x.reelFrame}` : ""}`,
        assetId: x.assetIds.find((id) => assetIds.has(id)),
      })),
    ...assets.flatMap((asset) =>
      asset.statusEvents.map((event) => ({
        id: `act-${event.id}`,
        at: event.at,
        label: `${asset.title} — ${event.code}`,
        detail: event.description,
        assetId: asset.id,
      })),
    ),
  ];
  return items.sort((a, b) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id)).slice(0, 12);
}

export function coverage(assets: IpAsset[], registers: Register[]) {
  const years = assets
    .map((a) => a.filingYear)
    .filter((year): year is number => year !== undefined);
  return {
    fromYear: years.length ? Math.min(...years) : 0,
    toYear: years.length ? Math.max(...years) : 0,
    registers: registers.length,
  };
}

/* ---------- asset explorer ---------- */

export function applyFilters(assets: IpAsset[], f: AssetFilters): IpAsset[] {
  const q = f.q.trim().toLowerCase();
  return assets.filter((a) => {
    if (q) {
      const haystack = [
        a.title,
        a.applicationNumber,
        a.registrationNumber,
        a.publicationNumber,
        a.goodsAndServices,
        a.abstract,
        ...(a.niceClasses ?? []),
        ...(a.cpcClasses ?? []),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    if (f.type !== "all" && a.type !== f.type) return false;
    if (f.status !== "all" && a.statusBucket !== f.status) return false;
    if (f.ownerId !== "all") {
      if (f.ownerId === "unresolved") {
        if (a.recordedOwnerId) return false;
      } else if (a.recordedOwnerId !== f.ownerId) return false;
    }
    if (f.jurisdiction !== "all" && a.jurisdiction !== f.jurisdiction) return false;
    if (f.filingYear !== "all" && String(a.filingYear) !== f.filingYear) return false;
    if (f.classification !== "all") {
      const classes = [...(a.niceClasses ?? []), ...(a.cpcClasses ?? [])];
      if (!classes.includes(f.classification)) return false;
    }
    if (f.assignmentHistory === "with" && a.assignmentIds.length === 0) return false;
    if (f.assignmentHistory === "without" && a.assignmentIds.length > 0) return false;
    if (f.confidence !== "all" && a.confidence !== f.confidence) return false;
    if (f.conflicts === "unresolved" && a.discrepancyIds.length === 0) return false;
    return true;
  });
}

const STATUS_ORDER = ["active", "pending", "inactive", "undetermined"];

/**
 * Chronological order with undated assets last, whichever direction is asked
 * for. An undated record is not "the oldest" — it has no position at all, so it
 * goes to the end rather than anchoring either extreme.
 */
function byFilingDate(a: IpAsset, b: IpAsset, direction: 1 | -1 = 1): number {
  if (!a.filingDate && !b.filingDate) return a.title.localeCompare(b.title);
  if (!a.filingDate) return 1;
  if (!b.filingDate) return -1;
  return direction * a.filingDate.localeCompare(b.filingDate);
}

export function sortAssets(assets: IpAsset[], key: AssetSortKey): IpAsset[] {
  const sorted = [...assets];
  switch (key) {
    case "filed-asc":
      return sorted.sort((a, b) => byFilingDate(a, b));
    case "title-asc":
      return sorted.sort((a, b) => a.title.localeCompare(b.title));
    case "status":
      return sorted.sort(
        (a, b) =>
          STATUS_ORDER.indexOf(a.statusBucket) - STATUS_ORDER.indexOf(b.statusBucket) ||
          a.title.localeCompare(b.title),
      );
    case "type":
      return sorted.sort((a, b) => a.type.localeCompare(b.type) || a.title.localeCompare(b.title));
    case "filed-desc":
    default:
      return sorted.sort((a, b) => byFilingDate(a, b, -1));
  }
}
