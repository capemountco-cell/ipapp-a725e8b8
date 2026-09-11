/**
 * One application's register record, slid up over the screen that listed it.
 *
 * THE MIRROR OF `RecordSheet`, AND IT EXISTS FOR THE SAME REASON. A patent row
 * had nowhere to go at all, then it got a link to `/patent/$applicationNumber`
 * — a correct destination and the wrong gesture. Somebody reading down a
 * hundred of an applicant's filings is comparing them against each other, and
 * navigating away costs them their place in a list they cannot cheaply
 * re-reach. That is precisely the argument the mark sheet already makes against
 * opening TSDR in a tab.
 *
 * THE HEADER RENDERS FROM THE ROW, NOT FROM THE FETCH. The panel already
 * retrieved the title, the applicant, the status and the filing date; making
 * them wait on a second request would blank the sheet for a beat and show
 * nothing the reader had not just tapped. A lookup that FAILS therefore still
 * leaves a sheet stating what the list knows, rather than an empty box.
 *
 * A PATENT TITLE IS SET AS PROSE, which is the one place this departs from the
 * sheet it copies. § Design puts the display serif on a mark because a mark IS
 * a name; a specification title is a description of an invention and reads as
 * decoration in a serif.
 */
import { Link } from "@tanstack/react-router";
import { Drawer, DrawerClose, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { PatentDrawingPanel } from "./PatentDrawing";
import { PendingBar, StatusPill } from "./primitives";
import { BoardProceedingsPanel, RecordedDetail, StatusHistory } from "./RecordDetail";
import { SaveRecordButton } from "./SaveRecordButton";
import { ShareButton } from "./ShareButton";
import { WatchButton } from "./WatchButton";
import { usePatentRecord } from "@/hooks/use-ip-data";
import { collapseRepeatedName, statusAdds } from "@/services/display";
import { statusLabel } from "./asset-view";
import { fingerprintOf } from "@/services/watch/fingerprint";
import type { PatentSubjectRow } from "@/services/live/source-status";

/**
 * What the sheet says when the lookup added nothing.
 *
 * FOUR OUTCOMES, FOUR SENTENCES, because the reader can act on the difference.
 * "The register holds nothing under this number" is a statement about the
 * register; "that lookup did not complete" is a statement about prop, and
 * § Live sources rule 6 forbids printing the second as the first — here it
 * would tell somebody an application listed on the screen behind the sheet does
 * not exist.
 */
const OUTCOME_NOTE: Record<"absent" | "unavailable" | "not-configured", string> = {
  absent:
    "The register returned no application under this number. That is the register answering rather than a failed request — what is above came from the search that listed it.",
  unavailable:
    "That lookup did not complete, so nothing further was retrieved — a gap, not a finding about the register. What is above came from the search that listed this application.",
  "not-configured":
    "The patent register could not be reached just now, so no further detail was retrieved. What is above came from the search that listed this application — try again in a moment.",
};

export function PatentRecordSheet({
  row,
  open,
  onOpenChange,
}: {
  row: PatentSubjectRow | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const number = row?.applicationNumber;
  const query = usePatentRecord(number, open);
  const asset = query.data?.outcome === "found" ? query.data.asset : undefined;
  const applicant = row?.applicant ? collapseRepeatedName(row.applicant) : undefined;

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      {/*
        `max-h` plus a scrolling body, not `h-auto`: a record with eight CPC
        classifications and a dozen status events is taller than a phone, and a
        sheet that grows past the viewport pushes its own header off the screen.
      */}
      {/*
        A HEIGHT, NOT A CEILING. `max-h` alone let a short record open a sheet
        under half the screen — the record became a letterbox and Close was the
        first thing in reach. A sheet that always opens at the same reading
        height is one gesture fewer on every record anybody opens, and the body
        scrolls for the long ones exactly as before.
      */}
      <DrawerContent className="h-[88svh] rounded-t-2xl">
        {row ? (
          <div className="mx-auto flex w-full max-w-2xl min-w-0 flex-col overflow-hidden">
            <div className="shrink-0 px-4 pb-3 pt-4 sm:px-6">
              <p className="label-eyebrow">Patent record</p>

              {/*
                The share control sits beside the title, in the header that is
                pinned while the panels scroll. A sheet is opened from a list of
                a hundred; a control below the fold would mean closing the
                record to pass it on.
              */}
              <div className="flex items-start justify-between gap-3">
                <DrawerTitle asChild>
                  <h2 className="mt-1 min-w-0 text-pretty text-lg font-semibold leading-snug tracking-tight text-foreground">
                    {row.title}
                  </h2>
                </DrawerTitle>
                {number ? (
                  // Watch beside share, for the reason `RecordSheet` documents:
                  // this is the surface somebody reaches from a list of a
                  // hundred filings, and it is the one they stopped on.
                  <div className="-mr-1.5 mt-0.5 flex shrink-0 items-center gap-0.5">
                    <SaveRecordButton
                      kind="patent"
                      number={number}
                      label={row.title}
                      owner={query.data?.owner ?? applicant}
                    />
                    <WatchButton
                      kind="patent"
                      number={number}
                      label={row.title}
                      fingerprint={asset ? fingerprintOf(asset, query.data?.owner) : undefined}
                    />
                    <ShareButton
                      path={`/patent/${number}`}
                      label={`Share the record for ${row.title}`}
                    />
                  </div>
                ) : null}
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-2">
                {/*
                  The normalized status once the record is in hand; the
                  register's own words until then. Never absent and never a
                  guess — the row already showed the native status, and the
                  record only ever sharpens it.
                */}
                {asset ? <StatusPill status={asset.status} /> : null}
                {/*
                  ONLY WHAT THE REGISTER ADDS TO THE PILL. This printed the
                  native wording beside the pill unconditionally, so a record
                  whose status normalizes to the pill's own word read
                  "Pending  Pending" — one status stated twice, which looks
                  like a rendering fault rather than like two facts. Three of
                  the five record surfaces already ran it through `statusAdds`
                  and this one did not; § One logo runner, not two.

                  Until the record lands there is no pill, so the register's
                  own words stand alone and are printed whole.
                */}
                {(asset ? statusAdds(row.status, statusLabel(asset.status)) : row.status) ? (
                  <span className="text-xs text-muted-foreground">
                    {asset ? statusAdds(row.status, statusLabel(asset.status)) : row.status}
                  </span>
                ) : null}
              </div>

              <p className="mt-2 text-pretty text-xs leading-snug text-muted-foreground">
                {applicant ? (
                  /*
                    The same hand-off the row itself makes: deciding which
                    company a string means was never possible from the string,
                    and offering the register's own answer is. The sheet closes
                    on the way out, because leaving it open over a page that is
                    navigating away is a sheet with nothing behind it.
                  */
                  <Link
                    to="/"
                    search={{ q: applicant }}
                    onClick={() => onOpenChange(false)}
                    className="link"
                    title={`Resolve “${applicant}” against the registers`}
                  >
                    {applicant}
                  </Link>
                ) : (
                  "applicant not recorded"
                )}
                {number ? <> · application {number}</> : null}
              </p>
            </div>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pb-4 sm:px-6">
              {/*
                THE DRAWING LEADS, AND IT DOES NOT WAIT ON THE RECORD. Two
                separate requests to two separate places — the document endpoint
                needs no credential and the register lookup does — so the
                picture arrives whether or not the record beside it does, and a
                sheet whose lookup failed still shows the reader what the
                invention looks like. It is asked for only while the sheet is
                OPEN: the list behind it holds a hundred rows and each drawing
                costs a whole published document.
              */}
              <PatentDrawingPanel publicationNumber={row.publicationNumber} enabled={open} />

              {query.isPending && number ? (
                // Indeterminate, like every other open request in prop: one
                // round trip that reports no milestones.
                <PendingBar label="Retrieving the register record…" />
              ) : asset ? (
                <>
                  <RecordedDetail asset={asset} />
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
                </>
              ) : (
                <p className="text-pretty text-sm leading-relaxed text-muted-foreground">
                  {number
                    ? OUTCOME_NOTE[
                        query.data?.outcome === "absent" || query.data?.outcome === "not-configured"
                          ? query.data.outcome
                          : "unavailable"
                      ]
                    : "No application number is recorded for this row, and the register is keyed by that number — so there is no record to retrieve."}
                </p>
              )}
            </div>

            {/* The whole footer is the control — see `RecordSheet`. */}
            <DrawerClose asChild>
              <button
                type="button"
                className="focus-ring spring-snappy flex h-14 w-full shrink-0 items-center justify-center rounded-b-2xl border-t border-border text-[15px] font-medium text-foreground transition-colors hover:bg-accent active:bg-accent"
              >
                Close
              </button>
            </DrawerClose>
          </div>
        ) : null}
      </DrawerContent>
    </Drawer>
  );
}
