/**
 * Canonicalization — source records in, canonical assets out.
 *
 * Counting principles implemented here (see CLAUDE.md):
 *  1. One canonical asset represents one jurisdictional application or right.
 *  2. Duplicate source records collapse on asset type + normalized jurisdiction
 *     + authoritative registration / publication / application identifier.
 *  3. Every contributing source record is preserved as provenance.
 *  4. Related international counterparts and patent-family members are LINKED,
 *     never collapsed, so headline counts stay honest.
 *
 * This module is pure: same input, same output. It performs no I/O.
 */
import type {
  AssignmentEvent,
  Confidence,
  Discrepancy,
  IpAsset,
  Owner,
  SourceRecord,
  StatusEvent,
} from "@/domain/types";
import { milestoneSummary } from "./milestone-summary";
import {
  bucketForStatus,
  dedupKey,
  normalizeIdentifier,
  normalizeJurisdiction,
  normalizeOwnerName,
  resolveStatus,
} from "./normalize";

export interface CanonicalizeInput {
  sourceRecords: SourceRecord[];
  owners: Owner[];
  assignments: AssignmentEvent[];
}

export interface CanonicalizeResult {
  assets: IpAsset[];
  /** Assignments with their `assetIds` resolved from register identifiers. */
  assignments: AssignmentEvent[];
  /** Discrepancies derived from the records themselves, not hand-authored. */
  derivedDiscrepancies: Discrepancy[];
  /** Count of source rows that collapsed into an already-seen canonical asset. */
  deduplicatedRecords: number;
}

/** Register weighting used when sources disagree on a value. */
const REGISTER_RANK: Record<SourceRecord["register"], number> = {
  "uspto-tsdr": 5,
  "uspto-patent-center": 5,
  "euipo-esearch": 4,
  "ipo-uk": 4,
  "wipo-brand-db": 3,
  "uspto-assignments": 2,
};

const byRegisterRank = (a: SourceRecord, b: SourceRecord) =>
  REGISTER_RANK[b.register] - REGISTER_RANK[a.register];

/**
 * Confidence is a transparent function of the record set — never a subjective
 * judgement:
 *   high   — corroborated by 2+ registers, one owner, an issued identifier
 *   low    — single low-rank source, or sources disagree on the owner
 *   medium — everything else
 */
function scoreConfidence(records: SourceRecord[], ownerKeys: string[]): Confidence {
  if (ownerKeys.length > 1) return "low";
  const registers = new Set(records.map((r) => r.register));
  const issued = records.some((r) => r.registrationNumber || r.publicationNumber);
  if (registers.size >= 2 && issued) return "high";
  const topRank = Math.max(...records.map((r) => REGISTER_RANK[r.register]));
  if (topRank <= 3) return "low";
  return "medium";
}

/**
 * Dated register events only.
 *
 * A "status as reported at retrieval" is a snapshot, not an event, so it is
 * deliberately NOT synthesized here — it would carry the retrieval date and
 * swamp every real filing and grant in the activity feed. The per-register
 * native status is surfaced on `IpAsset.nativeStatuses` instead.
 *
 * Events are keyed by date + code so two registers reporting the same filing
 * produce one entry rather than a duplicate pair.
 */
function statusEventsFor(records: SourceRecord[]): StatusEvent[] {
  const events = new Map<string, StatusEvent>();
  const add = (event: StatusEvent) => events.set(`${event.at}|${event.code}`, event);

  for (const record of records) {
    // A filing event with no date cannot be placed on a timeline; the record's
    // absent filing date is already reported by the completeness metric.
    if (record.filingDate) {
      add({
        id: `${record.id}-filed`,
        at: record.filingDate,
        code: "APPLICATION FILED",
        description: `Application entered the ${normalizeJurisdiction(record.nativeJurisdiction)} register.`,
      });
    }

    if (record.registrationDate) {
      add({
        id: `${record.id}-issued`,
        at: record.registrationDate,
        code: record.assetType === "patent" ? "PATENT GRANTED" : "REGISTERED",
        description:
          record.assetType === "patent"
            ? "Patent issued by the examining authority."
            : "Mark entered on the register.",
        // Not inferred from the wording — this event is synthesized from a
        // registration date, which is the register stating the right issued.
        resolvedStatus: record.assetType === "patent" ? "granted" : "registered",
      });
    }

    // A terminal outcome is a real event, but only when the source dates it.
    if (record.statusChangedOn) {
      add({
        id: `${record.id}-status-change`,
        at: record.statusChangedOn,
        code: record.nativeStatus,
        /*
          WHAT HAPPENED, NOT WHICH SYSTEM SAID SO. This was
          `Status change recorded by ${record.register}.` — identical on every
          event, so a timeline of five milestones stated five dates and
          explained none of them, and what it did say named the register id
          Bird retrieved from rather than anything about the mark. Authored and
          cited per status code; see `milestone-summary.ts`.
        */
        description: milestoneSummary(record.nativeStatusCode, record.nativeStatus),
        // Carried, never re-derived. An adapter whose source publishes a status
        // CODE resolved it once already; reading `nativeStatus` again would
        // hand a keyword matcher wording built to defeat it.
        resolvedStatus: record.resolvedStatus,
      });
    }
  }

  return [...events.values()].sort((a, b) => a.at.localeCompare(b.at));
}

export function canonicalize(input: CanonicalizeInput): CanonicalizeResult {
  const ownerByKey = new Map(input.owners.map((o) => [o.normalizedKey, o]));
  const groups = new Map<
    string,
    { identifier: string; assetId: string; records: SourceRecord[] }
  >();
  /** Every register identifier a canonical asset answers to, for assignment lookup. */
  const assetIdByIdentifier = new Map<string, string>();
  let deduplicatedRecords = 0;

  for (const record of input.sourceRecords) {
    const { key, identifier, assetId } = dedupKey({
      assetType: record.assetType,
      jurisdiction: record.nativeJurisdiction,
      registrationNumber: record.registrationNumber,
      publicationNumber: record.publicationNumber,
      applicationNumber: record.applicationNumber,
    });
    const existing = groups.get(key);
    if (existing) {
      existing.records.push(record);
      deduplicatedRecords += 1;
    } else {
      groups.set(key, { identifier, assetId, records: [record] });
    }
    for (const candidate of [
      record.registrationNumber,
      record.publicationNumber,
      record.applicationNumber,
    ]) {
      if (candidate) assetIdByIdentifier.set(normalizeIdentifier(candidate), assetId);
    }
  }

  // Resolve each assignment's register identifiers to canonical assets before
  // assets are built, so an asset can list its own chain of title.
  const assignments: AssignmentEvent[] = input.assignments.map((assignment) => ({
    ...assignment,
    assetIds: [
      ...new Set(
        assignment.appliesToIdentifiers
          .map((identifier) => assetIdByIdentifier.get(normalizeIdentifier(identifier)))
          .filter((id): id is string => !!id),
      ),
    ],
  }));

  const derivedDiscrepancies: Discrepancy[] = [];

  const assets: IpAsset[] = [...groups.values()].map((group) => {
    // The highest-ranked register supplies the headline values.
    const ranked = [...group.records].sort(byRegisterRank);
    const primary = ranked[0]!;
    const assetId = group.assetId;

    const ownerKeys = [...new Set(group.records.map((r) => normalizeOwnerName(r.nativeOwnerName)))];
    const assertedOwnerIds = ownerKeys
      .map((k) => ownerByKey.get(k)?.id)
      .filter((id): id is string => !!id);
    const hasOwnershipConflict = ownerKeys.length > 1;

    // A single resolved recorded owner only when every source agrees.
    const recordedOwnerId = hasOwnershipConflict
      ? undefined
      : ownerByKey.get(ownerKeys[0] ?? "")?.id;

    const nativeStatuses = group.records.map((r) => ({
      register: r.register,
      value: r.nativeStatus,
      code: r.nativeStatusCode,
    }));
    const status = resolveStatus(
      group.records.map((r) => ({ value: r.nativeStatus, resolved: r.resolvedStatus })),
    );

    const firstFiled = group.records
      .map((r) => r.filingDate)
      .filter((date): date is string => !!date)
      .sort((a, b) => a.localeCompare(b))[0];
    const registrationDate = ranked.find((r) => r.registrationDate)?.registrationDate;
    const priorityDate = ranked.find((r) => r.priorityDate)?.priorityDate;
    const foreignPriority = ranked.find((r) => r.foreignPriority)?.foreignPriority;

    const niceClasses = [...new Set(group.records.flatMap((r) => r.niceClasses ?? []))].sort();
    const cpcClasses = [...new Set(group.records.flatMap((r) => r.cpcClasses ?? []))].sort();

    if (hasOwnershipConflict) {
      derivedDiscrepancies.push({
        id: `disc-owner-${assetId}`,
        kind: "ownership",
        severity: "warning",
        summary: "Sources disagree on the current recorded owner",
        detail:
          group.records
            .map((r) => `${r.register} records the owner as “${r.nativeOwnerName}”`)
            .join("; ") +
          ". No later record reconciles them, so Bird reports no single resolved owner.",
        assetIds: [assetId],
      });
    }

    return {
      id: assetId,
      entityId: primary.entityId,
      type: primary.assetType,
      title: primary.title,
      status,
      statusBucket: bucketForStatus(status),
      nativeStatuses,
      jurisdiction: normalizeJurisdiction(primary.nativeJurisdiction),
      recordedOwnerId,
      assertedOwnerIds,
      originalOwnerId: undefined,
      applicationNumber: ranked.find((r) => r.applicationNumber)?.applicationNumber,
      registrationNumber: ranked.find((r) => r.registrationNumber)?.registrationNumber,
      publicationNumber: ranked.find((r) => r.publicationNumber)?.publicationNumber,
      authoritativeIdentifier: group.identifier,
      filingDate: firstFiled,
      // Undefined rather than NaN or 0 — a year nobody published is not a year.
      filingYear: firstFiled ? Number(firstFiled.slice(0, 4)) : undefined,
      registrationDate,
      priorityDate,
      niceClasses: niceClasses.length ? niceClasses : undefined,
      cpcClasses: cpcClasses.length ? cpcClasses : undefined,
      goodsAndServices: ranked.find((r) => r.goodsAndServices)?.goodsAndServices,
      abstract: ranked.find((r) => r.abstract)?.abstract,
      familyId: ranked.find((r) => r.familyId)?.familyId,
      foreignPriority,
      relatedAssetIds: [],
      confidence: scoreConfidence(group.records, ownerKeys),
      lastVerifiedAt: group.records
        .map((r) => r.retrievedAt)
        .sort((a, b) => b.localeCompare(a))[0]!,
      sourceRecordIds: group.records.map((r) => r.id),
      assignmentIds: assignments.filter((x) => x.assetIds.includes(assetId)).map((x) => x.id),
      statusEvents: statusEventsFor(group.records),
      discrepancyIds: hasOwnershipConflict ? [`disc-owner-${assetId}`] : [],
      hasOwnershipConflict,
      // Demo only when EVERY contributing row is demo. One live record makes
      // the asset live, so a seeded row can never launder a real one.
      isDemo: group.records.every((r) => r.isDemo),
    } satisfies IpAsset;
  });

  linkRelatedAssets(assets);
  resolveOriginalOwners(assets, assignments, input.owners);

  return { assets, assignments, derivedDiscrepancies, deduplicatedRecords };
}

/**
 * Links counterparts WITHOUT merging them: same patent family, or the same mark
 * title filed in another jurisdiction. Both remain separate canonical assets
 * and both are still counted.
 */
function linkRelatedAssets(assets: IpAsset[]) {
  const byFamily = new Map<string, IpAsset[]>();
  const byTitle = new Map<string, IpAsset[]>();

  for (const asset of assets) {
    if (asset.familyId) {
      byFamily.set(asset.familyId, [...(byFamily.get(asset.familyId) ?? []), asset]);
    }
    const titleKey = `${asset.type}|${asset.title.toLowerCase()}`;
    byTitle.set(titleKey, [...(byTitle.get(titleKey) ?? []), asset]);
  }

  for (const asset of assets) {
    const related = new Set<string>();
    if (asset.familyId) {
      for (const sibling of byFamily.get(asset.familyId) ?? []) {
        if (sibling.id !== asset.id) related.add(sibling.id);
      }
    }
    for (const sibling of byTitle.get(`${asset.type}|${asset.title.toLowerCase()}`) ?? []) {
      if (sibling.id !== asset.id) related.add(sibling.id);
    }
    asset.relatedAssetIds = [...related];
  }
}

/**
 * The original applicant is the earliest recorded assignor in this asset's
 * chain of title; with no recorded assignment the recorded owner is also the
 * original applicant.
 */
function resolveOriginalOwners(assets: IpAsset[], assignments: AssignmentEvent[], owners: Owner[]) {
  const ownerByKey = new Map(owners.map((o) => [o.normalizedKey, o]));
  const assignmentById = new Map(assignments.map((a) => [a.id, a]));

  for (const asset of assets) {
    const chain = asset.assignmentIds
      .map((id) => assignmentById.get(id))
      .filter((x): x is AssignmentEvent => !!x)
      .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));

    const earliest = chain[0];
    asset.originalOwnerId = earliest
      ? (ownerByKey.get(normalizeOwnerName(earliest.assignorName))?.id ?? asset.recordedOwnerId)
      : asset.recordedOwnerId;
  }
}
