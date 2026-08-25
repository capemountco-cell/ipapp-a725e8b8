/**
 * Patents whose TITLE contains what was searched.
 *
 * Runs only when the input named patents — "iPod design patents" — so this
 * panel is prop acting on a qualifier it already told the reader it had seen,
 * rather than a search nobody asked for.
 *
 * IT SAYS WHAT A TITLE SEARCH CAN AND CANNOT DO, because the honest answer is
 * unintuitive and a reader will otherwise conclude prop is broken. A US design
 * patent is titled by the ARTICLE rather than the product — 37 CFR 1.153
 * requires it — so Apple's iPod design patents are called "Electronic device"
 * and contain the word iPod nowhere. An empty result for a PRODUCT NAME is the
 * register being consistent, not prop failing, and the entity list underneath
 * is the route that answers that question.
 */
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import type { PatentSubjectResult, PatentSubjectRow } from "@/services/live/source-status";
import { splitByRecordedOwner } from "@/services/live/brand-owner";
import { normalizeOwnerName } from "@/services/normalize";
import { Panel, PendingBar } from "./primitives";
import { PatentRecordSheet } from "./PatentRecordSheet";

export function PatentSubject({
  term,
  owner,
  result,
  isPending,
}: {
  term: string;
  /**
   * The company the trademark register records as owning this brand, when one
   * dominates. Their filings lead; everyone else's move below a divider.
   *
   * WITHOUT IT THE LIST LED WITH A STRANGER. 42 US applications carry "iPod" in
   * their title and the first on screen was MODALITY, LLC's — a real record, a
   * correct hit, and not what anybody typing "iPod patents" meant. The fact
   * that says so was already on the page.
   */
  owner?: string | undefined;
  /** `null` means prop could not look — never "there are no patents". */
  result: PatentSubjectResult | null | undefined;
  isPending: boolean;
}) {
  /*
    ONE SHEET FOR THE WHOLE PANEL, NOT ONE PER ROW — the rule the mark landscape
    already states. A hundred rows would mount a hundred portals, overlays and
    focus traps to have at most one open. The open row is kept while the sheet
    closes, so the panel is not emptied mid-slide.
  */
  const [openRow, setOpenRow] = useState<PatentSubjectRow | undefined>(undefined);
  const [sheetOpen, setSheetOpen] = useState(false);
  const openRecord = (row: PatentSubjectRow) => {
    setOpenRow(row);
    setSheetOpen(true);
  };
  const sheet = <PatentRecordSheet row={openRow} open={sheetOpen} onOpenChange={setSheetOpen} />;
  if (isPending) {
    return (
      <Panel>
        <p className="label-eyebrow">Patents titled “{term}”</p>
        <PendingBar label={`Searching patent titles for “${term}”…`} />
      </Panel>
    );
  }

  /*
   * NOT CHECKED, and said as such. The reader asked for patents specifically,
   * so "none" and "prop could not look" are the two answers that must never be
   * confused — § Live sources rule 6 where it does the most damage.
   */
  if (result === null || result === undefined) {
    return (
      <Panel>
        <p className="label-eyebrow">Patents titled “{term}”</p>
        <p className="mt-2 text-sm text-foreground">Not checked.</p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          The patent register did not answer, so this is a gap rather than a result. The companies
          below were resolved from the trademark register and are unaffected.
        </p>
      </Panel>
    );
  }

  const { records, totalAvailable, truncated } = result;
  const { held, others } = splitByRecordedOwner(records, owner, normalizeOwnerName);

  return (
    <>
      <Panel {...(records.length ? { className: "p-0" } : {})}>
        {records.length === 0 ? (
          <>
            <p className="label-eyebrow">Patents titled “{term}”</p>
            <p className="mt-2 text-sm text-foreground">
              No US patent application has this in its title.
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              That is often the register rather than an absence: a US design patent is titled by the
              ARTICLE, not the product, so a product name usually appears in no title at all. Open
              the company below to see the patents it holds.
            </p>
          </>
        ) : (
          <>
            <div className="p-4 sm:p-5">
              <div className="flex items-baseline justify-between gap-3">
                <p className="label-eyebrow">Patents titled “{term}”</p>
                <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                  {totalAvailable}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                US patent applications whose title contains “{term}”
                {truncated ? `, showing the first ${String(records.length)}` : ""}.{" "}
                {held.length > 0
                  ? `${String(held.length)} ${held.length === 1 ? "is" : "are"} the brand owner's own. `
                  : ""}
                A title search finds subjects, not product names — a design patent is titled by the
                article it covers.
              </p>
            </div>
            {/*
            THE OWNER'S OWN FILINGS LEAD. Sorting is all this needed — an
            applicant either normalizes to the brand owner's key or it does not
            — so there is no ranking here to disagree with and no request spent.
          */}
            {held.length > 0 ? <PatentRows rows={held} onOpen={openRecord} /> : null}
            {others.length > 0 ? (
              <>
                {held.length > 0 ? (
                  <p className="border-t border-border bg-secondary/40 px-4 py-2 text-[11px] leading-relaxed text-muted-foreground sm:px-5">
                    {/*
                    KEPT, NOT HIDDEN, and said plainly. A third party filing
                    around somebody's brand is one of the more decision-relevant
                    records this product can surface.
                  */}
                    Other applicants with “{term}” in a title — {others.length} of them. A title can
                    name a product it does not belong to.
                  </p>
                ) : null}
                <PatentRows rows={others} onOpen={openRecord} />
              </>
            ) : null}
          </>
        )}
      </Panel>
      {sheet}
    </>
  );
}

function PatentRows({
  rows,
  onOpen,
}: {
  rows: PatentSubjectRow[];
  onOpen: (row: PatentSubjectRow) => void;
}) {
  return (
    <ul className="divide-y divide-border border-t border-border">
      {rows.map((row) => (
        /*
          THE ROW OPENS A SHEET, NOT A PAGE, and that is the same correction the
          mark landscape already made. A link to `/patent/$applicationNumber` is
          a correct destination and the wrong gesture: somebody reading down a
          hundred of an applicant's filings is comparing them against each
          other, and navigating away costs them their place in a list they
          cannot cheaply re-reach. The page still exists — it is what the
          sheet's share control points at.

          Stretched-target pattern, like a landscape row: the TITLE is the
          control and its `::after` covers the row, so the accessibility tree
          sees one per row, and the applicant sits on `z-10` because nesting a
          link inside a button is invalid.
        */
        <li key={row.applicationNumber} className="relative p-4 sm:p-5">
          <p className="text-sm font-medium leading-snug text-foreground">
            {row.applicationNumber ? (
              <button
                type="button"
                onClick={() => onOpen(row)}
                className="focus-ring rounded-sm text-left underline-offset-2 after:absolute after:inset-0 hover:underline"
              >
                {row.title}
              </button>
            ) : (
              row.title
            )}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {/*
              The applicant hands off to prop's own entity resolution, the same
              move a landscape row makes for an owner. A subject search has no
              profile to link to — the records carry the synthetic
              `patent-subject` id — so `/asset/{id}` would land on "record not
              found".
            */}
            <Link to="/" search={{ q: row.applicant }} className="link relative z-10">
              {row.applicant}
            </Link>
            {row.filingDate ? (
              <>
                {" · filed "}
                <span className="tabular-nums">{row.filingDate.slice(0, 4)}</span>
              </>
            ) : null}
            {row.status ? ` · ${row.status}` : ""}
          </p>
          <p className="num mt-0.5 text-[11px] text-muted-foreground">{row.applicationNumber}</p>
        </li>
      ))}
    </ul>
  );
}
