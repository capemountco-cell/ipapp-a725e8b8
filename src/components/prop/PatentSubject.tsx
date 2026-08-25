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
import { Link } from "@tanstack/react-router";
import type { PatentSubjectResult } from "@/services/live/source-status";
import { Panel, PendingBar } from "./primitives";

export function PatentSubject({
  term,
  result,
  isPending,
}: {
  term: string;
  /** `null` means prop could not look — never "there are no patents". */
  result: PatentSubjectResult | null | undefined;
  isPending: boolean;
}) {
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

  return (
    <Panel {...(records.length ? { className: "p-0" } : {})}>
      {records.length === 0 ? (
        <>
          <p className="label-eyebrow">Patents titled “{term}”</p>
          <p className="mt-2 text-sm text-foreground">
            No US patent application has this in its title.
          </p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            That is often the register rather than an absence: a US design patent is titled by the
            ARTICLE, not the product, so a product name usually appears in no title at all. Open the
            company below to see the patents it holds.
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
              {truncated ? `, showing the first ${String(records.length)}` : ""}. A title search
              finds subjects, not product names — a design patent is titled by the article it
              covers.
            </p>
          </div>
          <ul className="divide-y divide-border border-t border-border">
            {records.map((row) => (
              <li key={row.applicationNumber} className="p-4 sm:p-5">
                <p className="text-sm font-medium leading-snug text-foreground">{row.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {/*
                    The applicant hands off to prop's own entity resolution, the
                    same move a landscape row makes for an owner. A subject
                    search has no profile to link to — the records carry the
                    synthetic `patent-subject` id — so `/asset/{id}` would land
                    on "record not found".
                  */}
                  <Link to="/" search={{ q: row.applicant }} className="link">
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
                <p className="num mt-0.5 text-[11px] text-muted-foreground">
                  {row.applicationNumber}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}
