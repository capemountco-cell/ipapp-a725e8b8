/**
 * Assembles a full IpProfile from live USPTO patent and trademark data.
 *
 * Live rows go through exactly the same canonicalization, normalization and
 * quantification, so every reconciliation invariant holds for both registers.
 *
 * Both registers are searched independently, so a company may hold only
 * patents, only trademarks, or both. A source that could not be reached is
 * reported as unchecked rather than counted as zero — the two are not the same
 * claim, and only one of them is true.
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
import { collapseRepeatedName } from "../display";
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
  TRADEMARK_LIMITS,
  fetchTrademarkPortfolio,
  resolveTrademarkOwners,
} from "./markbase.server";
import type { TrademarkPortfolio } from "./markbase.server";
import {
  fetchApplicantPortfolio,
  fetchAssignments,
  resolveApplicants,
} from "./uspto-patents.server";
import { mergeOwnerGroups, toLiveCandidates } from "./live-candidates";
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
/** States what the entity actually holds, without implying a register we skipped. */
function liveEntitySummary(patents: number, trademarks: number): string {
  const parts: string[] = [];
  if (patents) {
    parts.push(`applicant on ${patents} US patent application${patents === 1 ? "" : "s"}`);
  }
  if (trademarks) {
    parts.push(`owner of ${trademarks} US trademark record${trademarks === 1 ? "" : "s"}`);
  }
  return parts.length ? `Recorded as ${parts.join(" and ")}.` : "No US register records retrieved.";
}

function coverageNotes(input: {
  patentsSearched: boolean;
  truncated: boolean;
  totalAvailable: number;
  retrieved: number;
  skipped: number;
  assignmentsUnchecked: number;
  trademarks: TrademarkPortfolio | undefined;
}): Discrepancy[] {
  const notes: Discrepancy[] = [];
  const tm = input.trademarks;

  if (!input.patentsSearched) {
    notes.push({
      id: "live-coverage-patents",
      kind: "coverage",
      severity: "warning",
      summary: "Patents were not searched",
      detail:
        "The USPTO patent search could not be reached, so this profile covers trademarks only. A patent count of zero here means not checked, not none.",
      assetIds: [],
    });
  }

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
      /*
        TWO SENTENCES CAME OUT OF THIS NOTE AND BOTH HAD TO.

        It said "Each mark links to TSDR, where it can be verified by serial
        number" — which pointed a reader off Bird (§ Where a reader is never
        sent) AND had been FALSE since the record sheet shipped: a mark opens
        `/mark/{serial}` here. A sentence that advertises leaving is bad; one
        that advertises leaving for somewhere the product no longer goes is a
        claim a reader can catch Bird out on.

        It also opened by explaining which API USPTO does and does not publish,
        which is § What a reader is never told — they cannot act on any of it.

        What survives is the only part they CAN act on: the count is a floor.
      */
      summary: "This trademark count is a floor",
      detail:
        "It is what this search returned, not everything the register holds. Every mark here opens its own record, with the serial USPTO filed it under.",
      assetIds: [],
    });

    if (tm.otherOwners > 0) {
      notes.push({
        id: "live-coverage-trademark-owners",
        kind: "coverage",
        severity: "info",
        summary: "Marks held by similarly-named companies excluded",
        detail: `The index matches owner names as substrings, so ${tm.otherOwners} other owner${tm.otherOwners === 1 ? "" : "s"} matched this search and ${tm.otherOwners === 1 ? "was" : "were"} excluded: ${tm.otherOwnerNames.join(", ")}. Bird never combines unrelated entities.`,
        assetIds: [],
      });
    }

    if (tm.unresolvedStatuses > 0) {
      notes.push({
        id: "live-coverage-trademark-status",
        kind: "coverage",
        severity: "info",
        summary: "Some trademark statuses could not be resolved",
        detail: `${tm.unresolvedStatuses} mark${tm.unresolvedStatuses === 1 ? "" : "s"} carry a USPTO status code Bird does not recognise. ${tm.unresolvedStatuses === 1 ? "It is" : "They are"} counted as status undetermined rather than assumed inactive — an unrecognised code says nothing about whether the right is alive.`,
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

/**
 * Candidates from every live register, merged onto one entity per owner key.
 *
 * Each register is searched independently so one being down narrows the result
 * rather than emptying it. A company in both registers becomes ONE candidate
 * carrying both counts.
 */
export async function resolveLiveCandidates(query: string): Promise<Candidate[]> {
  const [patents, trademarks] = await Promise.all([
    resolveApplicants(query).catch((error: unknown) => {
      console.error("patent applicant resolution failed", error);
      return [];
    }),
    resolveTrademarkOwners(query).catch((error: unknown) => {
      console.error("trademark owner resolution failed", error);
      return [];
    }),
  ]);

  return toLiveCandidates(mergeOwnerGroups(patents, trademarks), query);
}

/** Builds a complete profile for a live applicant entity. */
export async function buildLiveProfile(entityId: string): Promise<IpProfile | undefined> {
  if (!isLiveEntityId(entityId)) return undefined;

  const retrievedAt = new Date().toISOString();
  const ownerKey = applicantKeyFromEntityId(entityId);

  // Both registers are searched from the entity key, in parallel and
  // independently: a company may hold only patents, only trademarks, or both,
  // and a failure on one side must degrade the profile rather than fail it.
  const [portfolio, trademarks] = await Promise.all([
    fetchApplicantPortfolio(entityId, retrievedAt).catch((error: unknown) => {
      console.error("patent search failed", error);
      return undefined;
    }),
    fetchTrademarkPortfolio({ entityId, ownerKey, retrievedAt }).catch((error: unknown) => {
      console.error("trademark index search failed", error);
      return undefined;
    }),
  ]);

  const sourceRecords = [...(portfolio?.records ?? []), ...(trademarks?.records ?? [])];
  if (sourceRecords.length === 0) return undefined;

  // Assignments are a patent-side lookup; there are none to make without them.
  const { assignments: fetched, unchecked } = portfolio?.records.length
    ? await fetchAssignments(portfolio.records)
    : { assignments: [], unchecked: 0 };

  const owners = deriveOwners(sourceRecords);
  const applicantName = owners[0]?.name ?? ownerKey;

  const canonical = canonicalize({
    sourceRecords,
    owners,
    assignments: fetched,
  });

  const assets = canonical.assets;
  const assignments: AssignmentEvent[] = canonical.assignments
    .filter((a) => a.assetIds.length > 0)
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));

  /*
    The register sometimes publishes the applicant's name twice — "APPLE INC.
    APPLE INC." — and prop printed it verbatim on the back link, the button and
    the header. The source-native string stays on the owner (invariant 6); only
    what a reader sees is collapsed. See § display.ts.
  */
  const displayName = collapseRepeatedName(applicantName);
  const entity: Entity = {
    id: entityId,
    displayName,
    canonicalName: displayName,
    entityType: "company",
    jurisdictionOfFormation: "United States",
    aliases: owners
      .flatMap((o) => [o.name, ...o.aliases])
      /*
        Collapsed BEFORE de-duplication, or the doubled spelling survives as an
        alias and the header prints "APPLE INC." above "APPLE INC. APPLE INC."
        — the same repetition one line further down.
      */
      .map(collapseRepeatedName)
      .filter((value, index, all) => all.indexOf(value) === index && value !== displayName)
      .map((value) => ({ value, kind: "legal" as const })),
    relationships: [],
    summary: liveEntitySummary(portfolio?.totalAvailable ?? 0, trademarks?.records.length ?? 0),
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
        patentsSearched: !!portfolio,
        truncated: portfolio?.truncated ?? false,
        totalAvailable: portfolio?.totalAvailable ?? 0,
        retrieved: portfolio?.records.length ?? 0,
        skipped: portfolio?.skipped ?? 0,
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
    uncheckedAssetTypes: [
      ...(trademarks ? [] : (["trademark"] as const)),
      ...(portfolio ? [] : (["patent"] as const)),
    ],
    isDemo: provenance.mode === "demo",
  };
}
