/**
 * A list of patent applications, wherever prop shows one.
 *
 * ONE COPY, NOT TWO — § One logo runner, not two, arriving at the patent
 * panels. `PatentSubject` and `BrandPatents` each carried their own version of
 * this list, identical but for one line, and they had already drifted before
 * this was written: the stretched-target comment was in both, the kind label
 * was in one, and every future correction would have had to be made twice with
 * only one of them on screen while it was tested. The drawing thumbnail is the
 * change that made it plain — a fix worth making is a fix worth making once.
 *
 * The two callers still differ in exactly one thing and it is a real
 * difference: a SUBJECT search returns filings from many applicants, so each
 * row names its own; a BRAND panel is one applicant's portfolio, so naming them
 * per row would print the same company a hundred times. A panel chooses WHICH
 * facts a row carries; it does not get its own opinion about how a row looks.
 */
import { Link } from "@tanstack/react-router";
import { PatentDrawingThumb } from "./PatentDrawing";
import type { BrandPatentRow, PatentSubjectRow } from "@/services/live/source-status";

const KIND_LABEL: Record<string, string> = {
  design: "Design",
  plant: "Plant",
  utility: "Utility",
};

export function PatentRows({
  rows,
  onOpen,
  showApplicant = false,
}: {
  rows: readonly (PatentSubjectRow | BrandPatentRow)[];
  onOpen: (row: PatentSubjectRow) => void;
  /** One applicant's portfolio prints the applicant once, above the list. */
  showApplicant?: boolean;
}) {
  /*
    THE COLUMN IS NOT RESERVED FOR ROWS THAT CANNOT FILL IT, AND THE FIRST RULE
    HERE HAD THAT BACKWARDS. It reserved the slot for EVERY row as soon as ANY
    row carried a publication number, to keep one left edge — measured on a
    four-row mixed list, where rendering it per row gave three different left
    edges and read as a broken layout.

    Measured instead on a real portfolio it is the worse failure by a long way.
    An applicant's filings come back newest first, and a recently filed
    application has not published, so it has no document and can never have a
    picture: Apple's list opened on a full phone screen of rows that were all
    "Docketed New Case", every one of them indented behind 56px of nothing,
    because one row somewhere below them did carry a publication number. A
    ragged edge looks like a layout that slipped; a column of white looks like
    a feature that broke.

    So the slot belongs to the ROW, and `PatentDrawingThumb` gives it up the
    moment it knows there is nothing to put in it — see there for why it holds
    the space while the answer is still open.
  */

  return (
    <ul className="divide-y divide-border border-t border-border">
      {rows.map((row) => {
        const kind = "kind" in row ? row.kind : undefined;

        return (
          /*
            THE ROW OPENS A SHEET, NOT A PAGE, and that is the same correction
            the mark landscape already made. A link to
            `/patent/$applicationNumber` is a correct destination and the wrong
            gesture: somebody reading down a hundred of an applicant's filings
            is comparing them against each other, and navigating away costs them
            their place in a list they cannot cheaply re-reach. The page still
            exists — it is what the sheet's share control points at.

            Stretched-target pattern, like a landscape row: the TITLE is the
            control and its `::after` covers the row, so the accessibility tree
            sees one per row, and the applicant sits on `z-10` because nesting a
            link inside a button is invalid.
          */
          /*
            `gap` costs nothing when the thumbnail renders nothing: a flex
            container with one child has no gap to apply, so a row with no
            picture sits flush against the panel's own padding.
          */
          <li key={row.applicationNumber} className="relative flex gap-3 p-4 sm:gap-4 sm:p-5">
            {/*
              THE DRAWING FIRST, WHERE A READER'S EYE LANDS. It is what
              separates one four-line block of grey text from the next in a list
              of a hundred filings, and it is the one thing here that says what
              the invention IS — and it takes no space at all on a row that has
              nothing to show, which is most of a recent portfolio.
            */}
            <PatentDrawingThumb publicationNumber={row.publicationNumber} />

            {/*
              `min-w-0`, because a flex item will not shrink below its content
              and a long specification title would otherwise widen the page —
              § Design names this trap and it is still the one that keeps
              landing.
            */}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium leading-snug text-foreground">
                {row.applicationNumber ? (
                  <button
                    type="button"
                    onClick={() => {
                      onOpen(row);
                    }}
                    className="focus-ring rounded-sm text-left underline-offset-2 after:absolute after:inset-0 hover:underline"
                  >
                    {row.title}
                  </button>
                ) : (
                  row.title
                )}
              </p>

              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {showApplicant ? (
                  <>
                    {/*
                      The applicant hands off to prop's own entity resolution,
                      the same move a landscape row makes for an owner. A
                      subject search has no profile to link to — the records
                      carry the synthetic `patent-subject` id — so `/asset/{id}`
                      would land on "record not found".
                    */}
                    <Link to="/" search={{ q: row.applicant }} className="link relative z-10">
                      {row.applicant}
                    </Link>
                    {" · "}
                  </>
                ) : null}
                {/*
                  THE KIND APPEARS ONLY WHEN THE REGISTER STATED ONE. "Kind not
                  stated" was printed on every row of a hundred — an ungranted
                  application outside the design series names none, which is the
                  ordinary case — so the column said nothing a hundred times
                  over. The panel's own coverage line already counts how many
                  could not be told apart.
                */}
                {kind ? `${KIND_LABEL[kind] ?? kind} patent · ` : ""}
                {row.filingDate ? (
                  <>
                    {"filed "}
                    <span className="tabular-nums">{row.filingDate.slice(0, 4)}</span>
                  </>
                ) : null}
                {row.status ? `${row.filingDate ? " · " : ""}${row.status}` : ""}
              </p>

              <p className="num mt-0.5 text-[11px] text-muted-foreground">
                {row.applicationNumber}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
