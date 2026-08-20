/**
 * Assembles a full IpProfile from live USPTO patent data.
 *
 * Live rows go through exactly the same canonicalization, normalization and
 * quantification as the seeded ones — there is no live-only counting path — so
 * every invariant and reconciliation the demo data satisfies holds here too.
 *
 * What it deliberately does NOT do: invent trademark coverage. USPTO publishes
 * no owner-name trademark search, so a live profile contains patents only and
 * says so, rather than quietly reporting zero trademarks as though the register
 * had been checked and come back empty.
 */
import type {
  AssignmentEvent,
  Candidate,
  Discrepancy,
  Entity,
  IpProfile,
  Owner,
  Register,
  SourceRecord,
} from "@/domain/types";
import { summarizeProvenance } from "@/domain/types";
import { canonicalize } from "../canonicalize";
import { normalizeOwnerName } from "../normalize";
import {
  computeMetrics,
  coverage,
  filingTrend,
  jurisdictionFootprint,
  ownerBreakdown,
  recentActivity,
  statusDistribution,
  typeDistribution,
} from "../quantify";
import {
  fetchApplicantPortfolio,
  fetchAssignments,
  resolveApplicants,
} from "./uspto-patents.server";
import { UNCHECKED_ASSET_TYPES, applicantKeyFromEntityId, isLiveEntityId } from "./uspto-patents";

const LIVE_REGISTERS: Register[] = [
  {
    id: "uspto-patent-center",
    label: "USPTO Open Data Portal",
    authority: "United States Patent and Trademark Office",
    searchUrl: "https://patentcenter.uspto.gov/",
  },
  {
    id: "uspto-assignments",
    label: "USPTO Assignment Search",
    authority: "United States Patent and Trademark Office",
    searchUrl: "https://assignment.uspto.gov/",
  },
];

/** Owners are derived from the applicant strings the register actually used. */
function deriveOwners(records: SourceRecord[]): Owner[] {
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
 * Coverage limits stated as discrepancies so they appear in the product rather
 * than only in documentation. These are facts about what was NOT checked; the
 * user needs them to read the numbers correctly.
 */
function coverageNotes(input: {
  truncated: boolean;
  totalAvailable: number;
  retrieved: number;
  skipped: number;
  assignmentsUnchecked: number;
}): Discrepancy[] {
  const notes: Discrepancy[] = [];

  notes.push({
    id: "live-coverage-trademarks",
    kind: "coverage",
    severity: "warning",
    summary: "Trademarks were not searched",
    detail:
      "USPTO publishes no API that lists a company's trademarks from an owner name, so this profile covers US patent applications only. A trademark count of zero here means not checked, not none.",
    // Portfolio-level: these describe the whole retrieval, not one record.
    assetIds: [],
  });

  if (input.truncated) {
    notes.push({
      id: "live-coverage-truncated",
      kind: "coverage",
      severity: "warning",
      summary: "Portfolio truncated",
      detail: `The register reports ${input.totalAvailable} applications for this applicant; ${input.retrieved} were retrieved. Totals below describe the retrieved set only.`,
      // Portfolio-level: these describe the whole retrieval, not one record.
      assetIds: [],
    });
  }

  if (input.skipped > 0) {
    notes.push({
      id: "live-coverage-skipped",
      kind: "coverage",
      severity: "info",
      summary: "Incomplete rows excluded",
      detail: `${input.skipped} register row${input.skipped === 1 ? "" : "s"} lacked an application number, title, applicant or filing date and were excluded rather than counted with guessed values.`,
      // Portfolio-level: these describe the whole retrieval, not one record.
      assetIds: [],
    });
  }

  if (input.assignmentsUnchecked > 0) {
    notes.push({
      id: "live-coverage-assignments",
      kind: "coverage",
      severity: "info",
      summary: "Chain of title partially checked",
      detail: `Assignments are retrievable one application at a time, so ${input.assignmentsUnchecked} of the retrieved applications were not checked for recorded conveyances. The assignment count is a floor, not a total.`,
      // Portfolio-level: these describe the whole retrieval, not one record.
      assetIds: [],
    });
  }

  return notes;
}

export async function resolveLiveCandidates(query: string): Promise<Candidate[]> {
  return resolveApplicants(query);
}

/** Builds a complete profile for a live applicant entity. */
export async function buildLiveProfile(entityId: string): Promise<IpProfile | undefined> {
  if (!isLiveEntityId(entityId)) return undefined;

  const retrievedAt = new Date().toISOString();
  const portfolio = await fetchApplicantPortfolio(entityId, retrievedAt);
  if (portfolio.records.length === 0) return undefined;

  const owners = deriveOwners(portfolio.records);
  const { assignments: fetched, unchecked } = await fetchAssignments(portfolio.records);

  const canonical = canonicalize({
    sourceRecords: portfolio.records,
    owners,
    assignments: fetched,
  });

  const assets = canonical.assets;
  const assignments: AssignmentEvent[] = canonical.assignments
    .filter((a) => a.assetIds.length > 0)
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));

  const displayName = owners[0]?.name ?? applicantKeyFromEntityId(entityId);
  const entity: Entity = {
    id: entityId,
    displayName,
    canonicalName: displayName,
    entityType: "company",
    jurisdictionOfFormation: "United States",
    aliases: owners
      .flatMap((o) => [o.name, ...o.aliases])
      .filter((value, index, all) => all.indexOf(value) === index && value !== displayName)
      .map((value) => ({ value, kind: "legal" as const })),
    relationships: [],
    summary: `Recorded as applicant on ${portfolio.totalAvailable} US patent application${portfolio.totalAvailable === 1 ? "" : "s"}.`,
    ownerIds: owners.map((o) => o.id),
    memberEntityIds: [],
  };

  const provenance = summarizeProvenance(portfolio.records);
  const registerIds = new Set<Register["id"]>(portfolio.records.map((r) => r.register));
  if (assignments.length) registerIds.add("uspto-assignments");
  const registers = LIVE_REGISTERS.filter((r) => registerIds.has(r.id));

  return {
    entity,
    owners,
    assets,
    sourceRecords: portfolio.records,
    assignments,
    families: [],
    registers,
    discrepancies: [
      ...canonical.derivedDiscrepancies,
      ...coverageNotes({
        truncated: portfolio.truncated,
        totalAvailable: portfolio.totalAvailable,
        retrieved: portfolio.records.length,
        skipped: portfolio.skipped,
        assignmentsUnchecked: unchecked,
      }),
    ],
    metrics: computeMetrics(assets, {
      sourceRecords: portfolio.records.length,
      deduplicatedRecords: canonical.deduplicatedRecords,
    }),
    filingTrend: filingTrend(assets),
    typeDistribution: typeDistribution(assets),
    statusDistribution: statusDistribution(assets),
    jurisdictionFootprint: jurisdictionFootprint(assets),
    ownerBreakdown: ownerBreakdown(assets, owners),
    recentActivity: recentActivity(assets, assignments),
    coverage: coverage(assets, registers),
    lastCheckedAt: retrievedAt,
    provenance,
    // Without this the profile would headline "Trademarks 0" for a register
    // that was never searched.
    uncheckedAssetTypes: UNCHECKED_ASSET_TYPES,
    isDemo: provenance.mode === "demo",
  };
}
