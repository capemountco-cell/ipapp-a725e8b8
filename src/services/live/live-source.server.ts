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
import { TRADEMARK_LIMITS, fetchTrademarkPortfolio } from "./tm-vendor.server";
import type { TrademarkPortfolio } from "./tm-vendor.server";
import {
  fetchApplicantPortfolio,
  fetchAssignments,
  resolveApplicants,
} from "./uspto-patents.server";
import { applicantKeyFromEntityId, isLiveEntityId } from "./uspto-patents";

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
  {
    id: "uspto-tsdr",
    label: "USPTO Trademark Register",
    authority: "United States Patent and Trademark Office",
    searchUrl: "https://tsdr.uspto.gov/",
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
  trademarks: TrademarkPortfolio | undefined;
}): Discrepancy[] {
  const notes: Discrepancy[] = [];
  const tm = input.trademarks;

  if (!tm) {
    notes.push({
      id: "live-coverage-trademarks",
      kind: "coverage",
      severity: "warning",
      summary: "Trademarks were not searched",
      detail:
        "The trademark index could not be reached, so this profile covers US patent applications only. A trademark count of zero here means not checked, not none.",
      // Portfolio-level: these describe the whole retrieval, not one record.
      assetIds: [],
    });
  } else {
    notes.push({
      id: "live-coverage-trademark-source",
      kind: "coverage",
      severity: "info",
      summary: "Trademarks found through a third-party index",
      detail:
        "USPTO publishes no API that lists a company's marks from an owner name, so trademark discovery runs against a third-party index of the USPTO register rather than the register's own search. Each mark links to TSDR, where it can be verified by serial number. Completeness depends on that index, so the trademark count is a floor rather than a guaranteed total.",
      assetIds: [],
    });

    if (tm.otherOwners > 0) {
      notes.push({
        id: "live-coverage-trademark-owners",
        kind: "coverage",
        severity: "info",
        summary: "Marks held by similarly-named companies excluded",
        detail: `The index matches owner names as substrings, so ${tm.otherOwners} other owner${tm.otherOwners === 1 ? "" : "s"} matched this search and ${tm.otherOwners === 1 ? "was" : "were"} excluded: ${tm.otherOwnerNames.join(", ")}. prop never combines unrelated entities.`,
        assetIds: [],
      });
    }

    if (tm.unresolvedStatuses > 0) {
      notes.push({
        id: "live-coverage-trademark-status",
        kind: "coverage",
        severity: "info",
        summary: "Some trademark statuses could not be resolved",
        detail: `${tm.unresolvedStatuses} mark${tm.unresolvedStatuses === 1 ? "" : "s"} carry a USPTO status code prop does not recognise. ${tm.unresolvedStatuses === 1 ? "It is" : "They are"} counted as status undetermined rather than assumed inactive — an unrecognised code says nothing about whether the right is alive.`,
        assetIds: [],
      });
    }

    if (tm.truncated) {
      notes.push({
        id: "live-coverage-trademark-truncated",
        kind: "coverage",
        severity: "warning",
        summary: "Trademark list truncated",
        detail: `The index reports ${tm.totalMatched} marks for this owner name; the first ${TRADEMARK_LIMITS.marks} were retrieved. Totals describe the retrieved set only.`,
        assetIds: [],
      });
    }

    notes.push({
      id: "live-coverage-trademark-dates",
      kind: "coverage",
      severity: "info",
      summary: "Trademark filing dates unavailable",
      detail:
        "The trademark index publishes a status date but no filing date, so marks are absent from the filing-activity timeline and reduce field completeness. A filing date is never derived from a serial number.",
      assetIds: [],
    });
  }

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
      summary: "Incomplete patent rows excluded",
      detail: `${input.skipped} patent row${input.skipped === 1 ? "" : "s"} lacked an application number, title, applicant or filing date and ${input.skipped === 1 ? "was" : "were"} excluded rather than counted with guessed values.`,
      // Portfolio-level: these describe the whole retrieval, not one record.
      assetIds: [],
    });
  }

  if (tm && tm.skipped > 0) {
    notes.push({
      id: "live-coverage-trademark-skipped",
      kind: "coverage",
      severity: "info",
      summary: "Incomplete trademark rows excluded",
      detail: `${tm.skipped} trademark row${tm.skipped === 1 ? "" : "s"} lacked a serial number, mark text or owner name and ${tm.skipped === 1 ? "was" : "were"} excluded rather than counted with guessed values.`,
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

  const patentOwners = deriveOwners(portfolio.records);
  const applicantName = patentOwners[0]?.name ?? applicantKeyFromEntityId(entityId);
  const ownerKey = normalizeOwnerName(applicantName);

  // Trademarks come from a different source than patents, so a failure there
  // must degrade the profile rather than fail it — a missing trademark search
  // is reported as unchecked, which is exactly what it is.
  const [assignmentResult, trademarks] = await Promise.all([
    fetchAssignments(portfolio.records),
    fetchTrademarkPortfolio({ entityId, displayName: applicantName, ownerKey, retrievedAt }).catch(
      (error: unknown) => {
        console.error("trademark index search failed", error);
        return undefined;
      },
    ),
  ]);

  const { assignments: fetched, unchecked } = assignmentResult;
  const sourceRecords = [...portfolio.records, ...(trademarks?.records ?? [])];
  const owners = deriveOwners(sourceRecords);

  const canonical = canonicalize({
    sourceRecords,
    owners,
    assignments: fetched,
  });

  const assets = canonical.assets;
  const assignments: AssignmentEvent[] = canonical.assignments
    .filter((a) => a.assetIds.length > 0)
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));

  const displayName = applicantName;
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
    summary: trademarks?.records.length
      ? `Recorded as applicant on ${portfolio.totalAvailable} US patent application${portfolio.totalAvailable === 1 ? "" : "s"} and as owner of ${trademarks.records.length} US trademark record${trademarks.records.length === 1 ? "" : "s"}.`
      : `Recorded as applicant on ${portfolio.totalAvailable} US patent application${portfolio.totalAvailable === 1 ? "" : "s"}.`,
    ownerIds: owners.map((o) => o.id),
    memberEntityIds: [],
  };

  const provenance = summarizeProvenance(sourceRecords);
  const registerIds = new Set<Register["id"]>(sourceRecords.map((r) => r.register));
  if (assignments.length) registerIds.add("uspto-assignments");
  const registers = LIVE_REGISTERS.filter((r) => registerIds.has(r.id));

  return {
    entity,
    owners,
    assets,
    sourceRecords,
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
        trademarks,
      }),
    ],
    metrics: computeMetrics(assets, {
      sourceRecords: sourceRecords.length,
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
    // Only when the trademark search genuinely did not run. With it working,
    // a zero is a real zero and must be shown as one.
    uncheckedAssetTypes: trademarks ? [] : ["trademark"],
    isDemo: provenance.mode === "demo",
  };
}
