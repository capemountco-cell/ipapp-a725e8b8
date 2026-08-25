/**
 * The patents held by the company the register records as owning a BRAND.
 *
 * THIS IS THE PANEL THAT ANSWERS "IPOD DESIGN PATENTS". `PatentSubject` beside
 * it searches TITLES, and a title search cannot reach this: a US design patent
 * is titled by the article it covers (37 CFR 1.153), so Apple's iPod design
 * patents are called "Electronic device". prop used to state that ceiling and
 * point at the company list, leaving the reader to walk the last step by hand.
 *
 * IT NAMES ITS EVIDENCE BEFORE IT NAMES A COMPANY. The link between the two
 * registers is a filing — "APPLE INC. is recorded as owner on 8 of the 10 US
 * marks reading IPOD" — and every figure in that sentence is one printed on the
 * landscape further down the same screen. A model would reach the same answer
 * from memory; this reaches it from records, and says which.
 */
import { Link } from "@tanstack/react-router";
import type { BrandPatentResult } from "@/services/live/source-status";
import { Panel, PendingBar } from "./primitives";

const KIND_LABEL: Record<string, string> = {
  design: "Design",
  plant: "Plant",
  utility: "Utility",
};

export function BrandPatents({
  term,
  basis,
  kind,
  result,
  isPending,
}: {
  term: string;
  /** prop's own sentence about why this company, from `describeBrandOwner`. */
  basis: string;
  /** The kind the input asked for, when it named one. */
  kind?: "design" | "plant" | "utility" | undefined;
  /** `null` means prop could not look — never "this company holds none". */
  result: BrandPatentResult | null | undefined;
  isPending: boolean;
}) {
  const heading = kind ? `${KIND_LABEL[kind] ?? kind} patents` : "Patents held";

  if (isPending) {
    return (
      <Panel>
        <p className="label-eyebrow">{heading}</p>
        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{basis}</p>
        <PendingBar label={`Searching the patent register for “${term}”…`} />
      </Panel>
    );
  }

  /*
    NOT CHECKED. The reader asked for patents by name, so "none" and "prop could
    not look" are the two answers that must never be confused — § Live sources
    rule 6 where it does the most damage.
  */
  if (!result) {
    return (
      <Panel>
        <p className="label-eyebrow">{heading}</p>
        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{basis}</p>
        <p className="mt-2 text-sm text-foreground">Not checked.</p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          The patent register did not answer, so this is a gap rather than a result.
        </p>
      </Panel>
    );
  }

  const { records, retrieved, totalAvailable, unknownKind, entityId, ownerName } = result;

  /*
    THE DENOMINATOR IS STATED BEFORE THE COUNT, because the kind filter narrows
    what prop RETRIEVED rather than the register. "3 design patents" and "3
    among the 100 prop retrieved of 20,431" are different claims, and only the
    second is one prop can make from a page.
  */
  const coverage = kind
    ? `Read from ${String(retrieved)} of the ${String(totalAvailable)} US applications the register records for this applicant.` +
      (unknownKind > 0
        ? ` ${String(unknownKind)} of those name no kind — an application that has not granted outside the design series says nothing either way.`
        : "")
    : `${String(retrieved)} of ${String(totalAvailable)} US applications the register records for this applicant.`;

  return (
    <Panel {...(records.length ? { className: "p-0" } : {})}>
      <div className={records.length ? "p-4 sm:p-5" : ""}>
        <div className="flex items-baseline justify-between gap-3">
          <p className="label-eyebrow">{heading}</p>
          <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
            {records.length}
          </span>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{basis}</p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{coverage}</p>
        {records.length === 0 ? (
          <p className="mt-2 text-sm text-foreground">
            {kind
              ? `None of the applications prop read are ${KIND_LABEL[kind]?.toLowerCase() ?? kind} patents.`
              : "The register records no US patent applications for this applicant."}
          </p>
        ) : null}
        <p className="mt-2 text-xs">
          {/*
            A REAL PROFILE, unlike a subject row. The owner resolved to a live
            `usp:` entity, so this opens the company rather than handing off to
            a search for its own name.
          */}
          <Link to="/profile/$entityId" params={{ entityId }} className="link">
            Open {ownerName}
          </Link>
        </p>
      </div>
      {records.length > 0 ? (
        <ul className="divide-y divide-border border-t border-border">
          {records.map((row) => (
            <li key={row.applicationNumber} className="p-4 sm:p-5">
              {/*
            THE TITLE OPENS THE RECORD, which it could not do until there was a
            record page to open. A patent resolved out of its owner's profile
            has no address of its own — the dead end this file used to document
            — and `/patent/$applicationNumber` resolves one from the number
            alone. Same shape as a landscape row: the record here, the applicant
            handed to entity resolution below.
          */}
              <p className="text-sm font-medium leading-snug text-foreground">
                {row.applicationNumber ? (
                  <Link
                    to="/patent/$applicationNumber"
                    params={{ applicationNumber: row.applicationNumber }}
                    className="underline-offset-2 hover:underline"
                  >
                    {row.title}
                  </Link>
                ) : (
                  row.title
                )}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {row.kind ? `${KIND_LABEL[row.kind] ?? row.kind} patent` : "Kind not stated"}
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
      ) : null}
    </Panel>
  );
}
