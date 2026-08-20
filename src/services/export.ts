import type { IpAsset, IpProfile } from "@/domain/types";

const escape = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

export function assetsToCsv(assets: IpAsset[]): string {
  const header = [
    "type",
    "title",
    "status",
    "status_bucket",
    "recorded_owner_id",
    "jurisdiction",
    "serial_number",
    "registration_number",
    "application_number",
    "publication_number",
    "filing_date",
    "registration_date",
    "classes",
    "family",
    "confidence",
    "last_verified_at",
    "data_origin",
  ];
  const rows = assets.map((a) =>
    [
      a.type,
      a.title,
      a.status,
      a.statusBucket,
      a.recordedOwnerId,
      a.jurisdiction,
      a.serialNumber,
      a.registrationNumber,
      a.applicationNumber,
      a.publicationNumber,
      a.filingDate,
      a.registrationDate,
      (a.niceClasses ?? []).join("|"),
      a.familyId,
      a.confidence,
      a.lastVerifiedAt,
      "DEMO DATA — not live official register data",
    ].map(escape).join(","),
  );
  return [header.join(","), ...rows].join("\n");
}

export function downloadFile(filename: string, contents: string, mime: string) {
  if (typeof document === "undefined") return;
  const blob = new Blob([contents], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function exportProfile(profile: IpProfile, assets: IpAsset[], format: "csv" | "json") {
  const name = `prop-demo-${slug(profile.entity.displayName)}`;
  if (format === "csv") {
    downloadFile(`${name}.csv`, assetsToCsv(assets), "text/csv;charset=utf-8");
    return;
  }
  downloadFile(
    `${name}.json`,
    JSON.stringify(
      {
        dataOrigin: "DEMO DATA — seeded for interface evaluation, not live official register data",
        entity: profile.entity,
        metrics: profile.metrics,
        owners: profile.owners,
        assets,
        assignments: profile.assignments,
        findings: profile.findings,
        sources: profile.sources,
        exportedAt: new Date().toISOString(),
      },
      null,
      2,
    ),
    "application/json",
  );
}
