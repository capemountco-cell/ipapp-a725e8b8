/**
 * Test profiles assembled from responses captured off the live registers.
 *
 * These replace the seeded demo adapter the offline tests used to run against.
 * The trade is a good one: the reconciliation invariants are now asserted over
 * the shapes the registers actually produce — a PCT application with neither a
 * patent nor a publication number, a mark with no filing date, a status code
 * outside the mapped table — rather than over data written to satisfy them.
 *
 * Fixtures are real records, so `isDemo` is false throughout. Nothing here is
 * seeded; it is a snapshot, which is why it never reaches the app.
 */
import type { AssignmentEvent, IpAsset, IpProfile, Owner, SourceRecord } from "@/domain/types";
import { summarizeProvenance } from "@/domain/types";
import { canonicalize } from "../../canonicalize";
import { normalizeOwnerName } from "../../normalize";
import {
  computeMetrics,
  coverage,
  filingTrend,
  jurisdictionFootprint,
  ownerBreakdown,
  recentActivity,
  statusDistribution,
  typeDistribution,
} from "../../quantify";
import assignmentFixture from "./uspto-patent-assignment.json";
import patentFixture from "./uspto-patent-search.json";
import tmFixture from "./tm-vendor-owner.json";
import type { OdpAssignmentResponse, OdpSearchResponse } from "../uspto-patents";
import { toAssignmentEvents, toSourceRecords } from "../uspto-patents";
import type { VendorSearchResponse } from "../tm-vendor";
import { toTrademarkRecords } from "../tm-vendor";

export const FIXTURE_ENTITY = "usp:halcyon tech";
export const FIXTURE_OWNER_KEY = normalizeOwnerName("Halcyon Tech, Inc.");
export const FIXTURE_RETRIEVED = "2026-08-20T10:00:00.000Z";

/** Patent source records, as the live adapter would produce them. */
export const fixturePatentRecords: SourceRecord[] = toSourceRecords(
  patentFixture as OdpSearchResponse,
  FIXTURE_ENTITY,
  FIXTURE_RETRIEVED,
).records;

/** Trademark source records for the same company. */
export const fixtureTrademarkRecords: SourceRecord[] = toTrademarkRecords(
  tmFixture as VendorSearchResponse,
  {
    entityId: FIXTURE_ENTITY,
    ownerKey: FIXTURE_OWNER_KEY,
    retrievedAt: FIXTURE_RETRIEVED,
  },
).records;

/** Both registers together — the shape a real profile has. */
export const fixtureSourceRecords: SourceRecord[] = [
  ...fixturePatentRecords,
  ...fixtureTrademarkRecords,
];

export const fixtureAssignments: AssignmentEvent[] = toAssignmentEvents(
  fixturePatentRecords[0]?.applicationNumber ?? "00000000",
  assignmentFixture as OdpAssignmentResponse,
);

/** Owners derived the way the live adapter derives them. */
export function fixtureOwners(records: SourceRecord[] = fixtureSourceRecords): Owner[] {
  const byKey = new Map<string, Owner>();
  for (const record of records) {
    const key = normalizeOwnerName(record.nativeOwnerName);
    if (!key) continue;
    const existing = byKey.get(key);
    if (existing) {
      if (
        !existing.aliases.includes(record.nativeOwnerName) &&
        existing.name !== record.nativeOwnerName
      ) {
        existing.aliases.push(record.nativeOwnerName);
      }
    } else {
      byKey.set(key, {
        id: `own-${key.replace(/\s+/g, "-")}`,
        name: record.nativeOwnerName,
        normalizedKey: key,
        aliases: [],
      });
    }
  }
  return [...byKey.values()];
}

/**
 * A complete profile, built through the same pipeline the server uses, so a
 * reconciliation assertion here proves the real path holds.
 */
export function fixtureProfile(
  records: SourceRecord[] = fixtureSourceRecords,
  assignments: AssignmentEvent[] = fixtureAssignments,
): IpProfile {
  const owners = fixtureOwners(records);
  const canonical = canonicalize({ sourceRecords: records, owners, assignments });
  const assets: IpAsset[] = canonical.assets;
  const resolved = canonical.assignments.filter((a) => a.assetIds.length > 0);
  const provenance = summarizeProvenance(records);
  const displayName = owners[0]?.name ?? "Halcyon Tech, Inc.";

  return {
    entity: {
      id: FIXTURE_ENTITY,
      displayName,
      canonicalName: displayName,
      entityType: "company",
      jurisdictionOfFormation: "United States",
      aliases: owners
        .flatMap((o) => [o.name, ...o.aliases])
        .filter((v, i, all) => all.indexOf(v) === i && v !== displayName)
        .map((value) => ({ value, kind: "legal" as const })),
      relationships: [],
      summary: "",
      ownerIds: owners.map((o) => o.id),
      memberEntityIds: [],
    },
    owners,
    assets,
    sourceRecords: records,
    assignments: resolved,
    families: [],
    registers: [],
    discrepancies: canonical.derivedDiscrepancies,
    metrics: computeMetrics(assets, {
      sourceRecords: records.length,
      deduplicatedRecords: canonical.deduplicatedRecords,
    }),
    filingTrend: filingTrend(assets),
    typeDistribution: typeDistribution(assets),
    statusDistribution: statusDistribution(assets),
    jurisdictionFootprint: jurisdictionFootprint(assets),
    ownerBreakdown: ownerBreakdown(assets, owners),
    recentActivity: recentActivity(assets, resolved),
    coverage: coverage(assets, []),
    lastCheckedAt: FIXTURE_RETRIEVED,
    provenance,
    uncheckedAssetTypes: [],
    isDemo: provenance.mode === "demo",
  };
}
