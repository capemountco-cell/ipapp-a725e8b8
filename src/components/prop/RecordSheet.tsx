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
 * TSDR STAYS ONE TAP AWAY. It is the authoritative copy and the place anyone
 * verifies a row; moving the reading in-app is not a reason to hide it. It sits
 * in the sheet on every outcome, including the failed ones, where it is the
 * only thing prop can still offer.
 */
import { Link } from "@tanstack/react-router";
import { ExternalLink } from "lucide-react";
import { Drawer, DrawerClose, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { BucketPill, PendingBar, StatusPill } from "./primitives";
import { RecordedDetail, StatusHistory } from "./RecordDetail";
import { useMarkRecord } from "@/hooks/use-ip-data";
import { trademarkRecordUrl } from "@/domain/registers";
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
    "The index holds this serial but publishes no mark text and owner for it, so prop has nothing to build a record from. A design-only mark is registered as a picture with no wording, which is one way this happens.",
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
  const tsdr = trademarkRecordUrl(serial);
  const asset = query.data?.outcome === "found" ? query.data.asset : undefined;

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      {/*
        `max-h` plus a scrolling body, not `h-auto`: a record with a long
        goods-and-services recitation and a dozen status events is taller than a
        phone, and a sheet that grows past the viewport pushes its own header
        off the top of the screen.
      */}
      <DrawerContent className="max-h-[88svh] rounded-t-2xl">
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
              <DrawerTitle asChild>
                <h2 className="display mt-1 text-pretty text-2xl font-normal leading-tight text-foreground">
                  {mark.text}
                </h2>
              </DrawerTitle>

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
                {mark.nativeStatus ? (
                  <span className="text-xs text-muted-foreground">{mark.nativeStatus}</span>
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

            <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-border px-4 py-3 sm:px-6">
              {tsdr ? (
                <Button asChild size="sm" variant="outline">
                  <a href={tsdr} target="_blank" rel="noreferrer">
                    Open on USPTO TSDR
                    <ExternalLink aria-hidden />
                  </a>
                </Button>
              ) : null}
              <DrawerClose asChild>
                <Button size="sm" variant="ghost" className="ml-auto">
                  Close
                </Button>
              </DrawerClose>
            </div>
          </div>
        ) : null}
      </DrawerContent>
    </Drawer>
  );
}
