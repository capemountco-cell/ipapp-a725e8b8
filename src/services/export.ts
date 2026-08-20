/**
 * Export service.
 *
 * CSV and JSON exports are generated from exactly the rows the user is looking
 * at, so an exported total always matches the on-screen result count.
 *
 * Every row carries its own origin. An export is the artifact most likely to be
 * read away from the app — in a spreadsheet, months later — so it cannot rely on
 * the screen it came from to say whether a record is real.
 */
import type { IpAsset, IpProfile, Owner, SourceMode } from "@/domain/types";

export const DEMO_ORIGIN_NOTE =
  "DEMO DATA — illustrative records seeded for interface evaluation. Not live USPTO, EUIPO, UKIPO or WIPO data.";

export const LIVE_ORIGIN_NOTE =
  "LIVE REGISTER DATA — retrieved from the USPTO Open Data Portal. Coverage is limited to what that API exposes; see the profile's coverage notes.";

/** Per-record origin, from the record's own provenance. */
export const originNote = (asset: IpAsset): string =>
  asset.isDemo ? DEMO_ORIGIN_NOTE : LIVE_ORIGIN_NOTE;

const fileOriginNote = (mode: SourceMode): string =>
  mode === "demo"
    ? DEMO_ORIGIN_NOTE
    : mode === "live"
      ? LIVE_ORIGIN_NOTE
      : `MIXED — this export contains both live register records and seeded demo records. The data_origin field on each record states which. ${LIVE_ORIGIN_NOTE}`;

const escape = (value: unknown) => `"${String(value ?? "").replace(/"/g, '""')}"`;

const ownerName = (owners: Owner[], id: string | undefined) =>
  id ? (owners.find((o) => o.id === id)?.name ?? id) : "Unresolved — sources disagree";

export function assetsToCsv(assets: IpAsset[], owners: Owner[]): string {
  const header = [
    "asset_id",
    "type",
    "title",
    "normalized_status",
    "status_bucket",
    "source_native_statuses",
    "recorded_owner",
    "original_owner",
    "ownership_conflict",
    "jurisdiction",
    "application_number",
    "registration_number",
    "publication_number",
    "filing_date",
    "registration_date",
    "priority_date",
    "nice_classes",
    "cpc_classes",
    "patent_family",
    "assignment_events",
    "source_records",
    "confidence",
    "last_verified_at",
    "data_origin",
  ];

  const rows = assets.map((a) =>
    [
      a.id,
      a.type,
      a.title,
      a.status,
      a.statusBucket,
      a.nativeStatuses.map((s) => `${s.register}: ${s.value}`).join(" | "),
      ownerName(owners, a.recordedOwnerId),
      ownerName(owners, a.originalOwnerId),
      a.hasOwnershipConflict ? "yes" : "no",
      a.jurisdiction,
      a.applicationNumber,
      a.registrationNumber,
      a.publicationNumber,
      a.filingDate,
      a.registrationDate,
      a.priorityDate,
      (a.niceClasses ?? []).join("|"),
      (a.cpcClasses ?? []).join("|"),
      a.familyId,
      a.assignmentIds.length,
      a.sourceRecordIds.length,
      a.confidence,
      a.lastVerifiedAt,
      originNote(a),
    ]
      .map(escape)
      .join(","),
  );

  return `${[header.join(","), ...rows].join("\n")}\n`;
}

export function downloadFile(filename: string, contents: string, mime: string) {
  if (typeof document === "undefined") return;
  const blob = new Blob([contents], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

const slug = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Exports the CURRENTLY FILTERED asset list, not the whole portfolio. */
export function exportProfile(profile: IpProfile, assets: IpAsset[], format: "csv" | "json") {
  const { mode } = profile.provenance;
  const name = `prop-${mode === "demo" ? "demo" : "export"}-${slug(profile.entity.displayName)}`;

  if (format === "csv") {
    downloadFile(`${name}.csv`, assetsToCsv(assets, profile.owners), "text/csv;charset=utf-8");
    return;
  }

  downloadFile(
    `${name}.json`,
    JSON.stringify(
      {
        dataOrigin: fileOriginNote(mode),
        provenance: profile.provenance,
        disclaimer:
          "General research output based on available records. Not a legal opinion and not a determination of ownership.",
        exportedAt: new Date().toISOString(),
        lastCheckedAt: profile.lastCheckedAt,
        entity: profile.entity,
        metrics: profile.metrics,
        owners: profile.owners,
        assets,
        assignments: profile.assignments,
        discrepancies: profile.discrepancies,
        sourceRecords: profile.sourceRecords,
        registers: profile.registers,
      },
      null,
      2,
    ),
    "application/json",
  );
}
