import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/prop/AppShell";
import {
  BackLink,
  ConfidencePill,
  DemoBadge,
  EmptyState,
  KeyValue,
  Panel,
  SectionHeading,
  StatusPill,
} from "@/components/prop/primitives";
import { Button } from "@/components/ui/button";
import { assetService, assignmentRegister, discrepancyRegistry, getEntity, ownerDirectory, sourceRegistry } from "@/services/registers";
import { demoFamilies } from "@/domain/demo-data";

export const Route = createFileRoute("/asset/$assetId")({
  head: () => ({
    meta: [
      { title: "Record detail — prop" },
      { name: "description", content: "Register record detail: numbers, dates, recorded owner, assignment chain, classes, sources and confidence." },
      { property: "og:title", content: "Record detail — prop" },
      { property: "og:description", content: "Full recorded detail for a single trademark or patent record." },
    ],
  }),
  component: AssetPage,
});

function AssetPage() {
  const { assetId } = Route.useParams();
  const asset = assetService.byId(assetId);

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

  const recordedOwner = ownerDirectory.byId(asset.recordedOwnerId);
  const originalOwner = ownerDirectory.byId(asset.originalOwnerId);
  const assignments = assignmentRegister.forAssets([asset]);
  const sources = sourceRegistry.byIds(asset.sourceIds);
  const discrepancies = discrepancyRegistry.byIds(asset.discrepancyIds);
  const family = demoFamilies.find((f) => f.id === asset.familyId);
  const entity = getEntity(asset.entityId);

  return (
    <AppShell>
      <BackLink to="/" label="New search" />

      <header className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="label-eyebrow">{asset.type === "trademark" ? "Trademark record" : "Patent record"}</p>
          <h1 className="mt-1 text-xl font-semibold tracking-tight text-foreground sm:text-2xl">{asset.title}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <StatusPill status={asset.status} />
            <ConfidencePill level={asset.confidence} />
            <DemoBadge />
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
          <SectionHeading title="Recorded detail" hint="Values as they appear on the register record." />
          <dl className="grid grid-cols-2 gap-x-6 divide-y divide-border sm:grid-cols-3 sm:divide-y-0">
            <KeyValue label="Official title / mark">{asset.title}</KeyValue>
            <KeyValue label="Jurisdiction">{asset.jurisdiction}</KeyValue>
            <KeyValue label="Recorded status">{asset.status}</KeyValue>
            <KeyValue label="Serial number">{asset.serialNumber ?? "—"}</KeyValue>
            <KeyValue label="Registration number">{asset.registrationNumber ?? "—"}</KeyValue>
            <KeyValue label="Application number">{asset.applicationNumber ?? "—"}</KeyValue>
            <KeyValue label="Publication number">{asset.publicationNumber ?? "—"}</KeyValue>
            <KeyValue label="Filing date">{asset.filingDate}</KeyValue>
            <KeyValue label="Registration / grant date">{asset.registrationDate ?? "—"}</KeyValue>
            <KeyValue label="Classes">{asset.niceClasses?.length ? asset.niceClasses.join(", ") : "—"}</KeyValue>
            <KeyValue label="Patent family">{family ? `${family.label} (${family.memberCount} members)` : "—"}</KeyValue>
            <KeyValue label="Last verified">{new Date(asset.lastVerifiedAt).toLocaleString()}</KeyValue>
          </dl>
          {asset.goodsAndServices ? (
            <div className="mt-3 border-t border-border pt-3">
              <p className="label-eyebrow">Goods &amp; services</p>
              <p className="mt-1 text-sm leading-relaxed text-foreground">{asset.goodsAndServices}</p>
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
            <SectionHeading title="Ownership" hint="Recorded owner — not a legal conclusion about title." />
            <dl className="divide-y divide-border">
              <KeyValue label="Recorded owner">{recordedOwner?.name ?? "—"}</KeyValue>
              <KeyValue label="Original applicant">{originalOwner?.name ?? "—"}</KeyValue>
              <KeyValue label="Owner form">
                {[recordedOwner?.legalForm, recordedOwner?.jurisdictionOfFormation].filter(Boolean).join(" · ") || "—"}
              </KeyValue>
            </dl>
          </Panel>

          <Panel>
            <SectionHeading title="Sources" hint="Follow the register to verify independently." />
            <ul className="space-y-2">
              {sources.map((s) => (
                <li key={s.id} className="text-xs">
                  <a href={s.url} target="_blank" rel="noreferrer" className="font-medium text-primary hover:underline">
                    {s.register}
                  </a>
                  <p className="text-muted-foreground">
                    {s.label} · retrieved {new Date(s.retrievedAt).toLocaleDateString()} · demo record
                  </p>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel>
          <SectionHeading title="Assignment chain" hint="Recorded conveyances affecting this record." />
          {assignments.length === 0 ? (
            <p className="text-sm text-muted-foreground">No recorded assignments found for this record.</p>
          ) : (
            <ol className="space-y-3">
              {assignments.map((a) => (
                <li key={a.id} className="rounded-md border border-border bg-surface/60 p-3">
                  <p className="num text-xs text-muted-foreground">
                    Recorded {a.recordedAt}
                    {a.executedAt ? ` · executed ${a.executedAt}` : ""}
                    {a.reelFrame ? ` · reel/frame ${a.reelFrame}` : ""}
                  </p>
                  <p className="mt-1 text-sm text-foreground">
                    {a.assignorName} <span className="text-muted-foreground">→</span> {a.assigneeName}
                  </p>
                  <p className="text-xs text-muted-foreground">{a.conveyance}</p>
                </li>
              ))}
            </ol>
          )}
        </Panel>

        <Panel>
          <SectionHeading title="Status history" hint="Normalized register events." />
          <ol className="divide-y divide-border">
            {asset.statusEvents.map((e) => (
              <li key={e.id} className="flex gap-3 py-2.5">
                <span className="num w-20 shrink-0 text-xs text-muted-foreground">{e.at}</span>
                <div>
                  <p className="text-sm font-medium text-foreground">{e.code}</p>
                  <p className="text-xs text-muted-foreground">{e.description}</p>
                </div>
              </li>
            ))}
          </ol>
        </Panel>
      </div>

      <Panel className="mt-4">
        <SectionHeading title="Unresolved discrepancies" hint="Recorded inconsistencies, stated without interpretation." />
        {discrepancies.length === 0 ? (
          <p className="text-sm text-muted-foreground">None found for this record.</p>
        ) : (
          <ul className="space-y-2">
            {discrepancies.map((d) => (
              <li key={d.id} className="rounded-md border border-warning/30 bg-warning/8 p-3">
                <p className="text-sm font-medium text-foreground">{d.summary}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{d.detail}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </AppShell>
  );
}
