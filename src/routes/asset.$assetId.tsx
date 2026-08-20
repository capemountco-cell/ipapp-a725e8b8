import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/prop/AppShell";
import {
  BackLink,
  ConfidencePill,
  SourceBadge,
  EmptyState,
  KeyValue,
  Panel,
  ResearchDisclaimer,
  SectionHeading,
  StatusPill,
} from "@/components/prop/primitives";
import { Button } from "@/components/ui/button";
import { summarizeProvenance } from "@/domain/types";
import { useAsset } from "@/hooks/use-ip-data";
import {
  getAsset,
  getAssignment,
  getDiscrepancy,
  getEntitySync,
  getFamily,
  getOwner,
  getRegister,
  getSourceRecord,
} from "@/services/demo-source";

export const Route = createFileRoute("/asset/$assetId")({
  head: () => ({
    meta: [
      { title: "Record detail — prop" },
      {
        name: "description",
        content:
          "Register record detail: numbers, dates, recorded owner, assignment chain, classifications, contributing source records, confidence and discrepancies.",
      },
      { property: "og:title", content: "Record detail — prop" },
      {
        property: "og:description",
        content: "Full recorded detail and provenance for a single trademark or patent record.",
      },
    ],
  }),
  component: AssetPage,
});

function AssetPage() {
  const { assetId } = Route.useParams();
  const { data: asset, isPending } = useAsset(assetId);

  if (isPending) {
    return (
      <AppShell>
        <p className="text-sm text-muted-foreground" role="status">
          Loading record…
        </p>
      </AppShell>
    );
  }

  if (!asset) {
    return (
      <AppShell>
        <EmptyState
          title="Record not found"
          body="This record id is not part of the seeded demo dataset."
          action={
            <Button asChild size="sm">
              <Link to="/">Back to search</Link>
            </Button>
          }
        />
      </AppShell>
    );
  }

  const recordedOwner = asset.recordedOwnerId ? getOwner(asset.recordedOwnerId) : undefined;
  const originalOwner = asset.originalOwnerId ? getOwner(asset.originalOwnerId) : undefined;
  const assignments = asset.assignmentIds
    .map(getAssignment)
    .filter((x): x is NonNullable<typeof x> => !!x)
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
  const sourceRecords = asset.sourceRecordIds
    .map(getSourceRecord)
    .filter((x): x is NonNullable<typeof x> => !!x);
  const discrepancies = asset.discrepancyIds
    .map(getDiscrepancy)
    .filter((x): x is NonNullable<typeof x> => !!x);
  const family = asset.familyId ? getFamily(asset.familyId) : undefined;
  const entity = getEntitySync(asset.entityId);
  const related = asset.relatedAssetIds
    .map(getAsset)
    .filter((x): x is NonNullable<typeof x> => !!x);
  const classes = [...(asset.niceClasses ?? []), ...(asset.cpcClasses ?? [])];

  return (
    <AppShell>
      <BackLink
        to={entity ? `/profile/${asset.entityId}` : "/"}
        label={entity ? `Back to ${entity.displayName}` : "Back to search"}
      />

      <header className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="label-eyebrow">
            {asset.type === "trademark" ? "Trademark record" : "Patent record"}
          </p>
          <h1 className="mt-1 text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            {asset.title}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <StatusPill status={asset.status} />
            <ConfidencePill level={asset.confidence} />
            <SourceBadge provenance={summarizeProvenance(sourceRecords)} />
          </div>
        </div>
        {entity ? (
          <Button asChild size="sm" variant="outline">
            <Link to="/profile/$entityId" params={{ entityId: asset.entityId }}>
              View {entity.displayName}
            </Link>
          </Button>
        ) : null}
      </header>

      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        <Panel className="lg:col-span-2">
          <SectionHeading
            title="Recorded detail"
            hint="Values as they appear on the register records that describe this right."
          />
          <dl className="grid grid-cols-2 gap-x-6 sm:grid-cols-3">
            <KeyValue label="Official title / mark">{asset.title}</KeyValue>
            <KeyValue label="Asset type">
              <span className="capitalize">{asset.type}</span>
            </KeyValue>
            <KeyValue label="Jurisdiction">{asset.jurisdiction}</KeyValue>
            <KeyValue label="Normalized status">{asset.status}</KeyValue>
            <KeyValue label="Application number">{asset.applicationNumber ?? "—"}</KeyValue>
            <KeyValue label="Registration number">{asset.registrationNumber ?? "—"}</KeyValue>
            <KeyValue label="Publication / patent number">
              {asset.publicationNumber ?? "—"}
            </KeyValue>
            <KeyValue label="Filing date">{asset.filingDate}</KeyValue>
            <KeyValue label={asset.type === "patent" ? "Grant date" : "Registration date"}>
              {asset.registrationDate ?? "—"}
            </KeyValue>
            <KeyValue label="Priority date">{asset.priorityDate ?? "—"}</KeyValue>
            <KeyValue label={asset.type === "trademark" ? "Nice classes" : "CPC classifications"}>
              {classes.length ? classes.join(", ") : "—"}
            </KeyValue>
            <KeyValue label="Patent family">{family ? family.label : "—"}</KeyValue>
          </dl>

          <div className="mt-3 border-t border-border pt-3">
            <p className="label-eyebrow">Source-native status</p>
            <ul className="mt-1.5 space-y-1">
              {asset.nativeStatuses.map((native, index) => (
                <li key={`${native.register}-${index}`} className="text-sm text-foreground">
                  <span className="text-muted-foreground">
                    {getRegister(native.register)?.label ?? native.register}:
                  </span>{" "}
                  {native.value}
                </li>
              ))}
            </ul>
            <p className="mt-1.5 text-xs text-muted-foreground">
              Normalized to <span className="font-medium text-foreground">{asset.status}</span>. A
              terminal status reported by any register is never presented as active.
            </p>
          </div>

          {asset.foreignPriority ? (
            <div className="mt-3 border-t border-border pt-3">
              <p className="label-eyebrow">Foreign priority claimed</p>
              <p className="mt-1 text-sm text-foreground">
                {asset.foreignPriority.jurisdiction} ·{" "}
                <span className="num">{asset.foreignPriority.applicationNumber}</span> · filed{" "}
                <span className="num">{asset.foreignPriority.filedOn}</span>
              </p>
            </div>
          ) : null}

          {asset.goodsAndServices ? (
            <div className="mt-3 border-t border-border pt-3">
              <p className="label-eyebrow">Goods &amp; services</p>
              <p className="mt-1 text-sm leading-relaxed text-foreground">
                {asset.goodsAndServices}
              </p>
            </div>
          ) : null}

          {asset.abstract ? (
            <div className="mt-3 border-t border-border pt-3">
              <p className="label-eyebrow">Abstract</p>
              <p className="mt-1 text-sm leading-relaxed text-foreground">{asset.abstract}</p>
            </div>
          ) : null}
        </Panel>

        <div className="space-y-4">
          <Panel>
            <SectionHeading
              title="Ownership"
              hint="Recorded owner — a register entry, not a determination of title."
            />
            <dl className="divide-y divide-border">
              <KeyValue label="Recorded current owner">
                {asset.hasOwnershipConflict ? (
                  <span className="text-destructive">Unresolved — sources disagree</span>
                ) : (
                  (recordedOwner?.name ?? "—")
                )}
              </KeyValue>
              <KeyValue label="Original applicant">{originalOwner?.name ?? "—"}</KeyValue>
              <KeyValue label="Owner legal form">
                {[recordedOwner?.legalForm, recordedOwner?.jurisdictionOfFormation]
                  .filter(Boolean)
                  .join(" · ") || "—"}
              </KeyValue>
            </dl>
            {asset.hasOwnershipConflict ? (
              <p className="mt-2 rounded-md border border-destructive/25 bg-destructive/8 p-2.5 text-xs leading-relaxed text-destructive">
                This record is excluded from the ownership-clarity percentage because more than one
                distinct owner is asserted and nothing in the retrieved records reconciles them.
              </p>
            ) : null}
          </Panel>

          <Panel>
            <SectionHeading
              title="Contributing source records"
              hint="Every raw row that describes this right, kept as provenance."
            />
            <ul className="space-y-3">
              {sourceRecords.map((record) => {
                const register = getRegister(record.register);
                return (
                  <li
                    key={record.id}
                    className="border-b border-border pb-3 last:border-0 last:pb-0"
                  >
                    <a
                      href={record.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      {register?.label ?? record.register}
                    </a>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Owner as stated: “{record.nativeOwnerName}” · status “{record.nativeStatus}”
                    </p>
                    <p className="num mt-0.5 text-[11px] text-muted-foreground">
                      Retrieved {new Date(record.retrievedAt).toLocaleString()}
                    </p>
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
              Links open each register&apos;s real search page. This demo record is not filed there.
            </p>
          </Panel>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel>
          <SectionHeading
            title="Assignment chain"
            hint="Recorded conveyances naming this record's identifiers."
          />
          {assignments.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No recorded assignments found for this record.
            </p>
          ) : (
            <ol className="space-y-3">
              {assignments.map((assignment) => (
                <li
                  key={assignment.id}
                  className="rounded-md border border-border bg-surface/60 p-3"
                >
                  <p className="num text-xs text-muted-foreground">
                    Recorded {assignment.recordedAt}
                    {assignment.executedAt ? ` · executed ${assignment.executedAt}` : ""}
                    {assignment.reelFrame ? ` · reel/frame ${assignment.reelFrame}` : ""}
                  </p>
                  <p className="mt-1 text-sm text-foreground">
                    {assignment.assignorName} <span className="text-muted-foreground">→</span>{" "}
                    {assignment.assigneeName}
                  </p>
                  <p className="text-xs text-muted-foreground">{assignment.conveyance}</p>
                </li>
              ))}
            </ol>
          )}
        </Panel>

        <Panel>
          <SectionHeading title="Status history" hint="Dated events across the source records." />
          <ol className="divide-y divide-border">
            {asset.statusEvents.map((event) => (
              <li key={event.id} className="flex gap-3 py-2.5">
                <span className="num w-20 shrink-0 text-xs text-muted-foreground">{event.at}</span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">{event.code}</p>
                  <p className="text-xs text-muted-foreground">{event.description}</p>
                </div>
              </li>
            ))}
          </ol>
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel>
          <SectionHeading
            title="Related records"
            hint="Counterparts and family members — linked, and counted separately."
          />
          {related.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No related records in the retrieved set.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {related.map((sibling) => (
                <li
                  key={sibling.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                >
                  <Link
                    to="/asset/$assetId"
                    params={{ assetId: sibling.id }}
                    className="text-sm font-medium text-foreground underline-offset-4 hover:text-primary hover:underline"
                  >
                    {sibling.title}
                  </Link>
                  <span className="num text-xs text-muted-foreground">
                    {sibling.jurisdiction} · filed {sibling.filingDate}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel>
          <SectionHeading
            title="Discrepancies"
            hint="Recorded inconsistencies, stated without interpretation."
          />
          {discrepancies.length === 0 ? (
            <p className="text-sm text-muted-foreground">None found for this record.</p>
          ) : (
            <ul className="space-y-2">
              {discrepancies.map((discrepancy) => (
                <li
                  key={discrepancy.id}
                  className="rounded-md border border-warning/30 bg-warning/8 p-3"
                >
                  <p className="text-sm font-medium text-foreground">{discrepancy.summary}</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {discrepancy.detail}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <ResearchDisclaimer
        provenance={summarizeProvenance(sourceRecords)}
        className="mt-6 border-t border-border pt-4"
      />
    </AppShell>
  );
}
