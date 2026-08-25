/**
 * Marks classified under the same USPTO design elements as this one.
 *
 * WHY THE DRAWINGS ARE THE POINT. A similarity figure with nothing behind it is
 * a number this product does not publish. Here the evidence is the artwork
 * itself: two drawings side by side, and between them the classification codes
 * a USPTO examiner assigned to both. A reader who thinks the match is wrong can
 * see that immediately, which is the whole standard prop holds itself to.
 *
 * WHAT THE PANEL MUST NEVER IMPLY. It ranks within a retrieved pool, not within
 * the register — the index cannot be queried by design code, so prop pulls
 * marks from the same Nice class and ranks among those. Every state below
 * carries that denominator, because "the closest marks to yours" and "the
 * closest of two hundred prop looked at" are different claims and only the
 * second one is true.
 */
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";

import { CollapsiblePanel } from "@/components/prop/primitives";
import { cn } from "@/lib/utils";
import type { DesignMatch } from "@/services/live/markbase";
import { useDesignMatches } from "@/hooks/use-ip-data";

/** TSDR's own drawing, with the gap stated when a mark has none published. */
function Drawing({ serial, alt, className }: { serial: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-white p-1",
        className,
      )}
    >
      {failed ? (
        <span className="px-1 text-center text-[10px] leading-tight text-muted-foreground">
          No drawing published
        </span>
      ) : (
        <img
          src={`https://tsdr.uspto.gov/img/${encodeURIComponent(serial)}/large`}
          alt={alt}
          loading="lazy"
          decoding="async"
          // Served from USPTO's host rather than copied into prop, so what the
          // reader sees is the register's own image. `no-referrer` keeps prop's
          // URLs — which carry entity ids — out of USPTO's logs.
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="max-h-full max-w-full object-contain mix-blend-multiply"
        />
      )}
    </div>
  );
}

/**
 * The codes two marks share, coloured by how deep the agreement runs.
 *
 * WEIGHT IS DOING THE WORK, NOT HUE. An exact code match and a shared category
 * are very different evidence and a flat list of numbers cannot tell them
 * apart — but this drew the three tiers in the status GREEN, the status YELLOW
 * and a neutral, which is the register's own vocabulary for registered, pending
 * and unresolved. A dead mark sharing an exact code showed a green chip.
 *
 * § Design's rule is that a hue on these screens encodes a register fact or
 * nothing. The three tiers separate by border weight and ink instead, which is
 * the same ladder `CodeChip` uses on the logo results.
 */
function SharedCodes({ shared }: { shared: DesignMatch["shared"] }) {
  const tiers = [
    {
      codes: shared.section,
      label: "same design code",
      tone: "border-border-strong font-medium text-primary",
    },
    {
      codes: shared.division,
      label: "same division",
      tone: "border-border text-primary",
    },
    {
      codes: shared.category.map((c) => `category ${c}`),
      label: "same category only",
      tone: "border-border text-muted-foreground",
    },
  ].filter((tier) => tier.codes.length > 0);

  if (tiers.length === 0) {
    return <p className="text-[11px] text-muted-foreground">No shared classification.</p>;
  }

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
      {tiers.map((tier) =>
        tier.codes.map((code) => (
          <span
            key={`${tier.label}-${code}`}
            title={tier.label}
            className={cn("num rounded border px-1.5 py-px text-[11px] leading-relaxed", tier.tone)}
          >
            {code}
          </span>
        )),
      )}
    </div>
  );
}

function MatchRow({ match }: { match: DesignMatch }) {
  return (
    <li className="flex items-start gap-3 border-t border-border py-3 first:border-t-0 first:pt-0">
      <Drawing
        serial={match.serialNumber}
        alt={`Drawing for ${match.mark ?? "this mark"}`}
        className="size-16"
      />

      <div className="min-w-0 flex-1 basis-40">
        <p className="truncate text-sm font-medium text-foreground">
          {match.mark ?? "Design only — no word mark"}
        </p>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">
          {match.owner} · <span className="num">{match.serialNumber}</span> · {match.status}
        </p>
        <SharedCodes shared={match.shared} />
      </div>

      {/*
        THE RECORD OPENS HERE, NOT ON TSDR. This was an external-link glyph
        sending the reader to USPTO's own status search — which is the exact
        control `RecordSheet` already removed, for the same reason: somebody
        comparing a row of matches against their own logo is comparing them
        against each other, and a trip to another site costs them their place
        in the list. It was also the only thing on these screens that told a
        reader to go and search somewhere else.

        `/mark/{serial}` did not exist when this was written and does now: it
        resolves a mark from the serial alone, needs no owner and no portfolio,
        and renders the same record detail as every other surface.
      */}
      <Link
        to="/mark/$serial"
        params={{ serial: match.serialNumber }}
        className="focus-ring spring-snappy shrink-0 rounded p-1 text-muted-foreground transition-colors hover:text-foreground"
        aria-label={`Open the record for serial ${match.serialNumber}`}
      >
        <ArrowRight aria-hidden className="size-3.5" />
      </Link>
    </li>
  );
}

export function DesignMatches({ serial, mark }: { serial: string; mark: string | undefined }) {
  /*
   * Requested on open, never on mount. `CollapsiblePanel` keeps its body
   * mounted while closed so that printing carries every section — which means
   * mounting cannot be the trigger, or every record page would spend several
   * metered requests on a panel nobody expanded.
   */
  const [requested, setRequested] = useState(false);
  const { data, isPending, isError } = useDesignMatches(serial, requested);
  const matches = data?.matches ?? [];

  return (
    <CollapsiblePanel
      title="Visually similar marks"
      hint="Marks a USPTO examiner classified under the same design elements."
      // The one collapsible panel here with no `meta` on its shut header, and
      // deliberately: meta exists so folding never hides a fact the reader
      // could otherwise see, and nothing is known about this comparison until
      // it has been fetched. A count on the closed header would be a number
      // invented to satisfy a convention.
      defaultOpen={false}
      onOpenChange={(open) => {
        if (open) setRequested(true);
      }}
    >
      {!requested ? null : isPending ? (
        <p className="text-sm text-muted-foreground" role="status">
          Comparing design classifications…
        </p>
      ) : isError || !data ? (
        <p className="text-sm text-muted-foreground">
          The comparison did not run. This is a limit of the retrieval, not a finding about the
          register — nothing here should be read as “no similar marks exist”.
        </p>
      ) : data.unavailable ? (
        <p className="text-sm leading-relaxed text-muted-foreground">{data.unavailable}</p>
      ) : (
        <>
          <div className="flex items-start gap-3 rounded-md bg-muted/40 p-3">
            <Drawing serial={serial} alt={`Drawing for ${mark ?? serial}`} className="size-20" />
            <div className="min-w-0 flex-1 basis-40">
              <p className="label-eyebrow">This mark’s design codes</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {data.subject.codes.map((code) => (
                  <span
                    key={code}
                    className="num rounded border border-primary/35 px-1.5 py-px text-[11px] leading-relaxed text-primary"
                  >
                    {code}
                  </span>
                ))}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                USPTO classifies every figurative mark into a hierarchy of design elements. These
                codes travel on the record; prop does not assign them.
              </p>
            </div>
          </div>

          {matches.length === 0 ? (
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              Nothing in the <span className="num">{data.poolSize}</span> marks retrieved from{" "}
              {data.classes.length === 1 ? "this class" : "these classes"} shares a design code with
              this one. That is a statement about the pool prop compared, not about the register.
            </p>
          ) : (
            <ul className="mt-3">
              {matches.slice(0, 8).map((match) => (
                <MatchRow key={match.serialNumber} match={match} />
              ))}
            </ul>
          )}

          {/*
            The denominator, stated on the screen rather than in a tooltip.
            Ranked within a per-class sample because the index accepts no
            design-code parameter — so this is the closest of what prop
            retrieved, and saying otherwise would be the confident partial
            answer this product exists not to give.
          */}
          <p className="mt-3 border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
            Ranked against <span className="num text-foreground">{data.poolSize}</span> marks
            retrieved from class{data.classes.length === 1 ? "" : "es"}{" "}
            <span className="num">{data.classes.join(", ")}</span>, of which{" "}
            <span className="num text-foreground">{data.poolWithCodes}</span> carried a design
            classification at all. No register can be searched by design code, so this is the
            closest of what prop retrieved — not of the register. Standard-character marks carry no
            design classification and cannot appear here.
          </p>
        </>
      )}
    </CollapsiblePanel>
  );
}
