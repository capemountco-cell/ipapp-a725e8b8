/**
 * Seeded demo adapter — the only implementation of the integration ports today.
 *
 * It answers from the in-memory dataset in src/domain/demo-data.ts, running the
 * same canonicalization, normalization and quantification pipeline a live
 * adapter would feed. Nothing it returns is live register data; `meta.isDemo`
 * is true and every record carries `isDemo: true` so the UI can say so.
 */
import {
  DEMO_RETRIEVED_AT,
  demoAssignments,
  demoDiscrepancies,
  demoEntities,
  demoFamilies,
  demoOwners,
  demoRegisters,
  demoSourceRecords,
} from "@/domain/demo-data";
import type {
  AssignmentEvent,
  Candidate,
  Confidence,
  Discrepancy,
  Entity,
  IpAsset,
  IpProfile,
  Owner,
  PatentFamily,
  Register,
  SourceRecord,
} from "@/domain/types";
import { canonicalize } from "./canonicalize";
import { normalizeOwnerName } from "./normalize";
import type { AdapterMeta, IpSourceAdapter, RegisterQuery } from "./ports";
import {
  computeMetrics,
  coverage,
  filingTrend,
  jurisdictionFootprint,
  ownerBreakdown,
  recentActivity,
  statusDistribution,
  typeDistribution,
} from "./quantify";
import { getRefreshedAt } from "./store";

export const DEMO_MODE = true;

const meta: AdapterMeta = {
  id: "prop-demo-source",
  label: "Seeded demo dataset",
  isDemo: true,
  registers: demoRegisters,
};

/**
 * The pipeline runs once for the whole seeded dataset. A live adapter would run
 * it per research job against freshly retrieved rows.
 */
const canonical = canonicalize({
  sourceRecords: demoSourceRecords,
  owners: demoOwners,
  assignments: demoAssignments,
});

const allAssets = canonical.assets;
const allAssignments = canonical.assignments;
const allDiscrepancies: Discrepancy[] = [...canonical.derivedDiscrepancies, ...demoDiscrepancies];

/** Entity id -> the entity ids whose records belong in its profile. */
export function entityIdsFor(entityId: string): string[] {
  const entity = demoEntities.find((e) => e.id === entityId);
  return entity?.memberEntityIds.length ? entity.memberEntityIds : [entityId];
}

const scopedAssets = (entityId: string): IpAsset[] => {
  const ids = new Set(entityIdsFor(entityId));
  return allAssets.filter((a) => ids.has(a.entityId));
};

const scopedRecords = (entityId: string): SourceRecord[] => {
  const ids = new Set(entityIdsFor(entityId));
  return demoSourceRecords.filter((r) => ids.has(r.entityId));
};

/** Source rows for this entity that collapsed into an existing canonical asset. */
const dedupedCountFor = (entityId: string): number =>
  scopedRecords(entityId).length - scopedAssets(entityId).length;

/* ---------- entity resolution ---------- */

const normalizeQuery = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

interface Match {
  entity: Entity;
  score: number;
  reason: string;
}

function scoreEntity(entity: Entity, q: string): Match | undefined {
  const candidates: Array<{ value: string; label: string }> = [
    { value: entity.displayName, label: "entity name" },
    { value: entity.canonicalName, label: "canonical name" },
    ...entity.aliases.map((a) => ({ value: a.value, label: `${a.kind} alias` })),
    ...entity.relationships.map((r) => ({ value: r.relatedName, label: "related name on record" })),
  ];

  let best: Match | undefined;
  for (const candidate of candidates) {
    const value = normalizeQuery(candidate.value);
    if (!value) continue;
    let score = 0;
    if (value === q) score = 3;
    else if (value.startsWith(`${q} `) || q.startsWith(`${value} `)) score = 2;
    else if (value.includes(q) || q.includes(value)) score = 1;
    if (score === 0) continue;

    const reason =
      score === 3
        ? `Exact match on ${candidate.label} “${candidate.value}”.`
        : `Partial match on ${candidate.label} “${candidate.value}”.`;
    if (!best || score > best.score) best = { entity, score, reason };
  }
  return best;
}

const strength = (score: number): Confidence =>
  score >= 3 ? "high" : score === 2 ? "medium" : "low";

const entityTypeLabel: Record<Entity["entityType"], string> = {
  company: "Legal entity",
  "brand-ecosystem": "Brand ecosystem",
  "product-line": "Product line",
  person: "Individual",
};

async function resolve(query: string): Promise<Candidate[]> {
  const q = normalizeQuery(query);
  if (!q) return [];

  return demoEntities
    .map((entity) => scoreEntity(entity, q))
    .filter((m): m is Match => !!m)
    .sort(
      (a, b) =>
        b.score - a.score ||
        Number(b.entity.memberEntityIds.length > 0) - Number(a.entity.memberEntityIds.length > 0) ||
        a.entity.displayName.localeCompare(b.entity.displayName),
    )
    .map(({ entity, score, reason }) => {
      const assets = scopedAssets(entity.id);
      const jurisdictions = new Set(assets.map((a) => a.jurisdiction));
      return {
        entityId: entity.id,
        title: entity.displayName,
        entityTypeLabel: entityTypeLabel[entity.entityType],
        jurisdiction: entity.jurisdictionOfFormation ?? "Multiple jurisdictions",
        aliases: entity.aliases.map((a) => a.value),
        summary: entity.summary,
        recordHint: `${assets.length} demo record${assets.length === 1 ? "" : "s"} · ${jurisdictions.size} jurisdiction${jurisdictions.size === 1 ? "" : "s"}`,
        matchStrength: strength(score),
        matchReason: reason,
        kind: entity.memberEntityIds.length ? "ecosystem" : "legal-entity",
      } satisfies Candidate;
    });
}

/* ---------- confidence + discrepancies ---------- */

const scoreAsset = (asset: IpAsset): Confidence => asset.confidence;

const discrepanciesFor = async (assets: IpAsset[]): Promise<Discrepancy[]> => {
  const ids = new Set(assets.map((a) => a.id));
  return allDiscrepancies.filter((d) => d.assetIds.some((id) => ids.has(id)));
};

/* ---------- profile assembly ---------- */

async function profile(entityId: string): Promise<IpProfile | undefined> {
  const entity = demoEntities.find((e) => e.id === entityId);
  if (!entity) return undefined;

  const assets = scopedAssets(entityId);
  const sourceRecords = scopedRecords(entityId);
  const assetIds = new Set(assets.map((a) => a.id));
  const assignments = allAssignments
    .filter((x) => x.assetIds.some((id) => assetIds.has(id)))
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));

  const ownerIds = new Set(
    assets
      .flatMap((a) => [...a.assertedOwnerIds, a.originalOwnerId])
      .filter((id): id is string => !!id),
  );
  const owners = demoOwners.filter((o) => ownerIds.has(o.id));

  const familyIds = new Set(assets.map((a) => a.familyId).filter(Boolean));
  const registerIds = new Set(sourceRecords.map((r) => r.register));
  const registers = demoRegisters.filter((r) => registerIds.has(r.id));

  return {
    entity,
    owners,
    assets,
    sourceRecords,
    assignments,
    families: demoFamilies.filter((f) => familyIds.has(f.id)),
    registers,
    discrepancies: await discrepanciesFor(assets),
    metrics: computeMetrics(assets, {
      sourceRecords: sourceRecords.length,
      deduplicatedRecords: dedupedCountFor(entityId),
    }),
    filingTrend: filingTrend(assets),
    typeDistribution: typeDistribution(assets),
    statusDistribution: statusDistribution(assets),
    jurisdictionFootprint: jurisdictionFootprint(assets),
    ownerBreakdown: ownerBreakdown(assets, owners),
    recentActivity: recentActivity(assets, assignments),
    coverage: coverage(assets, registers),
    lastCheckedAt: getRefreshedAt(entityId) ?? DEMO_RETRIEVED_AT,
    isDemo: true,
  };
}

/* ---------- the adapter ---------- */

export const demoSource: IpSourceAdapter = {
  meta,

  async searchTrademarks(query: RegisterQuery): Promise<SourceRecord[]> {
    return scopedRecords(query.entityId).filter(
      (r) => r.assetType === "trademark" && r.register.startsWith("uspto"),
    );
  },

  async searchPatents(query: RegisterQuery): Promise<SourceRecord[]> {
    return scopedRecords(query.entityId).filter(
      (r) => r.assetType === "patent" && r.register.startsWith("uspto"),
    );
  },

  async searchAssignments(query: RegisterQuery): Promise<AssignmentEvent[]> {
    const ids = new Set(scopedAssets(query.entityId).map((a) => a.id));
    return allAssignments.filter((x) => x.assetIds.some((id) => ids.has(id)));
  },

  async enrich(query: RegisterQuery): Promise<SourceRecord[]> {
    return scopedRecords(query.entityId).filter((r) => !r.register.startsWith("uspto"));
  },

  scoreAsset,
  discrepanciesFor,

  metrics: (assets: IpAsset[]) =>
    computeMetrics(assets, { sourceRecords: assets.length, deduplicatedRecords: 0 }),
  profile,

  async asset(assetId: string): Promise<IpAsset | undefined> {
    return allAssets.find((a) => a.id === assetId);
  },

  entities: {
    resolve,
    async getEntity(entityId: string): Promise<Entity | undefined> {
      return demoEntities.find((e) => e.id === entityId);
    },
    async listEntities(): Promise<Entity[]> {
      return demoEntities;
    },
    async examples() {
      return [
        { query: "Veyra", note: "One brand, several recorded owners" },
        { query: "Halcyon", note: "Two unrelated companies share the name" },
        { query: "Lumenflow", note: "Product name with an ownership conflict" },
        { query: "Paperkite", note: "Discontinued line — all records inactive" },
      ];
    },
  },

  owners: {
    normalize: normalizeOwnerName,
    async resolveOwners(keys: string[]): Promise<Owner[]> {
      const wanted = new Set(keys);
      return demoOwners.filter((o) => wanted.has(o.normalizedKey));
    },
    async listOwners(): Promise<Owner[]> {
      return demoOwners;
    },
  },

  listRegisters(): Register[] {
    return demoRegisters;
  },

  async listSourceRecords(entityId: string): Promise<SourceRecord[]> {
    return scopedRecords(entityId);
  },
};

/**
 * Similar-mark lookup for the registration flow.
 *
 * A crude string overlap over the seeded trademark records. It is NOT a
 * clearance search and does not assess likelihood of confusion.
 */
export async function searchSimilarMarks(query: string): Promise<IpAsset[]> {
  const q = normalizeQuery(query);
  if (q.length < 2) return [];
  return allAssets
    .filter((a) => a.type === "trademark")
    .filter((a) => {
      const title = normalizeQuery(a.title);
      return title.includes(q) || q.includes(title);
    })
    .slice(0, 6);
}

/* ---------- synchronous lookups used by pure, non-fetching call sites ---------- */

export const getRegister = (id: Register["id"]): Register | undefined =>
  demoRegisters.find((r) => r.id === id);

export const getOwner = (id: string): Owner | undefined => demoOwners.find((o) => o.id === id);

export const getFamily = (id: string): PatentFamily | undefined =>
  demoFamilies.find((f) => f.id === id);

export const getSourceRecord = (id: string): SourceRecord | undefined =>
  demoSourceRecords.find((r) => r.id === id);

export const getAssignment = (id: string): AssignmentEvent | undefined =>
  allAssignments.find((a) => a.id === id);

export const getAsset = (id: string): IpAsset | undefined => allAssets.find((a) => a.id === id);

export const getDiscrepancy = (id: string): Discrepancy | undefined =>
  allDiscrepancies.find((d) => d.id === id);

export const getEntitySync = (id: string): Entity | undefined =>
  demoEntities.find((e) => e.id === id);

/** Exposed for tests and for the research screen's step summaries. */
export const demoCanonical = canonical;
