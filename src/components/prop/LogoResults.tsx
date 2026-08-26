/**
 * What a logo search found, one block per image.
 *
 * WHAT THIS RENDERING IS CAREFUL ABOUT, in order of how much damage getting it
 * wrong would do:
 *
 * 1. **It reports a finding, never a verdict.** It shows both drawings, what
 *    they have in common, and the codes a USPTO examiner assigned to each. It
 *    never says a mark is too close to file, that anyone would be confused, or
 *    that anything infringes — those turn on goods, trade channels and mark
 *    strength under a multi-factor legal test, on evidence prop does not hold.
 *    A reader draws the conclusion; prop lays out the evidence.
 * 2. **It states its denominator.** prop searches its own index of the
 *    register, which is always partial. An empty result means "nothing in the
 *    indexed set", never "nothing registered" — so a row with no matches prints
 *    the coverage that produced it rather than a bare "none found".
 * 3. **Every row is tied to the file it came from.** A batch of twenty logos
 *    that merged into one ranked list would be unreadable: the reader could not
 *    tell which mark answered which upload. The image sits beside its own
 *    result, always.
 */
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";
import { describeCode } from "@/services/live/design-codes";
import { describeHolding } from "@/services/live/mark-holders";
import type { BatchMatch, BatchRow, RowState } from "@/hooks/use-logo-batch";
import type { IndexCoverage } from "@/services/account/design-index";

/** How many matches one row shows before it stops. */
const SHOWN_PER_ROW = 10;

/**
 * A design code, in ink rather than in a status colour.
 *
 * A SHARED CODE IS NOT A STATUS, AND IT WAS DRAWN LIKE ONE. `shared` carried
 * `border-positive/45 bg-positive/8 text-positive-foreground` — the green that
 * means REGISTERED on every other screen in prop. So a dead mark could show
 * four green chips and read as live at a glance, on the one screen where the
 * reader is scanning dozens of rows for exactly that.
 *
 * § Design's rule is that a hue on these screens encodes a register fact or
 * nothing. The codes take the accent ink; the only hue left in a row is the dot
 * beside the mark's own status.
 *
 * The two weights stay, because they mean something: `shared` is the exact
 * section prop searched on, `weak` is the same figure under a neighbouring
 * division — real evidence and weaker evidence, per USPTO's four-sided grid.
 */
export function CodeChip({ code, tone }: { code: string; tone: "own" | "shared" | "weak" }) {
  const name = describeCode(code);
  return (
    <span
      title={name}
      className={cn(
        "num rounded border px-1.5 py-px text-[11px] leading-relaxed",
        tone === "own" && "border-primary/35 text-primary",
        tone === "shared" && "border-border-strong font-medium text-primary",
        tone === "weak" && "border-border text-muted-foreground",
      )}
    >
      {code}
    </span>
  );
}

export function Drawing({ src, alt, className }: { src: string; alt: string; className?: string }) {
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
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="max-h-full max-w-full object-contain mix-blend-multiply"
        />
      )}
    </div>
  );
}

/**
 * One ranked mark from the indexed set.
 *
 * THE UPLOAD IS NOT IN HERE, AND THAT IS THE WHOLE CHANGE. Every row used to
 * open with a thumbnail of the image the reader had just dropped, then "vs",
 * then the register drawing — the same picture repeated in all thirty-six rows,
 * spending about ninety pixels of each one restating the one thing on screen
 * nobody could have forgotten. It is shown once now, in the subject bar above
 * the list, where it stays visible while the list scrolls.
 *
 * What that width buys is the text. "Mdmaio Incorp Educacional L…" and "8565…"
 * are what the old row could fit: the owner is how a reader decides whether a
 * hit matters and the serial is the handle for everything downstream, and
 * neither survives being clipped. Mark, owner, status and serial each take a
 * line now, and the owner WRAPS rather than truncating.
 *
 * THE RANK IS THE THING THE ROWS COULD NOT SAY. They are ordered by
 * IDF-weighted Jaccard and showed nothing about it, so row thirty looked
 * exactly as considered as row one. It is a position and deliberately not a
 * percentage — the ordering is over the indexed pool rather than the register,
 * and a figure would read as a similarity score prop has not earned.
 */
function MatchRow({ match, rank }: { match: BatchMatch; rank: number }) {
  const rest = [match.status].filter(Boolean);

  return (
    <li className="border-t border-border py-3.5 first:border-t-0 first:pt-0">
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="num w-5 shrink-0 pt-5 text-right text-[13px] font-semibold text-muted-foreground"
        >
          {rank}
        </span>
        <Drawing
          src={match.drawingUrl}
          alt={`Registered drawing for ${match.wordMark ?? match.serialNumber}`}
          className="size-16"
        />

        <div className="min-w-0 flex-1">
          <p className="text-pretty text-sm font-semibold leading-snug text-foreground">
            {match.wordMark ?? "Design only — no word mark"}
          </p>
          {/*
            THE OWNER WRAPS. It was on one clipped line with the serial, which
            is the pair a reader most needs whole. Two lines is the cap: an
            owner string long enough to run past that is one prop is quoting
            verbatim from the register, and the title carries the rest.
          */}
          <p className="mt-0.5 line-clamp-2 text-pretty text-xs leading-snug text-muted-foreground">
            {match.ownerName ?? "Owner not recorded"}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
            {match.status ? (
              <span
                aria-hidden
                className={cn("swatch size-1.5 shrink-0 rounded-full", statusDot(match))}
              />
            ) : null}
            {rest.length > 0 ? <span>{rest.join(" · ")}</span> : null}
            <span className="num">
              {rest.length > 0 ? "· " : ""}
              {match.serialNumber}
            </span>
          </p>

          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {match.shared.section.map((code) => (
              <CodeChip key={code} code={code} tone="shared" />
            ))}
            {match.shared.division.map((code) => (
              <CodeChip key={code} code={code} tone="weak" />
            ))}
          </div>

          {match.visual && match.visual.sharedTraits.length > 0 ? (
            <div className="mt-2 text-xs leading-relaxed">
              <p className="text-pretty text-foreground">
                <span className="text-muted-foreground">Both show</span>{" "}
                {match.visual.sharedTraits.join("; ")}
              </p>
              {match.visual.differences.length > 0 ? (
                <p className="mt-0.5 text-pretty text-muted-foreground">
                  Differ: {match.visual.differences.join("; ")}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </li>
  );
}

/**
 * The one hue a row is allowed, and it encodes the register's own status.
 *
 * Read off the words the index publishes rather than re-derived, because this
 * is presentation: a mark prop could not resolve gets the neutral, which is the
 * same ladder `MarkLandscape` uses — black is a settled fact, grey is one prop
 * could not settle.
 */
function statusDot(match: BatchMatch): string {
  const status = (match.status ?? "").toLowerCase();
  if (/regist|renew|section 8|acknowledg/.test(status)) return "bg-positive";
  if (/pend|publish|opposit|extension|examin|intent/.test(status)) return "bg-warning";
  if (/dead|cancel|abandon|expir/.test(status)) return "bg-dead";
  return "bg-muted-foreground";
}

const STEP_LABEL: Partial<Record<RowState, string>> = {
  queued: "Waiting its turn…",
  reading: "Reading the image…",
  searching: "Searching Bird’s design index…",
  comparing: "Comparing drawings side by side…",
};

/** What prop read from the picture, and the codes USPTO’s manual gives it. */
/**
 * Who the register records as holding the names read out of a screenshot.
 *
 * The answer to the question such a picture actually raises. It states what the
 * register RECORDS and stops there — never that a company does or does not own
 * a name, which is a legal conclusion on evidence prop does not hold.
 */
function Holdings({ row }: { row: BatchRow }) {
  if (row.holdings.length === 0) return null;

  return (
    <div className="mt-3 rounded-md bg-muted/40 p-3">
      <p className="label-eyebrow">What Bird read, and who the register says holds it</p>

      {/*
        The heading and address prop transcribed, so a reader can confirm it
        read the right picture before weighing what follows. The URL is shown,
        never followed: prop does not retrieve the page.
      */}
      {row.reading?.reading.headline || row.reading?.reading.sourceUrl ? (
        <div className="mt-2">
          {row.reading.reading.headline ? (
            <p className="text-xs leading-relaxed">“{row.reading.reading.headline}”</p>
          ) : null}
          {row.reading.reading.sourceUrl ? (
            <p className="num mt-0.5 text-xs text-muted-foreground">
              {row.reading.reading.sourceUrl}
            </p>
          ) : null}
        </div>
      ) : null}

      <ul className="mt-2 space-y-3">
        {row.holdings.map((holding) => (
          <li key={holding.brand} className="min-w-0">
            <p className="text-xs leading-relaxed">
              <span className="font-medium">{holding.brand}</span>
              {holding.claimedOwner ? (
                <span className="text-muted-foreground"> · read beside {holding.claimedOwner}</span>
              ) : null}
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
              {describeHolding(holding)}
            </p>

            {/*
              WHICH company? A recorded owner is a NAME, and several unrelated
              businesses share one — which is exactly why the match above is
              three-state rather than a yes. Each name links into prop's own
              entity resolution, where the register's candidates are ranked and
              a reader picks. Resolving it from a string was never possible;
              handing over the resolution is.
            */}
            {holding.owners.length > 0 ? (
              <p className="mt-1 text-xs leading-relaxed">
                <span className="text-muted-foreground">Resolve: </span>
                {holding.owners.slice(0, 4).map((owner, index) => (
                  <span key={owner}>
                    {index > 0 ? <span className="text-muted-foreground">, </span> : null}
                    <Link to="/" search={{ q: owner }} className="link">
                      {owner}
                    </Link>
                  </span>
                ))}
              </p>
            ) : null}

            {/*
              The marks themselves, so the sentence above can be checked. Capped
              — a common word returns plenty and the point is the owners, not an
              exhaustive list.
            */}
            {holding.assets.length > 0 ? (
              <ul className="mt-1.5 space-y-0.5">
                {holding.assets.slice(0, 5).map((asset) => (
                  <li key={asset.id} className="num text-xs text-muted-foreground">
                    {asset.title} · {asset.applicationNumber ?? asset.authoritativeIdentifier} ·{" "}
                    {asset.status}
                  </li>
                ))}
                {holding.assets.length > 5 ? (
                  <li className="text-xs text-muted-foreground">
                    and <span className="num">{holding.assets.length - 5}</span> more
                  </li>
                ) : null}
              </ul>
            ) : null}
          </li>
        ))}
      </ul>

      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        Searched by mark text in the US register only. A mark held through a subsidiary under
        another name, licensed, or relied on unregistered will not appear here.
      </p>
    </div>
  );
}

function Reading({ row }: { row: BatchRow }) {
  if (!row.reading) return null;
  return (
    <div className="mt-3 rounded-md bg-muted/40 p-3">
      <p className="label-eyebrow">What Bird read, and how USPTO codes it</p>
      <ul className="mt-1.5 space-y-1">
        {row.reading.elements.map((element) => (
          <li key={element.term} className="text-xs leading-relaxed">
            <span className="font-medium text-foreground">{element.term}</span>{" "}
            <span className="text-muted-foreground">({element.confidence})</span>
            {element.hits.length > 0 ? (
              <span className="ml-1 inline-flex flex-wrap gap-1 align-middle">
                {element.hits.map((hit) => (
                  <CodeChip key={hit.code} code={hit.code} tone="own" />
                ))}
              </span>
            ) : (
              <span className="ml-1 text-muted-foreground">— no code in USPTO&rsquo;s manual</span>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        Bird describes the picture in plain words; every code comes back from USPTO&rsquo;s own
        Design Search Code Manual. If a word above is wrong, the codes under it are the ones to
        discount.
      </p>
    </div>
  );
}

/**
 * The denominator, printed with every answer.
 *
 * This is the load-bearing sentence on the whole screen. prop searched its own
 * partial copy of the register, and a confident empty answer to "is my logo too
 * close to something?" is the most damaging thing this product could say.
 */
export function CoverageLine({ coverage }: { coverage: IndexCoverage }) {
  return (
    <p className="mt-3 border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
      Searched <span className="num text-foreground">{coverage.classified}</span> design-classified
      marks in prop&rsquo;s index
      {coverage.classes.length > 0 ? ` for class ${coverage.classes.join(", ")}` : ""}
      {coverage.refreshedAt ? `, last refreshed ${coverage.refreshedAt.slice(0, 10)}` : ""}. That
      index is a partial copy of the register, so nothing here rules out a mark it has not reached.
      This is a comparison of appearance and classification only — not advice on whether a mark can
      be registered, and not a determination that anything infringes.
    </p>
  );
}

function RowBlock({ row, showLabel }: { row: BatchRow; showLabel: boolean }) {
  const busy = row.state === "reading" || row.state === "searching" || row.state === "comparing";
  const step = STEP_LABEL[row.state];

  return (
    <li className="border-t border-border pt-4 first:border-t-0 first:pt-0">
      {/*
        THE SUBJECT BAR. One thumbnail for the whole run, and it STAYS ON SCREEN
        while the list scrolls — which is what makes taking it out of the rows an
        improvement rather than a removal. A reader comparing thirty-six register
        drawings against their own logo needs it in view; they do not need it
        thirty-six times.

        `top-0` against the page rather than a scroller: this list is the page.
      */}
      <div className="sticky top-0 z-10 -mx-1 flex items-start gap-3 bg-background/95 px-1 py-2 backdrop-blur-sm">
        <Drawing src={row.image.preview} alt={row.image.label} className="size-14" />
        <div className="min-w-0 flex-1 basis-40">
          {showLabel ? (
            <p className="truncate text-sm font-medium text-foreground">{row.image.label}</p>
          ) : null}
          {step ? (
            <p
              className={cn(
                "flex items-center gap-1.5 text-xs text-muted-foreground",
                showLabel && "mt-0.5",
              )}
              role="status"
            >
              {busy ? <Loader2 aria-hidden className="size-3 animate-spin" /> : null}
              {step}
            </p>
          ) : null}
          {row.state === "done" && row.matches.length > 0 ? (
            <p className={cn("text-xs text-muted-foreground", showLabel && "mt-0.5")}>
              <span className="num text-foreground">{row.matches.length}</span> indexed mark
              {row.matches.length === 1 ? "" : "s"} share a design element
            </p>
          ) : null}
          {row.message ? (
            <p
              className={cn("text-xs leading-relaxed text-muted-foreground", showLabel && "mt-0.5")}
            >
              {row.message}
            </p>
          ) : null}
          {row.state === "done" && row.matches.length === 0 && !row.message ? (
            <p
              className={cn("text-xs leading-relaxed text-muted-foreground", showLabel && "mt-0.5")}
            >
              No mark in the indexed set carries any of these design codes. That is a statement
              about Bird&rsquo;s index, not about the register.
            </p>
          ) : null}
        </div>
      </div>

      <Reading row={row} />
      <Holdings row={row} />

      {row.matches.length > 0 ? (
        <ul className="mt-3">
          {row.matches.slice(0, SHOWN_PER_ROW).map((match, index) => (
            <MatchRow key={match.serialNumber} match={match} rank={index + 1} />
          ))}
        </ul>
      ) : null}

      {row.matches.length > SHOWN_PER_ROW ? (
        <p className="mt-1 text-xs text-muted-foreground">
          {/*
            The TRUE match count, not the number retrieved. The cap is 200 and
            an upload can match thousands; printing the cap read as a fact about
            the register when it was an artifact of the query.
          */}
          Showing the closest <span className="num">{SHOWN_PER_ROW}</span> of the{" "}
          <span className="num">{row.matches.length}</span> prop ranked
          {row.totalMatched > row.matches.length ? (
            <>
              , from <span className="num">{row.totalMatched.toLocaleString()}</span> indexed marks
              that share a design element
            </>
          ) : (
            " marks that share a design element"
          )}
          .
        </p>
      ) : null}

      {row.state === "done" && row.coverage ? <CoverageLine coverage={row.coverage} /> : null}
    </li>
  );
}

/**
 * Every image's result.
 *
 * The file name is shown only when there is more than one, because a single
 * upload's name adds nothing beside its own thumbnail.
 */
export function LogoResults({ rows }: { rows: BatchRow[] }) {
  if (rows.length === 0) return null;
  return (
    <ul className="mt-4 space-y-4">
      {rows.map((row, index) => (
        <RowBlock key={`${row.image.label}-${index}`} row={row} showLabel={rows.length > 1} />
      ))}
    </ul>
  );
}
