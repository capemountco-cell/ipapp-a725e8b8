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
  isNotableConfidence,
  isNotableProvenance,
  statusLabel,
} from "@/components/prop/asset-view";
import {
  RecordedDetail,
  BoardProceedingsPanel,
  StatusHistory,
} from "@/components/prop/RecordDetail";
import { SaveRecordButton } from "@/components/prop/SaveRecordButton";
import { ShareButton } from "@/components/prop/ShareButton";
import { WatchButton } from "@/components/prop/WatchButton";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { exactTime, relativeTime, statusAdds } from "@/services/display";
import { statusEventTone } from "@/services/normalize";
import { fingerprintOf } from "@/services/watch/fingerprint";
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
      { title: "Record detail — Bird" },
      {
        name: "description",
        content:
          "Register record detail: numbers, dates, recorded owner, assignment chain, classifications, contributing source records, confidence and discrepancies.",
      },
      { property: "og:title", content: "Record detail — Bird" },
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
          body="This record could not be resolved. Open it from a profile so Bird knows which portfolio it belongs to."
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

  return (
    <AppShell>
      <BackLink to={`/profile/${asset.entityId}`} label={`Back to ${entity.displayName}`} />

      {/*
        THE SHARE CONTROL SITS TOP RIGHT, LEVEL WITH THE EYEBROW, which is where
        `/mark/$serial` and `/patent/$applicationNumber` already put it. It was
        under the status chip beside a "View entity" button — a different place
        on the one page a reader reaches those other two from, for no reason
        other than what happened to be in the row already.

        And that row no longer needs a `basis-72`. It carried one because the
        "View entity" button squeezed the title block to roughly a chip's width,
        stacking the chips one per line and breaking the mark name across four.
        A 36px glyph cannot do that, so the guard for it goes with the button.
      */}
      <header className="mt-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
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
          {/*
            AND THE REGISTER'S OWN QUALIFIER, WHICH THIS SURFACE ALONE DROPPED.
            The other four record surfaces print what the register's wording
            ADDS to the pill — "Abandoned — Failure to Respond" keeping only
            "Failure to Respond", which is the reason the second line exists at
            all. Here the pill stood alone, so the one word saying WHY a record
            is dead was missing on the page a reader reaches from their own
            portfolio. § One logo runner, not two, from the other direction:
            not a repetition, an omission. See `statusAdds`.
          */}
          {statusAdds(asset.nativeStatuses[0]?.value, statusLabel(asset.status)) ? (
            <p className="mt-1.5 text-pretty text-xs leading-snug text-muted-foreground">
              {statusAdds(asset.nativeStatuses[0]?.value, statusLabel(asset.status))}
            </p>
          ) : null}
        </div>
        {/*
          THIS PAGE RESOLVES AN ASSET OUT OF ITS OWNER'S PROFILE — no register
          offers "fetch one record by prop's canonical id" — so the obvious
          `/asset/{id}` is not a link that works on its own, which is why this
          was the one record surface with no share control at all.

          THREE DESTINATIONS, AND THE FIRST TWO ARE STRICTLY BETTER. A record is
          keyed by the number its own register uses — a mark by its SERIAL at
          `/mark/$serial`, an application by its APPLICATION NUMBER at
          `/patent/$applicationNumber` — and both routes resolve with no owner,
          no portfolio and no `?from=`. Both load on the SERVER, so the link
          previews with the record's own words instead of prop's front door.
          Only a record carrying neither number falls back to THIS path with its
          `from`, which is the link that still resolves. A share control that
          hands out a URL landing on "Record not found" would be worse than none.
        */}
        <div className="-mr-1.5 -mt-1 flex shrink-0 items-center gap-0.5">
          {/*
            WATCHING NEEDS THE REGISTER'S OWN NUMBER, which is the same
            constraint the share destinations above turn on. A watch is
            re-checked by putting that number back to the register, so a record
            carrying neither a serial nor an application number cannot be
            watched at all — and no bell is drawn rather than one that could
            only refuse.
          */}
          {/*
            AND KEEPING IT TURNS ON THE SAME NUMBER. A saved record is a kind
            and a number put back to the register whenever the row is opened,
            so a record carrying neither a serial nor an application number has
            nothing to re-ask with and draws no bookmark — the same refusal the
            bell makes one line down, for the same reason.
          */}
          {asset.applicationNumber ? (
            <>
              <SaveRecordButton
                kind={asset.type === "trademark" ? "mark" : "patent"}
                number={asset.applicationNumber}
                label={asset.title}
                owner={recordedOwner?.name}
              />
              <WatchButton
                kind={asset.type === "trademark" ? "mark" : "patent"}
                number={asset.applicationNumber}
                label={asset.title}
                fingerprint={fingerprintOf(asset, recordedOwner?.name)}
              />
            </>
          ) : null}
          <ShareButton
            path={
              asset.applicationNumber
                ? asset.type === "trademark"
                  ? `/mark/${encodeURIComponent(asset.applicationNumber)}`
                  : `/patent/${encodeURIComponent(asset.applicationNumber)}`
                : `/asset/${encodeURIComponent(asset.id)}?from=${encodeURIComponent(asset.entityId)}`
            }
            label={`Share ${asset.title}`}
          />
        </div>
      </header>

      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        <div className="min-w-0 space-y-4 lg:col-span-2">
          <RecordedDetail asset={asset} familyLabel={family?.label} />

          <StatusHistory asset={asset} />
          {/*
            THE HISTORY COMES FIRST AND THE EXPLANATION ANSWERS IT.
          
            "Why this status" sat above the timeline, so a reader met an offer to
            explain a state before they had seen how the record reached it — and the
            panel is closed, so the first thing on the page after the mark's own
            facts was a question with nothing behind it. The dated milestones are
            the evidence; the explanation is what the register's rules make of
            them. Evidence, then reading — the order `verdictLines` follows above
            its own arithmetic, and the order the milestone summaries now make
            worth having: the timeline says what happened, and this says what the
            state means from here.
          */}
          <BoardProceedingsPanel asset={asset} />

          {/*
            Trademarks only, and only where a serial number identifies the          {/*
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
                      className="text-xs font-medium link"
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
                    className="text-sm font-medium text-foreground underline-offset-4 hover:underline"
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
