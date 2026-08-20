/**
 * Register adapters.
 *
 * Each function below is the seam where a live integration replaces demo data:
 *   trademarkRegister  -> USPTO TSDR / trademark search API
 *   patentRegister     -> USPTO Patent Center / PatentsView
 *   assignmentRegister -> USPTO Assignment API
 *   wipoEnrichment     -> WIPO Global Brand DB / EUIPO
 * The normalized return types never change.
 */
import {
  demoAssets,
  demoAssignments,
  demoDiscrepancies,
  demoEntities,
  demoFamilies,
  demoFindings,
  demoOwners,
  demoSources,
  ecosystemMembers,
} from "@/domain/demo-data";
import type { AssignmentEvent, Discrepancy, Entity, Finding, IpAsset, Owner, PatentFamily, Source } from "@/domain/types";

export const DEMO_MODE = true;

export const entityIdsFor = (entityId: string): string[] => ecosystemMembers[entityId] ?? [entityId];

export const getEntity = (entityId: string): Entity | undefined => demoEntities.find((e) => e.id === entityId);

export const listEntities = (): Entity[] => demoEntities;

const scoped = (entityId: string) => {
  const ids = entityIdsFor(entityId);
  return demoAssets.filter((a) => ids.includes(a.entityId));
};

export const trademarkRegister = {
  search(entityId: string): IpAsset[] {
    return scoped(entityId).filter((a) => a.type === "trademark");
  },
};

export const patentRegister = {
  search(entityId: string): IpAsset[] {
    return scoped(entityId).filter((a) => a.type === "patent");
  },
  families(entityId: string): PatentFamily[] {
    const ids = new Set(scoped(entityId).map((a) => a.familyId).filter(Boolean));
    return demoFamilies.filter((f) => ids.has(f.id));
  },
};

export const assignmentRegister = {
  forAssets(assets: IpAsset[]): AssignmentEvent[] {
    const ids = new Set(assets.flatMap((a) => a.assignmentIds));
    return demoAssignments.filter((x) => ids.has(x.id)).sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
  },
  byId(id: string) {
    return demoAssignments.find((a) => a.id === id);
  },
};

export const wipoEnrichment = {
  internationalCount(entityId: string) {
    return scoped(entityId).filter((a) => a.jurisdiction !== "United States").length;
  },
};

export const ownerDirectory = {
  byId(id: string): Owner | undefined {
    return demoOwners.find((o) => o.id === id);
  },
  forAssets(assets: IpAsset[]): Owner[] {
    const ids = new Set(assets.flatMap((a) => [a.recordedOwnerId, a.originalOwnerId]));
    return demoOwners.filter((o) => ids.has(o.id));
  },
};

export const sourceRegistry = {
  byIds(ids: string[]): Source[] {
    return demoSources.filter((s) => ids.includes(s.id));
  },
  all: demoSources,
};

export const discrepancyRegistry = {
  byIds(ids: string[]): Discrepancy[] {
    return demoDiscrepancies.filter((d) => ids.includes(d.id));
  },
};

export const findingsService = {
  forAssets(assets: IpAsset[]): Finding[] {
    const ids = new Set(assets.map((a) => a.id));
    return demoFindings.filter((f) => f.assetIds.some((id) => ids.has(id)));
  },
};

export const assetService = {
  byId(id: string): IpAsset | undefined {
    return demoAssets.find((a) => a.id === id);
  },
  forEntity(entityId: string): IpAsset[] {
    return scoped(entityId);
  },
};
