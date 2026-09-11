/**
 * One mark's register record, slid up over the screen that listed it.
 *
 * WHY A SHEET AND NOT A PAGE, and the history is the argument. A landscape row
 * used to open `tsdr.uspto.gov` in a new tab, which is a correct destination
 * and the wrong gesture: someone scanning twenty marks to answer "is this name
 * taken" is comparing them against each other, and every look at a record cost
 * them their place in the list, a browser chrome, and a trip back. The register
 * is not where that reading happens — prop is.
 *
 * It could not be `/asset/{id}` either, and that is the constraint that shaped
 * this. That route resolves a record out of its owner's PROFILE, because no
 * register offers "fetch one record by prop's canonical id"; a landscape's
 * marks are canonicalized under the synthetic entity `tm-landscape`, which has
 * no profile, so every one of them landed on "Record not found". The sheet is
 * keyed on the SERIAL instead — the handle the index actually keys on — so it
 * needs no owner, no portfolio and no canonical id.
 *
 * THE HEADER RENDERS FROM THE ROW, NOT FROM THE FETCH, and that is deliberate.
 * The landscape already retrieved the mark text, the owner, the status and the
 * classes; making them wait on a second request would blank a sheet for a
 * beat and show the reader nothing they had not already tapped. So what is
 * known appears at once, and only the panels the lookup adds are pending. It
 * also means a lookup that FAILS still leaves a sheet stating everything the
 * landscape knows, rather than an empty box — the fetch adds detail here, it is
 * not the whole content.
 *
 * THE SHEET NO LONGER LINKS OUT TO TSDR, by decision rather than by oversight.
 * It carried an "Open on USPTO TSDR" button on every outcome, on the argument
 * that the authoritative copy should stay one tap away — but the whole point of
 * the sheet is that the reading happens here, and a button offering to leave is
 * an odd thing to put under a record somebody opened in order to stay. The
 * register is still NAMED in the copy where it matters (see `OUTCOME_NOTE`), so
 * a reader who wants to verify a row knows where the authoritative copy lives
 * and that it takes the same serial.
 */
import { Link } from "@tanstack/react-router";
import { Drawer, DrawerClose, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { BucketPill, PendingBar, StatusPill } from "./primitives";
import { statusAdds } from "@/services/display";
import { BoardProceedingsPanel, RecordedDetail, StatusHistory } from "./RecordDetail";
import { SaveRecordButton } from "./SaveRecordButton";
import { ShareButton } from "./ShareButton";
import { WatchButton } from "./WatchButton";
import { useMarkRecord } from "@/hooks/use-ip-data";
import { fingerprintOf } from "@/services/watch/fingerprint";
import type { LandscapeMark } from "@/services/mark-landscape";

/**
 * What the sheet says when the lookup added nothing, per outcome.
 *
 * FOUR SENTENCES, NOT ONE, because the four are four different facts and the
 * reader can act on the difference. "The index holds nothing under this serial"
 * is a statement about the register; "that lookup did not complete" is a
 * statement about prop, and § Live sources rule 6 is exactly the rule that
 * forbids printing the second as the first — here it would tell somebody a mark
 * on the screen behind the sheet does not exist.
 */
const OUTCOME_NOTE: Record<"absent" | "unpresentable" | "unavailable", string> = {
  absent:
    "The index holds no record under this serial number. That is the index answering, not a failed request — but TSDR is the authoritative copy and takes the same number.",
  unpresentable:
    "The index holds this serial but publishes no mark text and owner for it, so Bird has nothing to build a record from. A design-only mark is registered as a picture with no wording, which is one way this happens.",
  unavailable:
    "That lookup did not complete, so nothing was retrieved for it — a gap, not a finding about the register. What is above came from the search that listed this mark.",
};

/** The landscape's own words for a bucket, so the chip reads as the row did. */
const BUCKET_LABEL: Record<LandscapeMark["status"], string> = {
  active: "registered",
  pending: "pending",
  inactive: "dead",
  undetermined: "status undetermined",
};

export function RecordSheet({
  mark,
  open,
  onOpenChange,
}: {
  mark: LandscapeMark | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const serial = mark?.serialNumber;
  const query = useMarkRecord(serial, open);
  const asset = query.data?.outcome === "found" ? query.data.asset : undefined;

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      {/*
        `max-h` plus a scrolling body, not `h-auto`: a record with a long
        goods-and-services recitation and a dozen status events is taller than a
        phone, and a sheet that grows past the viewport pushes its own header
        off the top of the screen.
      */}
      {/*
        A HEIGHT, NOT A CEILING. `max-h` alone let a short record open a sheet
        under half the screen — the record became a letterbox and Close was the
        first thing in reach. A sheet that always opens at the same reading
        height is one gesture fewer on every record anybody opens, and the body
        scrolls for the long ones exactly as before.
      */}
      <DrawerContent className="h-[88svh] rounded-t-2xl">
        {mark ? (
          <div className="mx-auto flex w-full max-w-2xl min-w-0 flex-col overflow-hidden">
            <div className="shrink-0 px-4 pb-3 pt-4 sm:px-6">
              <p className="label-eyebrow">Trademark record</p>
              {/*
                A mark IS a name — three words, the thing itself — which is why
                § Design puts the display serif on it. The patent branch the
                record page carries has no counterpart here: this sheet is only
                ever opened from a mark landscape.
              */}
              {/*
                The share control sits beside the mark, in the header that is
                pinned while the panels scroll. A sheet is opened from a list of
                twenty; a control below the fold would mean closing the record
                to pass it on.

                A row with no serial has nothing to point at — the same reason
                it opens no sheet in the first place — so there is no button.
              */}
              <div className="flex items-start justify-between gap-3">
                <DrawerTitle asChild>
                  <h2 className="display mt-1 min-w-0 text-pretty text-2xl font-normal leading-tight text-foreground">
                    {mark.text}
                  </h2>
                </DrawerTitle>
                {serial ? (
                  /*
                    WATCH SITS BESIDE SHARE, AND THE SHEET IS WHERE IT MATTERS
                    MOST. This is the surface somebody reaches from a landscape
                    of twenty rows — the record they stopped on is the one they
                    want to hear about — and the standalone page is the one they
                    arrive at from a link. It was on the page and not here,
                    which is § One logo runner, not two arriving at the record
                    surfaces: a control added to two of five.

                    The fingerprint comes from the RECORD once the fetch lands,
                    so the baseline is what the register says right now. Before
                    then it is absent, and the sweep's first read sets it —
                    which is why watching works the instant the sheet opens
                    rather than waiting on the panels below.
                  */
                  <div className="-mr-1.5 mt-0.5 flex shrink-0 items-center gap-0.5">
                    <SaveRecordButton
                      kind="mark"
                      number={serial}
                      label={mark.text}
                      owner={query.data?.owner ?? mark.owner}
                    />
                    <WatchButton
                      kind="mark"
                      number={serial}
                      label={mark.text}
                      fingerprint={asset ? fingerprintOf(asset, query.data?.owner) : undefined}
                    />
                    <ShareButton
                      path={`/mark/${serial}`}
                      label={`Share the record for ${mark.text}`}
                    />
                  </div>
                ) : null}
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-2">
                {/*
                  The precise normalized status once the record is in hand; the
                  landscape's own bucket until then. The chip is never absent
                  and never guesses: the bucket is what the row the reader
                  tapped already showed, and the record only ever sharpens it
                  ("pending" becomes "allowed"), never contradicts it.
                */}
                {asset ? (
                  <StatusPill status={asset.status} />
                ) : (
                  <BucketPill bucket={mark.status} label={BUCKET_LABEL[mark.status]} />
                )}
                {/* Only what the register's wording adds to the pill — see `statusAdds`. */}
                {statusAdds(mark.nativeStatus, BUCKET_LABEL[mark.status]) ? (
                  <span className="text-xs text-muted-foreground">
                    {statusAdds(mark.nativeStatus, BUCKET_LABEL[mark.status])}
                  </span>
                ) : null}
              </div>

              <p className="mt-2 text-pretty text-xs leading-snug text-muted-foreground">
                {mark.owner ? (
                  /*
                    The same hand-off the row itself makes. Deciding which
                    company a string means was never possible from the string;
                    offering the register's own answer is. Closing the sheet on
                    the way out, because leaving it open over a page that is
                    navigating away is a sheet with nothing behind it.
                  */
                  <Link
                    to="/"
                    search={{ q: mark.owner }}
                    onClick={() => onOpenChange(false)}
                    className="link"
                    title={`Resolve “${mark.owner}” against the registers`}
                  >
                    {mark.owner}
                  </Link>
                ) : (
                  "owner not recorded"
                )}
                {serial ? <> · serial {serial}</> : null}
              </p>
            </div>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pb-4 sm:px-6">
              {query.isPending && serial ? (
                /*
                  Indeterminate, like every other open request in prop: this is
                  one server round-trip that reports no milestones, and a bar
                  creeping upward on a timer is a number nobody measured.
                */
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
                  {serial
                    ? OUTCOME_NOTE[
                        query.data?.outcome === "absent" || query.data?.outcome === "unpresentable"
                          ? query.data.outcome
                          : "unavailable"
                      ]
                    : "No serial number is recorded for this mark, and the index is keyed by serial — so there is no record to retrieve and nothing to link to. TSDR takes a serial and no other handle."}
                </p>
              )}
            </div>

            {/*
              THE WHOLE FOOTER IS THE CONTROL, not a small button centred in it.

              With the TSDR link gone this row has a single job, and a ~70px
              button floating in a 390px strip left the rest of that strip
              looking like part of the same affordance and doing nothing —
              which is the worst version of a dismiss control, because the
              obvious place to jab a thumb is the wide empty area beside the
              word rather than the word itself.

              So the row IS the button: full width, its own hairline, and a
              56px target — this is the way out of a panel covering the whole
              screen, not a tertiary action in a dense row. The accessibility
              tree still sees one control, because there is only one.

              `rounded-b-2xl` matches `DrawerContent`, so the press wash cannot
              paint square corners over the sheet's rounded bottom edge.
            */}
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
