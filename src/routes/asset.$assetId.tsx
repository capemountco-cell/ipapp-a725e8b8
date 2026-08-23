import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/prop/AppShell";
import { DesignMatches } from "@/components/prop/DesignMatches";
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
import {
  EVENT_TONE_STYLE,
  isNotableConfidence,
  isNotableProvenance,
  statusLabel,
} from "@/components/prop/asset-view";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { exactTime, relativeTime } from "@/services/display";
import { statusEventTone } from "@/services/normalize";
import { summarizeProvenance } from "@/domain/types";
import { useProfile } from "@/hooks/use-ip-data";
import { getRegister } from "@/domain/registers";

export const Route = createFileRoute("/asset/$assetId")({
  validateSearch: (search: Record<string, unknown>): { from?: string | undefined } => {
    const from = search["from"];
    return from === undefined || from === null || from === "" ? {} : { from: String(from) };
  },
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
  const { from } = Route.useSearch();

  /*
   * Everything on this page is derived from the owning entity's profile. A
   * record exists only inside its owner's portfolio — no register offers "fetch
   * one record by prop's canonical id" — so the entity has to come from the
   * link that got here. `from` carries it; without it there is nothing to
   * resolve against, and the not-found state says so.
   */
  const entityId = from ?? "";
  const { data: profile, isPending } = useProfile(entityId);
  const asset = profile?.assets.find((a) => a.id === assetId);

  if (entityId && isPending) {
    return (
      <AppShell>
        <p className="text-sm text-muted-foreground" role="status">
          Loading record…
        </p>
      </AppShell>
    );
  }

  if (!profile || !asset) {
    return (
      <AppShell>
        <EmptyState
          title="Record not found"
          body="This record could not be resolved. Open it from a profile so prop knows which portfolio it belongs to."
          action={
            <Button asChild size="sm">
              <Link to="/">Back to search</Link>
            </Button>
          }
        />
      </AppShell>
    );
  }

  const byId = <T extends { id: string }>(items: T[], ids: string[]): T[] =>
    ids.map((id) => items.find((item) => item.id === id)).filter((x): x is T => !!x);

  const recordedOwner = profile.owners.find((o) => o.id === asset.recordedOwnerId);
  const originalOwner = profile.owners.find((o) => o.id === asset.originalOwnerId);
  const assignments = byId(profile.assignments, asset.assignmentIds).sort((a, b) =>
    b.recordedAt.localeCompare(a.recordedAt),
  );
  const sourceRecords = byId(profile.sourceRecords, asset.sourceRecordIds);
  const notLiveRecords = sourceRecords.filter((r) => r.isDemo).length;
  const discrepancies = byId(profile.discrepancies, asset.discrepancyIds);
  const family = profile.families.find((f) => f.id === asset.familyId);
  const entity = profile.entity;
  const related = byId(profile.assets, asset.relatedAssetIds);
  const classes = [...(asset.niceClasses ?? []), ...(asset.cpcClasses ?? [])];
  const provenance = summarizeProvenance(sourceRecords);

  /* One instant for the render. `profile` is a client query, so this branch is
     never reached during SSR — the loading state above is what the server renders. */
  const now = new Date();

  /*
   * Recorded detail as data, so present and absent fields can be separated.
   * `undefined` means the register published nothing for that field — which is
   * a different statement from a value, and gets said differently below.
   */
  /*
    TITLE, ASSET TYPE AND NORMALIZED STATUS ARE DELIBERATELY ABSENT.

    All three were here and all three restated what the header says twelve
    pixels above them: "Official title / mark" repeated the h1 verbatim, "Asset
    type: Patent" repeated the eyebrow, and "Normalized status: pending"
    repeated the chip — three of the first four rows of this list. Same rule the
    profile header needed: a line earns its place by saying something the reader
    has not just read.
  */
  const detailFields: Array<{ label: string; value: string | undefined }> = [
    { label: "Jurisdiction", value: asset.jurisdiction },
    { label: "Application number", value: asset.applicationNumber },
    { label: "Registration number", value: asset.registrationNumber },
    { label: "Publication / patent number", value: asset.publicationNumber },
    { label: "Filing date", value: asset.filingDate },
    {
      label: asset.type === "patent" ? "Grant date" : "Registration date",
      value: asset.registrationDate,
    },
    { label: "Priority date", value: asset.priorityDate },
    {
      label: asset.type === "trademark" ? "Nice classes" : "CPC classifications",
      value: classes.length ? classes.join(", ") : undefined,
    },
    { label: "Patent family", value: family?.label },
  ];
  const recorded = detailFields.filter(
    (field): field is { label: string; value: string } => !!field.value,
  );
  const absent = detailFields.filter((field) => !field.value);

  return (
    <AppShell>
      <BackLink to={`/profile/${asset.entityId}`} label={`Back to ${entity.displayName}`} />

      {/*
        `basis-72` is the fix from CLAUDE.md § Design: a flex item that may
        shrink to zero will do exactly that rather than force its sibling to
        wrap. The title block was being squeezed to roughly a chip's width by
        the "View entity" button, which stacked the three chips one per line and
        broke the mark name across four. A basis makes the button wrap instead.
      */}
      <header className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-72">
          <p className="label-eyebrow">
            {asset.type === "trademark" ? "Trademark record" : "Patent record"}
          </p>
          {/*
            A PATENT TITLE IS A SENTENCE, NOT A NAME, AND THIS SET IT LIKE A NAME.

            "COMPUTING PLATFORM AND METHOD FOR PROVIDING INTEROPERABILITY
            BETWEEN DISTINCT PAYMENT PLATFORMS" ran to five lines of display
            serif — a whole phone screen before a single fact. § Design puts the
            serif on TITLES because a serif in dense material reads as
            decoration, and the reason it works for CAPITAL ONE OFFERS is that a
            mark IS a name: three words, the thing itself. A specification title
            is prose describing an invention, so it is set as prose.

            One conditional rather than two components, so the pair cannot drift
            — and the rule is about what a title IS, not about which route
            renders it.
          */}
          {asset.type === "trademark" ? (
            <h1 className="display mt-1 text-2xl text-foreground sm:text-3xl">{asset.title}</h1>
          ) : (
            <h1 className="mt-1 text-pretty text-lg font-semibold leading-snug tracking-tight text-foreground sm:text-xl">
              {asset.title}
            </h1>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <StatusPill status={asset.status} />
            {/*
              Both chips appear only when they depart from the baseline. Every
              record in prop is a live retrieval at medium confidence, so both
              were constants printed beside every mark; the standing disclaimer
              at the foot of this page states the origin once, and the
              contributing-sources panel counts it per record.
            */}
            {isNotableConfidence(asset.confidence) ? (
              <ConfidencePill level={asset.confidence} />
            ) : null}
            {isNotableProvenance(provenance) ? <SourceBadge provenance={provenance} /> : null}
          </div>
        </div>
        {entity.id ? (
          <Button asChild size="sm" variant="outline">
            <Link to="/profile/$entityId" params={{ entityId: asset.entityId }}>
              View {entity.displayName}
            </Link>
          </Button>
        ) : null}
      </header>

      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        <div className="min-w-0 space-y-4 lg:col-span-2">
          <Panel>
            <SectionHeading
              title="Recorded detail"
              hint="Values as they appear on the register records that describe this right."
            />
            <dl className="grid grid-cols-2 gap-x-6 sm:grid-cols-3">
              {recorded.map((field) => (
                <KeyValue key={field.label} label={field.label}>
                  {field.value}
                </KeyValue>
              ))}
            </dl>

            {/*
            Absent fields, named but not laid out.
            A register publishes what it publishes: the trademark index carries
            no filing date, no priority date and no family, so a third of this
            grid was em dashes — twelve boxes of which four held a value, which
            reads as a broken page rather than as a fact about the record.
            Naming them keeps the fact and drops the grid.
          */}
            {absent.length > 0 ? (
              <details className="group mt-3 border-t border-border pt-3">
                <summary className="cursor-pointer list-none text-xs text-muted-foreground transition-colors hover:text-foreground">
                  <span className="num">{absent.length}</span> field
                  {absent.length === 1 ? "" : "s"} not published for this record{" "}
                  <span className="underline decoration-border underline-offset-4 group-open:hidden">
                    Show
                  </span>
                  <span className="hidden underline decoration-border underline-offset-4 group-open:inline">
                    Hide
                  </span>
                </summary>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                  {absent.map((field) => field.label).join(", ")}. Nothing was retrieved for{" "}
                  {absent.length === 1 ? "it" : "these"} — an absence in what the register exposes,
                  not a value of zero or none.
                </p>
              </details>
            ) : null}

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
                Normalized to{" "}
                <span className="font-medium text-foreground">{statusLabel(asset.status)}</span>. A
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

          {/*
            Directly under the recorded detail, because it is the same question
            continued: the detail says what this right IS, the history says how
            it got there. It used to sit in the fourth row beside the assignment
            chain, below three panels about provenance — so the one line that
            says when the right actually issued was the last thing on the page a
            reader reached.
          */}
          <Panel>
            <SectionHeading
              title="Status history"
              hint="Dated milestones as the registers recorded them, oldest first."
            />
            {asset.statusEvents.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No dated events accompany this record.
              </p>
            ) : (
              <ol className="relative space-y-4 pl-6">
                {asset.statusEvents.map((event) => {
                  const tone = EVENT_TONE_STYLE[statusEventTone(event)];
                  return (
                    <li key={event.id} className="relative">
                      {/*
                        The rail segment belongs to the event BELOW it, so its
                        colour is that event's — the line leading into a grant
                        is green, the line leading into an abandonment is red.
                        Drawn per item rather than as one full-height rule so
                        the history reads as a sequence of transitions.
                      */}
                      <span
                        aria-hidden
                        className={cn(
                          "absolute -left-6 top-3 h-full w-px",
                          tone.rail,
                          "last:hidden",
                        )}
                      />
                      <span
                        aria-hidden
                        className={cn(
                          "spring-snappy absolute -left-[26px] top-1 size-2 rounded-full ring-4 transition-colors",
                          tone.dot,
                        )}
                      />
                      <p className="num text-[11px] text-muted-foreground">{event.at}</p>
                      <p className={cn("mt-0.5 text-sm font-medium", tone.label)}>{event.code}</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                        {event.description}
                      </p>
                    </li>
                  );
                })}
              </ol>
            )}
          </Panel>

          {/*
            Trademarks only, and only where a serial number identifies the
            record: the comparison is over USPTO design classifications, which
            patents do not carry and which cannot be looked up without the
            number the index is keyed by.
          */}
          {asset.type === "trademark" && asset.applicationNumber ? (
            <DesignMatches serial={asset.applicationNumber} mark={asset.title} />
          ) : null}
        </div>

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
            {sourceRecords.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No contributing rows are attached to this record.
              </p>
            ) : null}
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
                      {/* Staleness, not seconds — the same figure the profile
                          header gave up. Exact stamp on hover. */}
                      <span title={exactTime(record.retrievedAt)}>
                        Retrieved {relativeTime(record.retrievedAt, now)}
                      </span>
                    </p>
                  </li>
                );
              })}
            </ul>
            {/*
              Counted, never asserted. `every` on an empty array is `true`, so
              testing it directly would label a record with no contributing rows
              as "not from a live register" — the one claim this screen must
              never make by accident.
            */}
            {sourceRecords.length === 0 ? null : (
              <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                {notLiveRecords === 0
                  ? "Each link opens this record on the register that published it, where the values above can be verified."
                  : notLiveRecords === sourceRecords.length
                    ? "Links open each register’s search page. No row above came from a live retrieval, so none of them can be verified there."
                    : `Links open each register’s search page. ${sourceRecords.length - notLiveRecords} of ${sourceRecords.length} rows above came from a live retrieval and can be verified there; the rest did not.`}
              </p>
            )}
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
                    search={{ from }}
                    className="text-sm font-medium text-foreground underline-offset-4 hover:text-primary hover:underline"
                  >
                    {sibling.title}
                  </Link>
                  <span className="num text-xs text-muted-foreground">
                    {sibling.jurisdiction} · filed {sibling.filingDate ?? "—"}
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

      <ResearchDisclaimer provenance={provenance} className="mt-6 border-t border-border pt-4" />
    </AppShell>
  );
}
