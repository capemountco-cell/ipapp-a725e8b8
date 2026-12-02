/**
 * What one register record says, and how it got there.
 *
 * ONE COPY, BECAUSE IT IS RENDERED IN TWO PLACES AND THEY MUST NOT DRIFT.
 * `/asset/$assetId` is the full page; `RecordSheet` is the panel that slides up
 * over a mark landscape. They answer the same question about the same
 * `IpAsset`, and the codebase has already paid for this lesson twice — the two
 * logo runners that drifted on comparison depth and allowance handling, and the
 * two copies of the saved lists where every defect fixed on the landing page
 * stayed on `/saved`.
 *
 * The split is deliberate at the PANEL boundary rather than the page one: a
 * caller chooses which panels to show and supplies the surrounding chrome, and
 * gets no opinion about what a row inside them says.
 *
 * Both take an `IpAsset` and nothing else that has to be resolved. That is what
 * lets the sheet render a mark retrieved by serial alone, with no owning
 * profile to look it up in.
 */
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronDown,
  CircleAlert,
  CircleMinus,
  FileText,
} from "lucide-react";
import { Fragment, type ReactNode, useEffect, useId, useRef, useState } from "react";
import type { IpAsset } from "@/domain/types";
import { cn } from "@/lib/utils";
import { statusEventTone } from "@/services/normalize";
import { getRegister } from "@/domain/registers";
import { Link } from "@tanstack/react-router";
import {
  useOfficeAction,
  useOfficeActionReading,
  useProceedings,
  useProsecution,
} from "@/hooks/use-ip-data";
import { ACTION_READING_DISCLAIMER } from "@/services/live/office-action-reading";
import { boardCaseKind } from "@/services/live/ttab-proceeding";
import {
  TYPE_LABEL,
  partyRole,
  type TtabProceeding,
  type TtabResult,
  describeProceedings,
  limitsOf,
} from "@/services/live/ttab";
import {
  type ActionSummary as ActionSummaryResult,
  type Milestone,
  type ProsecutionResult,
  summariseAction,
} from "@/services/live/tsdr-prosecution";
import { explainStatus, longDate, windowChip } from "@/services/status-explanation";
import type { ResolvedWindow } from "@/services/status-explanation";
import { CollapsiblePanel, KeyValue, Panel, PendingBar, SectionHeading } from "./primitives";
import { Button } from "@/components/ui/button";
import { EVENT_TONE_STYLE, statusLabel } from "./asset-view";

/**
 * Recorded detail as data, so present and absent fields can be separated.
 * `undefined` means the register published nothing for that field — which is a
 * different statement from a value, and gets said differently below.
 *
 * TITLE, ASSET TYPE AND NORMALIZED STATUS ARE DELIBERATELY ABSENT.
 *
 * All three were here and all three restated what the header says twelve pixels
 * above them: "Official title / mark" repeated the h1 verbatim, "Asset type:
 * Patent" repeated the eyebrow, and "Normalized status: pending" repeated the
 * chip — three of the first four rows of this list. Same rule the profile
 * header needed: a line earns its place by saying something the reader has not
 * just read.
 */
function recordFields(
  asset: IpAsset,
  familyLabel?: string | undefined,
): Array<{ label: string; value: string | undefined }> {
  const classes = [...(asset.niceClasses ?? []), ...(asset.cpcClasses ?? [])];
  return [
    { label: "Jurisdiction", value: asset.jurisdiction },
    { label: "Application number", value: asset.applicationNumber },
    { label: "Registration number", value: asset.registrationNumber },
    { label: "Publication / patent number", value: asset.publicationNumber },
    { label: "Filing date", value: asset.filingDate },
    {
      label: asset.type === "patent" ? "Grant date" : "Registration date",
      value: asset.registrationDate,
    },
    { label: "Priority date", value: asset.priorityDate },
    {
      label: asset.type === "trademark" ? "Nice classes" : "CPC classifications",
      value: classes.length ? classes.join(", ") : undefined,
    },
    { label: "Patent family", value: familyLabel },
  ];
}

export function RecordedDetail({
  asset,
  familyLabel,
}: {
  asset: IpAsset;
  familyLabel?: string | undefined;
}) {
  const fields = recordFields(asset, familyLabel);
  const recorded = fields.filter(
    (field): field is { label: string; value: string } => !!field.value,
  );
  const absent = fields.filter((field) => !field.value);

  return (
    <Panel>
      <SectionHeading
        title="Recorded detail"
        hint="Values as they appear on the register records that describe this right."
      />
      <dl className="grid grid-cols-2 gap-x-6 sm:grid-cols-3">
        {recorded.map((field) => (
          <KeyValue key={field.label} label={field.label}>
            {field.value}
          </KeyValue>
        ))}
      </dl>

      {/*
        Absent fields, named but not laid out.
        A register publishes what it publishes: the trademark index carries no
        filing date, no priority date and no family, so a third of this grid was
        em dashes — twelve boxes of which four held a value, which reads as a
        broken page rather than as a fact about the record. Naming them keeps
        the fact and drops the grid.
      */}
      {absent.length > 0 ? (
        <details className="group mt-3 border-t border-border pt-3">
          <summary className="focus-ring cursor-pointer list-none rounded-sm text-xs text-muted-foreground transition-colors hover:text-foreground">
            <span className="num">{absent.length}</span> field
            {absent.length === 1 ? "" : "s"} not published for this record{" "}
            <span className="underline decoration-border underline-offset-4 group-open:hidden">
              Show
            </span>
            <span className="hidden underline decoration-border underline-offset-4 group-open:inline">
              Hide
            </span>
          </summary>
          <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
            {absent.map((field) => field.label).join(", ")}. Nothing was retrieved for{" "}
            {absent.length === 1 ? "it" : "these"} — an absence in what the register exposes, not a
            value of zero or none.
          </p>
        </details>
      ) : null}

      {/*
        SOURCE-NATIVE STATUS IS A DISCLOSURE FOR TWO REGISTERS, AND IT WAS
        PRINTED ON EVERY RECORD.

        It rendered unconditionally, so the ordinary record — one register, and
        wording that normalizes to the same word — carried a whole block saying
        "USPTO Trademark Register: Registered / Normalized to registered"
        directly under a pill reading Registered. Three statements of one fact,
        and the third of them a constant: "a terminal status reported by any
        register is never presented as active" is true of every record Bird has
        ever shown, so it told a reader nothing about the one in front of them.
        § What a screen says twice, with the methodology sentence on top.

        WHAT IT IS ACTUALLY FOR IS TWO REGISTERS DISAGREEING. `nativeStatuses`
        carries one entry per contributing source record — invariant 6 — so a
        canonical asset deduplicated across two registers has two wordings, and
        `resolveStatus` picks one. THAT is worth a block: the pill can only
        show the resolved answer, and which register said what is the evidence
        behind it. Nothing produces that shape today, and it renders nothing
        until something does — the enforcement point `isDemo` already is.

        The qualifier is not lost on the ordinary record. Every one of the five
        surfaces runs the register's own wording through `statusAdds` on its
        HEADER, which prints exactly the part that adds to the pill ("Renewed
        Post Reg.", "Failure to Respond") and nothing when it adds nothing. The
        normalization rule itself lives in "Why this status", one tap away,
        keyed on this record's own code rather than stated as a constant.
      */}
      {asset.nativeStatuses.length > 1 ? (
        <div className="mt-3 border-t border-border pt-3">
          <p className="label-eyebrow">What each register called it</p>
          <ul className="mt-1.5 space-y-1">
            {asset.nativeStatuses.map((native, index) => (
              <li key={`${native.register}-${index}`} className="text-sm text-foreground">
                <span className="text-muted-foreground">
                  {getRegister(native.register)?.label ?? native.register}:
                </span>{" "}
                {native.value}
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-xs text-muted-foreground">
            Bird shows{" "}
            <span className="font-medium text-foreground">{statusLabel(asset.status)}</span>. A
            terminal status reported by any register is never presented as active.
          </p>
        </div>
      ) : null}

      {asset.foreignPriority ? (
        <div className="mt-3 border-t border-border pt-3">
          <p className="label-eyebrow">Foreign priority claimed</p>
          <p className="mt-1 text-sm text-foreground">
            {asset.foreignPriority.jurisdiction} ·{" "}
            <span className="num">{asset.foreignPriority.applicationNumber}</span> · filed{" "}
            <span className="num">{asset.foreignPriority.filedOn}</span>
          </p>
        </div>
      ) : null}

      {asset.goodsAndServices ? (
        <div className="mt-3 border-t border-border pt-3">
          <p className="label-eyebrow">Goods &amp; services</p>
          <LongText text={asset.goodsAndServices} label="the goods and services" />
        </div>
      ) : null}

      {asset.abstract ? (
        <div className="mt-3 border-t border-border pt-3">
          <p className="label-eyebrow">Abstract</p>
          <LongText text={asset.abstract} label="the abstract" />
        </div>
      ) : null}
    </Panel>
  );
}

/**
 * Directly under the recorded detail, because it is the same question
 * continued: the detail says what this right IS, the history says how it got
 * there. It used to sit in the fourth row beside the assignment chain, below
 * three panels about provenance — so the one line that says when the right
 * actually issued was the last thing on the page a reader reached.
 */
/**
 * THE TIMELINE, AND THE EXPLANATION HANGS OFF ITS LATEST EVENT.
 *
 * "Why this status" was a panel of its own directly beneath this one, and
 * closed — which is how it should be, since not every reader is asking it —
 * the whole of what it showed was its own title and a hint restating the
 * title. A card whose visible content is the words "Why this status. What the
 * register's own rules say about a record in this state." is a card that has
 * spent 100px saying nothing, on the surface where every other block is a fact
 * about somebody's mark.
 *
 * IT BELONGS TO THE LAST MILESTONE, because that milestone IS the status. The
 * question a reader has at "Abandoned — Failure to Respond" is why THAT line
 * happened, so the control sits on that line and the answer opens under it, on
 * the event's own rail. Detaching a note from what it explains is the same
 * defect `CollapsiblePanel` had to fix when a disclosure's body was a separate
 * card beneath its header, and the reply block inside this very explanation
 * already answers it with a stem and an indent.
 *
 * THE HISTORY STILL COMES FIRST, which was the rule that put these two panels
 * in this order to begin with: the milestones are the evidence and the
 * explanation is what the register's rules make of them. Merging keeps that
 * exactly — the explanation is now attached to the END of the evidence rather
 * than sitting under it in a container of its own.
 */
export function StatusHistory({ asset, now = new Date() }: { asset: IpAsset; now?: Date }) {
  const [explain, setExplain] = useState(false);
  const bodyId = useId();
  const last = asset.statusEvents.length - 1;

  const control = (
    <button
      type="button"
      onClick={() => setExplain(!explain)}
      aria-expanded={explain}
      aria-controls={bodyId}
      /*
        A LINK, NOT A BEZEL. § Design reserves the raised control for the
        action on a surface; this is a way into a footnote about one line of a
        list. It carries the underline because it has to — the accent is a
        VALUE rather than a hue, so without one it is a slightly darker
        sentence, and the chevron alone is 14px of glyph at the end of a row.
      */
      className="print-hidden mt-2.5 inline-flex items-center gap-1.5 text-[0.8125rem] font-medium leading-tight text-primary underline decoration-primary/30 underline-offset-[3px]"
    >
      Why this status
      <ChevronDown
        aria-hidden
        className={cn("spring-snappy size-3.5 transition-transform", explain && "rotate-180")}
      />
    </button>
  );

  const body = (
    <div
      id={bodyId}
      {...(explain ? {} : { inert: true })}
      className={cn(
        // The same `0fr -> 1fr` fold `CollapsiblePanel` uses, for the same
        // reason: it animates to a height nothing measured, and print forces
        // the row open so a report carries the explanation.
        "spring grid transition-[grid-template-rows] print:grid-rows-[1fr]",
        explain ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
      )}
    >
      <div className="min-h-0 overflow-hidden">
        <div className="pt-3">
          <StatusExplanation asset={asset} now={now} opened={explain} />
        </div>
      </div>
    </div>
  );

  return (
    <Panel>
      <SectionHeading
        title="Status history"
        hint="Dated milestones as the registers recorded them, oldest first."
      />
      {asset.statusEvents.length === 0 ? (
        <>
          <p className="text-sm text-muted-foreground">No dated events accompany this record.</p>
          {/*
            A RECORD WITH NO DATED EVENTS STILL HAS A STATUS, so the control
            stands on its own rather than disappearing with the timeline. The
            explanation is keyed on the register's status code, which is on the
            record whether or not anything is dated.
          */}
          {control}
          {body}
        </>
      ) : (
        <ol className="relative space-y-4 pl-6">
          {asset.statusEvents.map((event, index) => {
            const tone = EVENT_TONE_STYLE[statusEventTone(event)];
            const latest = index === last;
            return (
              <li key={event.id} className="relative">
                {/*
                  The rail segment belongs to the event BELOW it, so its colour
                  is that event's — the line leading into a grant is green, the
                  line leading into an abandonment is red. Drawn per item rather
                  than as one full-height rule so the history reads as a
                  sequence of transitions.

                  THE LAST ONE DRAWS ONLY WHILE THE EXPLANATION IS OPEN, and
                  then it runs the whole height of the item — which is what
                  says the explanation belongs to this event rather than
                  sitting after the list.
                */}
                <span
                  aria-hidden
                  className={cn(
                    "absolute -left-6 top-3 h-full w-px",
                    tone.rail,
                    latest && !explain && "hidden",
                  )}
                />
                <span
                  aria-hidden
                  className={cn(
                    "spring-snappy absolute -left-[26px] top-1 size-2 rounded-full ring-4 transition-colors",
                    tone.dot,
                  )}
                />
                <p className="num text-[11px] text-muted-foreground">
                  {event.at}
                  {/*
                    NAMING THE LATEST EVENT IS WHAT MAKES THE CONTROL BELOW IT
                    UNAMBIGUOUS. Without it, "Why this status" on the last row
                    of an oldest-first list reads as a question about that row's
                    own wording rather than about the state the record is in.
                  */}
                  {latest ? <span className="ml-1.5">&middot; latest</span> : null}
                </p>
                <p className={cn("mt-0.5 text-sm font-medium", tone.label)}>{event.code}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  {event.description}
                </p>
                {latest ? (
                  <>
                    {control}
                    {body}
                  </>
                ) : null}
              </li>
            );
          })}
        </ol>
      )}
    </Panel>
  );
}

/**
 * A long register value, clamped with a way to read the rest.
 *
 * A GOODS AND SERVICES RECITATION IS THE LONGEST THING ANY REGISTER PUBLISHES,
 * and it was rendered whole. STAY TOONED's runs past two thousand words —
 * every class of clothing, every kind of broadcast — so opening that record
 * gave you one eyebrow, four short fields and then a wall of text taller than
 * the rest of the page put together, with the status history and the landscape
 * link stranded below it. The recitation is a legal boundary rather than
 * something anybody reads top to bottom: what it is worth showing is enough to
 * see what the mark covers, and a way to read all of it when that matters.
 *
 * TRUNCATED, NOT COLLAPSED, and the difference is what a reader learns for
 * free. A closed disclosure says only that there IS a recitation; six lines say
 * what it starts with — "Clothing, namely, tops, bottoms, shirts…" — which is
 * usually the whole answer to what the mark covers.
 *
 * THE TOGGLE IS ASSUMED NECESSARY UNTIL MEASUREMENT SAYS OTHERWISE. Rendering
 * it only after a measurement would mean that on the server, and for the first
 * paint, a clamped value had no way out of the clamp — text that looks complete
 * and is not, which is the failure this codebase keeps meeting. The wrong way
 * round costs a redundant "Show all" on a value that was already whole; this
 * way round costs a register value nobody can read.
 *
 * Measured rather than counted in characters, because the same string wraps to
 * three lines on a desktop and nine at 320px, and a character threshold would
 * clamp the wrong ones at both ends. `ResizeObserver` keeps it right through a
 * rotation.
 */
function LongText({ text, label }: { text: string; label: string }) {
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(true);
  const ref = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const element = ref.current;
    // While expanded there is nothing to measure — the clamp is off, so
    // scrollHeight equals clientHeight and a measurement would report "fits"
    // and take away the control that puts it back.
    if (!element || expanded) return;

    const measure = () => setOverflowing(element.scrollHeight > element.clientHeight + 2);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [expanded, text]);

  const showToggle = expanded || overflowing;

  return (
    <>
      <div className="relative">
        <p
          ref={ref}
          className={cn(
            /*
              THE LONGEST THING ON ANY SCREEN HERE GETS THE MOST ROOM. A goods
              and services recitation runs to four thousand characters; at
              `text-sm leading-relaxed` it was a wall. 15px on a 1.8 line height
              with a 58-character measure is the single change a reader working
              through one actually feels.
            */
            "mt-2 max-w-[58ch] text-[0.9375rem] leading-[1.8] text-foreground",
            expanded ? undefined : "line-clamp-6",
          )}
        >
          {text}
        </p>
        {/*
          The fade says the sentence continues, where a clamp alone can land on
          a full stop and read as the end. `to-card` because every surface this
          panel renders on is `bg-card` — a hard-coded white would be a stripe
          on the sheet.
        */}
        {expanded || !overflowing ? null : (
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-b from-transparent to-card"
          />
        )}
      </div>

      {showToggle ? (
        <button
          type="button"
          onClick={() => setExpanded((open) => !open)}
          aria-expanded={expanded}
          className="focus-ring mt-1.5 rounded-sm text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          <span className="underline decoration-border underline-offset-4">
            {expanded ? "Show less" : "Show all"}
          </span>
          <span className="sr-only"> of {label}</span>
        </button>
      ) : null}
    </>
  );
}

/**
 * Why the record has the status it has, one tap from every record surface.
 *
 * THE PAGE STATED A FACT AND ANSWERED NOTHING. "Abandoned — Failure to
 * Respond", filed 10 April 2020, abandoned 30 August 2021 — retrieved, true,
 * and no help at all to somebody trying to work out what happened, whether
 * anybody decided the mark was unregistrable, or whether the register allows
 * anything from here. `status-explanation.ts` holds the answer and every rule
 * that keeps it safe; this renders it.
 *
 * FOLDED BY DEFAULT, BECAUSE IT IS AN ANSWER TO A QUESTION NOT EVERY READER IS
 * ASKING. A reader scanning a portfolio wants the status; a reader stopped by
 * one wants the whole of this. `CollapsiblePanel` is the same fold the dead
 * marks use, so the body stays mounted and a printed report carries it.
 *
 * NO HUE ANYWHERE IN IT, and that is § Design rather than restraint. Green,
 * yellow, black and grey already mean registered, pending, dead and
 * undetermined on this very screen. A deadline that is open and one that has
 * closed is a real distinction and a fifth meaning for a colour would blunt the
 * four that carry register facts — so it is carried by WEIGHT, which is what
 * the research steps already do to say which one is live.
 */
function StatusExplanation({
  asset,
  opened,
  now,
}: {
  asset: IpAsset;
  /**
   * THE FILE IS RETRIEVED ON THE TAP, NOT ON THE ROW, which is why this is a
   * prop rather than something read here. The body stays MOUNTED while folded
   * so a printed report carries it, so mounting cannot be the trigger — and a
   * landscape of thirty marks must not spend thirty requests on a question
   * nobody asked.
   */
  opened: boolean;
  now: Date;
}) {
  const explanation = explainStatus(asset, now);
  const serial = asset.type === "trademark" ? asset.applicationNumber : undefined;
  const prosecution = useProsecution(serial, opened);

  return (
    <>
      {/*
        THE QUOTE BLOCK, THE LEAD AND THE PARAGRAPHS ARE GONE, AND WHAT WENT
        WITH THEM IS THE PANEL'S WHOLE MIDDLE.

        Reviewed on a live record, three of the four blocks here said nothing
        about the mark in front of the reader. The quotation restated the
        status wording the HEADER already prints twelve pixels up — § What a
        screen says twice, in the one panel built to explain that very phrase.
        The lead and the paragraphs were a general account of a status code,
        true of every record carrying it. "On this record" measured the span
        between two dates already on screen and then explained what a register
        search returns, which is a fact about Bird's plumbing. And "What this
        does not say" ran to two paragraphs of caveat above a panel whose own
        content had by then been cut to a list of dates.

        What survives is the file itself and, new, an account of the ACTION
        that file turns on. The one caveat worth keeping — that the letter is
        not read here — moves inside that card, where it bites, rather than
        standing as a section of its own.
      */}
      {serial ? (
        <ProsecutionSection
          serial={serial}
          result={prosecution.data}
          pending={prosecution.isPending || prosecution.isFetching}
        />
      ) : null}

      {/*
        WHAT THE REGISTER ALLOWS FROM HERE — as ROWS, not as more prose.

        The window was the fourth line of a paragraph, and it is the single
        fact a reader is hunting for: can I still do this? It is a chip on the
        title line now, and the arithmetic behind it sits under a hairline in
        the row's own foot, so scanning and reading are two different passes
        over the same card.

        Monochrome, per § Design: four colours on this screen already mean four
        register facts, so a live route is carried by WEIGHT — a filled chip
        and an ink title against an outlined chip and a muted one.
      */}
      {explanation.routes.length > 0 ? (
        <div className="mt-3 border-t border-border pt-3">
          <p className="label-eyebrow">What the register allows from here</p>
          <ul className="mt-2 flex flex-col gap-2.5">
            {explanation.routes.map((route) => {
              const chip = route.window ? windowChip(route.window) : undefined;
              /*
                ONLY A CLOSED ROUTE DIMS. A maintenance filing due in 2029 is a
                real obligation on a live registration, and muting its title
                because the window has not opened yet reads as "unavailable" —
                the opposite of what it is. Closed is the one state that has
                stopped being a route; open against not-yet is carried by the
                chip's fill instead.
              */
              const closed = route.window?.state === "closed";
              return (
                <li
                  key={route.title}
                  className="flex flex-col gap-2 rounded-xl border border-border px-3.5 py-3"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <h3
                      className={cn(
                        "min-w-0 text-[0.9375rem] font-semibold leading-snug tracking-tight",
                        closed ? "text-muted-foreground" : "text-foreground",
                      )}
                    >
                      {route.title}
                    </h3>
                    {chip ? (
                      <span
                        className={cn(
                          "num shrink-0 whitespace-nowrap rounded-lg border px-2.5 py-0.5 text-[11px]",
                          chip.live
                            ? "border-border-strong bg-surface font-semibold text-foreground"
                            : "border-border font-medium text-muted-foreground",
                        )}
                      >
                        {chip.label}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-sm leading-relaxed text-muted-foreground">{route.detail}</p>
                  <div className="flex flex-col gap-0.5 border-t border-border pt-2">
                    {route.window ? (
                      <WindowLine window={route.window} />
                    ) : (
                      <p className="text-[0.8125rem] leading-snug text-foreground">
                        The register sets no deadline on this.
                      </p>
                    )}
                    <p className="num mt-1 text-[11px] text-muted-foreground">{route.authority}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </>
  );
}

/**
 * A deadline the register publishes, measured against a date this record
 * carries — and it always says WHICH date, because the statute's anchor and the
 * one the index publishes are not always the same field. A window computed off
 * a stand-in and printed as though it were exact is the confident wrong answer
 * this codebase keeps paying for; naming the stand-in costs one sentence.
 */
function WindowLine({ window: w }: { window: ResolvedWindow }) {
  const closes = longDate(w.closesOn);
  const opens = longDate(w.opensOn);
  const grace = longDate(w.graceEndsOn);
  const measured = longDate(w.measuredFrom);
  if (!closes) return null;

  const live = w.state === "open" || w.state === "grace";

  return (
    <>
      {/*
        THE STATE SENTENCE IS ALWAYS THE INK, AND ONLY A LIVE WINDOW TAKES
        WEIGHT. "This window closed 30 October 2021" is the most
        decision-relevant line on the panel and it was set in exactly the same
        muted grey as the arithmetic behind it, so the fact and its apparatus
        read as one paragraph of small print. No hue, per § Design — four
        colours on this screen already mean four register facts.
      */}
      <p className={cn("text-[0.8125rem] leading-snug text-foreground", live && "font-medium")}>
        {w.state === "not-yet" && opens ? (
          <>
            Opens <span className="num">{opens}</span>, closes <span className="num">{closes}</span>
            .
          </>
        ) : null}
        {w.state === "open" ? (
          <>
            Open until <span className="num">{closes}</span>.
          </>
        ) : null}
        {w.state === "grace" && grace ? (
          <>
            The main period closed <span className="num">{closes}</span>. A further period runs to{" "}
            <span className="num">{grace}</span> on a surcharge.
          </>
        ) : null}
        {w.state === "closed" ? (
          <>
            This window closed <span className="num">{closes}</span>
            {grace ? (
              <>
                , and the further period on a surcharge closed <span className="num">{grace}</span>
              </>
            ) : null}
            .
          </>
        ) : null}
      </p>
      {/*
        THE ANCHOR IS THE APPARATUS AND SETS AS SUCH. It always says what it
        measured from, because the statute's anchor and the field the index
        publishes are not always the same one — a window computed off a
        stand-in and printed as though it were exact is the confident wrong
        answer this codebase keeps paying for.
      */}
      <p className="text-[11px] leading-relaxed text-muted-foreground">
        {w.state === "not-yet" && grace ? (
          <>
            Six further months on a surcharge, to <span className="num">{grace}</span>. From{" "}
          </>
        ) : (
          "From "
        )}
        {w.anchorName}
        {measured ? (
          <>
            , which this record dates <span className="num">{measured}</span>
          </>
        ) : null}
        .{w.proxyNote ? ` ${w.proxyNote}` : ""}
      </p>
    </>
  );
}

/**
 * What the Office asked, what came back, and what a reply had to do.
 *
 * PROP TOLD A READER NOBODY REPLIED, AND SOMEBODY HAD. "Abandoned — Failure to
 * Respond" is a status code, and a status code says a period ran out without
 * saying WHICH one. On serial 88867949 the applicant answered the first office
 * action, USPTO issued a FINAL refusal, and it was that one that lapsed — so
 * the sentence was wrong and the route Bird offered was the wrong route, since
 * a final refusal is answered by a request for reconsideration or an appeal
 * rather than by an ordinary response.
 *
 * Three things this section does and one it refuses.
 *
 * - **THE ACTION THAT WENT UNANSWERED LEADS.** It is the whole of what a reader
 *   is asking, and it is the one fact neither the status nor the event list can
 *   give them.
 * - **WHAT A REPLY HAD TO DO IS A RULE, NOT A READING.** `REPLY_RULES` is keyed
 *   on the KIND of action and cites the rule beside it. What this applicant
 *   should have argued is a legal opinion on a file Bird has not opened, and
 *   § Out of scope forbids it.
 * - **THE DOCUMENT IS NAMED, NEVER SUMMARISED.** The office action exists in
 *   USPTO's file and says what was raised. Paraphrasing it would be Bird
 *   restating somebody's reasoning as fact.
 * - **AND AN UNREACHED FILE IS SAID OUT LOUD.** § Live sources rule 6 at its
 *   most expensive: a reader looking at a panel that has just told them their
 *   mark was abandoned must never be shown "nothing was asked of you" because
 *   a request timed out.
 */
/**
 * WHAT THE BOARD WAS ASKED ABOUT THIS MARK.
 *
 * A record surface said what the register RECORDS and nothing about what was
 * CONTESTED — so a reader could look at INSTACART, see "Registered", and never
 * learn that Instagram LLC and INSTAMART IP LLC filed to oppose it in 2015 or
 * that its owner has since pleaded it against nine other marks. Every one of
 * those is a public record with a number, a date and two named parties.
 * `ttab.ts` holds the reasoning; this puts it on screen.
 *
 * THE TITLE IS A CATEGORY, NOT A COUNT, which is what makes it different from
 * the landscape fold that had to be corrected for naming one bucket over two.
 * That header asserted `Dead {n}` about rows that were not all dead. This one
 * asserts nothing until it is opened — the content costs a round trip — and
 * every row then names its own exact kind, because an extension of time to
 * oppose is not an opposition and must never be printed as one.
 */
export function BoardProceedingsPanel({ asset }: { asset: IpAsset }) {
  /*
    THE PANEL DECIDES FOR ITSELF WHETHER IT APPLIES, so all five record
    surfaces carry the identical call and none of them needs an opinion about
    which registers hold proceedings. The Board is USPTO's TRADEMARK tribunal —
    a patent has no docket here — and a mark with no serial cannot be looked
    up, which is the same constraint the watch bell and the share destination
    already turn on.
  */
  const serial =
    asset.type === "trademark" ? asset.applicationNumber?.replace(/\D/g, "") : undefined;

  /*
    THE DOCKET IS READ ON ARRIVAL, AND THAT REVERSES A RULE HELD HERE.

    It was fetched on the TAP, on the prosecution history's argument: a
    landscape of thirty marks must not spend thirty requests answering a
    question nobody asked. That argument is right about a LIST and was never
    true of this panel — it renders on a record SURFACE, of which at most one
    is ever on screen, so "thirty rows" is one request for the record somebody
    deliberately opened, against a public docket that costs no credential.

    And it bought a disclosure that could not say anything. Closed, the panel
    read "Oppositions · Show" whatever the Board held; opened on the ordinary
    mark it revealed one grey sentence saying there was nothing — a fold whose
    entire content was the news that it had no content. Reading first is what
    lets the three answers below look like three different things.
  */
  const query = useProceedings(serial, true);
  const result = query.data;

  if (!serial) return null;

  /*
    NOTHING IS CLAIMED UNTIL THE DOCKET ANSWERS. The space is held rather than
    left empty — this panel sits mid-page, so a block appearing late under a
    reader's thumb moves the record's own facts, and silence would let somebody
    scroll past the question entirely.
  */
  if (!result) {
    return (
      <BoardStatement>
        <PendingBar label="Reading the Board's docket for this mark…" />
      </BoardStatement>
    );
  }

  /*
    `absent` IS THE BOARD ANSWERING; `unavailable` IS BIRD NOT REACHING IT.
    § Live sources rule 6 at its most expensive — telling somebody nobody has
    ever challenged their mark because a request timed out is the most damaging
    sentence on this panel. Neither names a credential: § What a reader is
    never told.

    NEITHER IS A DISCLOSURE, WHICH IS THE HALF THAT WAS WRONG. A chevron on a
    statement of one sentence promises something behind it, and both of these
    are the whole answer. A control that opens onto its own summary is the
    "request that never ran, presented as a finding" this codebase keeps
    meeting, wearing an affordance.
  */
  if (result.outcome !== "found") {
    const absent = result.outcome === "absent";
    return (
      <BoardStatement>
        <p className="flex items-start gap-2 text-sm font-medium leading-tight text-foreground">
          {absent ? (
            <CircleMinus aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          ) : (
            <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          )}
          <span>{absent ? "None on record." : "Not checked."}</span>
        </p>
        <p className="ml-6 mt-1.5 text-xs leading-relaxed text-muted-foreground">
          {absent
            ? "The Trademark Trial and Appeal Board holds no proceeding touching this serial number."
            : "The Board's docket could not be read just now. Trying again may work — until it does, nothing here says whether this mark has been challenged."}
        </p>
      </BoardStatement>
    );
  }

  const against = result.proceedings.filter((p) => p.side !== "plaintiff");
  const brought = result.proceedings.filter((p) => p.side === "plaintiff");

  return (
    <CollapsiblePanel
      title="Oppositions"
      /*
        THE HEADER STATES THE SPLIT, WHICH IT COULD NOT DO WHILE THE CONTENT
        COST A TAP. It said nothing until opened, deliberately — a header must
        never assert `Dead {n}` over rows that are not all dead. With the
        docket already read the counts are exact, they are the same two figures
        the group headings inside carry, and they are the whole finding: "1
        filed against · 9 brought using" is a mark on the attack, and "9 filed
        against · 0" is a mark in trouble. A fold may move an answer, never
        hide one.

        It is the HINT rather than the meta: right-aligned in the meta rail at
        390px this wraps to two lines against the chevron, which is the
        min-width trap `CollapsiblePanel` documents from the other side.
      */
      hint={countLine(against.length, brought.length)}
      defaultOpen={false}
      meta={(open) => (
        <span className="underline decoration-border underline-offset-4">
          {open ? "Hide" : "Show"}
        </span>
      )}
    >
      <BoardProceedingsBody serial={serial} against={against} brought={brought} result={result} />
    </CollapsiblePanel>
  );
}

/**
 * A count line that says which DIRECTION each figure went.
 *
 * "10 proceedings" is the number that reads as a mark in trouble when nine of
 * the ten are its owner on the attack — the split `sideOf` exists for, arriving
 * on a header. A side with nothing on it is omitted rather than printed as a
 * zero, because "0 filed against this mark" is a sentence about arithmetic
 * where the other clause is a sentence about the register.
 */
function countLine(against: number, brought: number): string {
  const parts: string[] = [];
  if (against > 0) parts.push(`${String(against)} filed against`);
  if (brought > 0) parts.push(`${String(brought)} brought using`);
  // "this mark" governs BOTH clauses, so it is said once at the end. Spelled
  // into each — "1 filed against this mark · 9 brought using it" — it ran to
  // 45 characters and wrapped with "it" alone on the second line, which reads
  // as a layout fault on the header a reader is scanning.
  return `${parts.join(" · ")} this mark`;
}

/**
 * The panel a one-sentence answer sits in: an eyebrow and the sentence, with
 * nothing to open. It keeps the region's own heading so the answer is findable
 * by the word somebody is scanning for, and it is deliberately NOT a
 * `CollapsiblePanel` — see the reasoning above.
 */
function BoardStatement({ children }: { children: ReactNode }) {
  return (
    <Panel className="p-5 sm:p-6">
      <p className="label-eyebrow">Oppositions</p>
      <div className="mt-1.5">{children}</div>
    </Panel>
  );
}

function BoardProceedingsBody({
  serial,
  against,
  brought,
  result,
}: {
  serial: string;
  against: TtabProceeding[];
  brought: TtabProceeding[];
  /** Narrowed to `found` by the panel, which is what already split the sides. */
  result: Extract<TtabResult, { outcome: "found" }>;
}) {
  return (
    <div className="space-y-3">
      {/*
        THE LEAD IS THE ANSWER, the rule `verdictLines` and
        `StatusExplanation.lead` already follow: the finding at reading size,
        the working underneath.
      */}
      <p className="text-sm leading-relaxed text-foreground">{describeProceedings(result)}</p>

      {/*
        TWO GROUPS, NEVER ONE LIST, because the two are OPPOSITE facts about
        the same mark. One query returns both — TTABVUE matches a serial as a
        property of either party — and merging them would report INSTACART as
        having "ten oppositions", which reads as a mark in trouble when nine of
        the ten are its owner on the attack.
      */}
      {against.length > 0 ? (
        <ProceedingGroup
          heading="Filed against this mark"
          serial={serial}
          proceedings={against}
          other="plaintiff"
        />
      ) : null}
      {brought.length > 0 ? (
        <ProceedingGroup
          heading="Brought using this mark"
          serial={serial}
          proceedings={brought}
          other="defendant"
        />
      ) : null}

      {/*
        THE CAVEAT IS NEVER EMPTY — `PortfolioReading`'s rule. Every line above
        is a FILING rather than an outcome, and saying so is what keeps
        "opposed" from reading as "beaten".
      */}
      <ul className="border-t border-border pt-2.5 text-xs leading-relaxed text-muted-foreground">
        {limitsOf(result).map((limit) => (
          <li key={limit}>{limit}</li>
        ))}
      </ul>
    </div>
  );
}

function ProceedingGroup({
  heading,
  serial,
  proceedings,
  other,
}: {
  heading: string;
  serial: string;
  proceedings: TtabProceeding[];
  other: "plaintiff" | "defendant";
}) {
  return (
    <div>
      <p className="label-eyebrow">
        {heading}{" "}
        <span className="num font-normal text-muted-foreground">{proceedings.length}</span>
      </p>
      <ul className="mt-1.5 divide-y divide-border border-t border-border">
        {proceedings.map((proceeding) => (
          <ProceedingRow
            key={proceeding.number}
            serial={serial}
            proceeding={proceeding}
            other={other}
          />
        ))}
      </ul>
    </div>
  );
}

function ProceedingRow({
  serial,
  proceeding,
  other,
}: {
  serial: string;
  proceeding: TtabProceeding;
  other: "plaintiff" | "defendant";
}) {
  const party = other === "plaintiff" ? proceeding.plaintiff : proceeding.defendant;
  /*
    THE OTHER SIDE'S MARKS, MINUS THIS ONE. A plaintiff pleads a dozen
    properties and this record is one of them; printing the whole list back
    would bury the fact a reader came for under the mark they are already
    looking at.
  */
  const theirSerials = (party?.serials ?? []).filter((s) => s !== serial).slice(0, 3);
  /* Anything not on the plaintiff side came AT this mark — an `unclear` side is
     grouped with the defendant rows, so it points the same way. */
  const incoming = proceeding.side !== "plaintiff";

  return (
    <li className="py-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        {/*
          AN OPPOSITION OR A CANCELLATION HAS A PAGE OF ITS OWN — the parties,
          every mark each side put in issue, and the Board's docket. An extension
          of time does not: it is keyed by a serial, not a proceeding number.
        */}
        {boardCaseKind(proceeding.number) ? (
          <Link
            to="/case/ttab/$number"
            params={{ number: proceeding.number }}
            className="link text-sm font-medium"
          >
            {TYPE_LABEL[proceeding.type]}
          </Link>
        ) : (
          <span className="text-sm font-medium text-foreground">{TYPE_LABEL[proceeding.type]}</span>
        )}
        {/*
          PENDING IS A WORD, NOT A HUE. Green, amber, black and grey already
          mean registered, pending, dead and undetermined on this same screen,
          and a fifth meaning would blunt four that carry register facts.
          § Design's oldest rule.
        */}
        <span className="text-xs text-muted-foreground">
          {proceeding.pending === true
            ? "Open at the Board"
            : proceeding.pending === false
              ? "Closed"
              : null}
        </span>
      </div>
      {/*
        EVERY ROW SAYS WHICH DIRECTION IT WENT, because the group heading
        scrolls away. A mark with 24 proceedings in one group and 1 in the
        other gave a reader ten rows down no way at all to tell offence from
        defence — "BobWeiss" and "Stupid Cancer, Inc." rendered identically,
        and one of those attacked this mark while the other was attacked by it.

        The arrow is a SHAPE and the preposition is the fact. Neither is a hue:
        green, amber, black and grey already mean registered, pending, dead and
        undetermined on this same screen, and a fifth meaning would blunt four
        that carry register facts.
      */}
      <p className="mt-0.5 flex items-baseline gap-1.5 text-sm leading-relaxed text-muted-foreground">
        {incoming ? (
          <ArrowDownLeft aria-hidden className="size-3.5 shrink-0 translate-y-0.5" />
        ) : (
          <ArrowUpRight aria-hidden className="size-3.5 shrink-0 translate-y-0.5" />
        )}
        <span className="min-w-0">
          <span className="font-medium text-foreground">{partyRole(proceeding.side)}</span>{" "}
          {party?.names.length ? (
            <>
              {/*
              EACH PARTY IS ITS OWN LINK, because a side can hold more than
              one company — the extension against INSTACART was brought by
              Instagram LLC AND INSTAMART IP LLC — and one link over both would
              search for a company that does not exist.

              A PARTY IS OFFERED AS A SEARCH, NEVER RESOLVED. Deciding which
              company a string means was never possible from the string;
              handing it to Bird's own register-derived entity resolution is
              what every other surface here already does.
            */}
              {party.names.map((name, i) => (
                <Fragment key={name}>
                  {i > 0 ? " and " : null}
                  <Link to="/" search={{ q: name }} className="link">
                    {name}
                  </Link>
                </Fragment>
              ))}
              {theirSerials.length > 0 ? (
                <>
                  {" · "}
                  <span className="num">
                    {theirSerials.map((s) => `#${s}`).join(", ")}
                    {(party.serials.length ?? 0) - 1 > theirSerials.length ? " …" : ""}
                  </span>
                </>
              ) : null}
            </>
          ) : (
            "the Board publishes no party name for this side"
          )}
        </span>
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground">
        <span className="num">{proceeding.number}</span>
        {proceeding.filedOn ? (
          <>
            {" · filed "}
            <span className="num">{longDate(proceeding.filedOn)}</span>
          </>
        ) : null}
      </p>
    </li>
  );
}

function ProsecutionSection({
  serial,
  result,
  pending,
}: {
  serial: string;
  result: ProsecutionResult | undefined;
  pending: boolean;
}) {
  if (pending && !result) {
    return (
      <div className="mt-3 border-t border-border pt-3">
        <p className="label-eyebrow">What the file records</p>
        <PendingBar label="Reading the register's file for this mark…" />
      </div>
    );
  }

  if (!result || result.outcome !== "found") {
    return (
      <div className="mt-3 border-t border-border pt-3">
        <p className="label-eyebrow">What the file records</p>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          {result?.outcome === "absent"
            ? "The register holds no prosecution history for this serial number. That is what it published, not a gap in what Bird read."
            : "The register's file for this mark could not be read just now. Trying again may work — and until it does, nothing here says what was or was not filed."}
        </p>
      </div>
    );
  }

  const summary = summariseAction(result, result.madridBasis);

  return (
    <div className="mt-3 border-t border-border pt-3">
      {/*
        THE DATED FILE, AND EVERY ROW NOW NAMES THE EVENT THE REGISTER NAMED.
        "an office action" was the vaguest line on a panel whose subject is
        that letter, and it sat directly above the space where an account of
        it should have been.
      */}
      <p className="label-eyebrow">What the file records</p>

      <ol className="mt-2 space-y-1.5">
        {result.milestones.map((milestone) => (
          <li key={`${milestone.at}-${milestone.kind}`} className="flex gap-3 text-sm">
            <span
              className={cn(
                "num w-24 shrink-0 text-xs leading-relaxed",
                milestone === summary?.action
                  ? "font-medium text-foreground"
                  : "text-muted-foreground",
              )}
            >
              {longDate(milestone.at)}
            </span>
            <span
              className={cn(
                "min-w-0 leading-relaxed",
                milestone === summary?.action
                  ? "font-medium text-foreground"
                  : "text-muted-foreground",
              )}
            >
              {plainAction(milestone)}
            </span>
          </li>
        ))}
      </ol>

      {/*
        WHAT WAS LEFT OUT IS COUNTED, never silently dropped — the rule the
        landscape's excluded near-misses already follow. A long-lived
        registration carries forty rows and thirty of them are changes of
        attorney address.
      */}
      {result.administrative + result.unclassified > 0 ? (
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          <span className="num">{result.administrative + result.unclassified}</span> further{" "}
          {result.administrative + result.unclassified === 1 ? "entry" : "entries"} are the
          Office&rsquo;s own housekeeping — notifications, filing receipts, changes of
          correspondence address — and are not shown.
        </p>
      ) : null}

      {summary ? <ActionSummary serial={serial} summary={summary} /> : null}
    </div>
  );
}

/** Small numbers read as words in a sentence; a date stays a numeral. */
const COUNT_WORD: Record<number, string> = { 3: "Three", 6: "Six" };

/**
 * THE OFFICIAL ACTION, SUMMARISED — the block the dated list above was raising
 * a question for and leaving unanswered.
 *
 * A row saying an office action issued on a date is a category and a date.
 * What a reader wants is what it put to the applicant, how long they had, and
 * whether anyone used that time — and all three are published, either on the
 * register or in its own procedure.
 *
 * IT IS ANCHORED BY DATE, so the tie to the row above is explicit rather than
 * left to be inferred from position. The same attachment rule the explanation
 * itself follows by hanging off the latest milestone.
 *
 * AND IT NEVER READS THE LETTER. What the action argued, and the evidence
 * behind it, are the examining attorney's reasoning about this mark —
 * paraphrasing that is a legal conclusion § Out of scope forbids, and the
 * document is credentialed in any case. The caveat says so in the one place a
 * reader would otherwise assume otherwise, which is what let a whole "What
 * this does not say" section come off the panel.
 */
function ActionSummary({ serial, summary }: { serial: string; summary: ActionSummaryResult }) {
  const { action, label, rule, period, answer, spareDays, expectsReply } = summary;
  const issued = longDate(action.at);
  const closed = period ? longDate(period.closesOn) : undefined;

  /*
    THE LETTER ITSELF, which this card used to say could not be read.

    It rides on the same tap that fetched the file, and only once the history
    has named an action — so the date is the one the card is describing and the
    document can only ever be that letter.
  */
  const letter = useOfficeAction(serial, action.at, true);
  const outline = letter.data?.outcome === "found" ? letter.data.outline : undefined;

  return (
    <div className="mt-4 flex flex-col gap-2">
      <p className="label-eyebrow">The action of {issued}</p>

      <div className="flex flex-col rounded-md border border-border bg-card">
        <div className="flex flex-col gap-2.5 p-3.5">
          <div className="flex items-start justify-between gap-2.5">
            <h3 className="min-w-0 text-[0.9375rem] font-semibold leading-snug tracking-tight text-foreground">
              {label}
            </h3>
            {/*
              THE CHIP IS THE STATE, AND IT IS DRAWN ONLY WHERE THERE IS ONE.
              A suspension stops the clock and an examiner's amendment asks for
              nothing, so "Not answered" over either would report a default
              nobody is in. Weight rather than hue, per § Design: four colours
              on this screen already mean four register facts.
            */}
            {expectsReply ? (
              <span
                className={cn(
                  "num shrink-0 whitespace-nowrap rounded-md border px-2.5 py-0.5 text-[11px]",
                  answer
                    ? "border-border-strong bg-surface font-semibold text-foreground"
                    : "border-border font-medium text-muted-foreground",
                )}
              >
                {answer ? "Answered" : "Not answered"}
              </span>
            ) : null}
          </div>
          <p className="text-sm leading-relaxed text-foreground">{rule.asked}</p>
        </div>

        <div className="flex flex-col gap-3 border-t border-border px-3.5 py-3">
          {/*
            THE PERIOD IS OMITTED RATHER THAN GUESSED. It turns on whether the
            application is a §66(a), and when the page does not say so
            `replyPeriod` returns nothing — a three-month deadline printed over
            a Madrid application that has six is the confident wrong answer
            this codebase keeps paying for.
          */}
          {period && closed ? (
            <div className="flex flex-col gap-0.5">
              <p className="label-eyebrow">Period to reply</p>
              <p className="text-sm leading-snug text-foreground">
                {COUNT_WORD[period.months] ?? period.months} months, to{" "}
                <span className="num">{closed}</span>.
              </p>
              {period.extensionMonths ? (
                <p className="text-xs leading-snug text-muted-foreground">
                  Extendable once by{" "}
                  {COUNT_WORD[period.extensionMonths]?.toLowerCase() ?? period.extensionMonths}{" "}
                  months, on request and fee.
                </p>
              ) : null}
            </div>
          ) : null}

          {expectsReply ? (
            <div className="flex flex-col gap-0.5">
              <p className="label-eyebrow">What answered it</p>
              <p className="text-sm leading-snug text-foreground">
                {answer ? (
                  <>
                    {plainAction(answer)} on <span className="num">{longDate(answer.at)}</span>
                    {spareDays === undefined ? (
                      "."
                    ) : spareDays >= 0 ? (
                      <>
                        , <span className="num">{spareDays}</span>{" "}
                        {spareDays === 1 ? "day" : "days"} inside the period.
                      </>
                    ) : (
                      <>
                        , <span className="num">{Math.abs(spareDays)}</span>{" "}
                        {spareDays === -1 ? "day" : "days"} after it closed.
                      </>
                    )}
                  </>
                ) : (
                  "Nothing the register recognises as an answer is recorded after it."
                )}
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">{rule.reply}</p>
            </div>
          ) : (
            <div className="flex flex-col gap-0.5">
              <p className="label-eyebrow">What it asks for</p>
              <p className="text-sm leading-snug text-foreground">{rule.reply}</p>
            </div>
          )}
        </div>

        {/*
          WHAT THE LETTER SET OUT, IN USPTO'S OWN WORDS.

          THIS CARD USED TO SAY THE LETTER WAS NOT READ, and the sentence
          rested on two claims. One was that reading it would be a legal
          conclusion § Out of scope forbids. The other was that the document
          sits behind a credential — probed live, simply false: the document
          viewer and the proxy that serves the PDFs both answer with no
          credential at all.

          WHAT IS QUOTED IS USPTO'S OWN STRUCTURE and never the argument under
          it. The register writes its own `SUMMARY OF ISSUES:` list, its own
          section headings and the statutes it cites; lifting those is a
          citation, which is what this product does everywhere. The examining
          attorney's reasoning about THIS mark is never read, never shortened
          and never shown — so the caveat under the block is a true statement
          of what the card carries rather than an apology for what it could not
          reach.
        */}
        <div className="flex flex-col gap-2.5 border-t border-border px-3.5 py-3">
          <p className="label-eyebrow">What it asked for, in the letter&rsquo;s words</p>

          {letter.isPending ? (
            <PendingBar label="Reading the letter’s own summary…" />
          ) : outline ? (
            <>
              {/*
                THE REGISTER SPEAKING IS THE ONE QUOTED BLOCK, set on the bone
                ground exactly as the status wording is one panel up — the
                single tinted surface, and the thing on this card Bird did not
                write.
              */}
              {/*
                THE ISSUE LIST IS USPTO'S OWN AND IS NOT RESTYLED. The headings
                are the FALLBACK rather than a second line, for two reasons:
                on every letter measured they restate the issue list one case
                up — § What a screen says twice — and printing them as they are
                written would shout on a panel where nothing else does, while
                re-casing them would be restyling a value Bird did not write,
                which `statusAdds` refuses one panel over.
              */}
              <ul className="flex flex-col gap-1.5 rounded-md bg-surface px-3 py-2.5">
                {(outline.issues.length ? outline.issues : outline.sections).map((asked) => (
                  <li key={asked} className="flex gap-2 text-sm leading-snug text-foreground">
                    <span aria-hidden className="text-muted-foreground">
                      —
                    </span>
                    <span className="min-w-0">{asked}</span>
                  </li>
                ))}
              </ul>

              {/*
                THE PERIOD THE LETTER STATES, WHICH IS NOT A GUESS. `period`
                above is derived — it turns on whether the application is a
                §66(a), and is omitted entirely when the status view does not
                say. The letter states the number outright, so where Bird has
                read one it says so and names the source of the difference.
              */}
              {outline.statedMonths ? (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  The letter sets{" "}
                  <span className="text-foreground">
                    {COUNT_WORD[outline.statedMonths]?.toLowerCase() ?? outline.statedMonths} months
                  </span>{" "}
                  to reply
                  {outline.statedExtensionMonths
                    ? `, extendable once by ${COUNT_WORD[outline.statedExtensionMonths]?.toLowerCase() ?? outline.statedExtensionMonths} months`
                    : ", with no extension"}
                  .
                </p>
              ) : null}

              {outline.authorities.length ? (
                <p className="num text-[11px] leading-relaxed text-muted-foreground">
                  {outline.authorities.join(" · ")}
                </p>
              ) : null}

              <p className="text-xs leading-relaxed text-muted-foreground">
                Quoted from the letter&rsquo;s own summary and headings.
              </p>

              {/*
                AND WHAT THE LETTER ACTUALLY SAID, ON REQUEST.

                The quotation above is USPTO's own issue list, which on a real
                letter is one line — "Disclaimer Required" — accurate, citable
                and almost useless to somebody trying to understand their own
                file. The letter says what is required of WHICH WORDING and on
                WHAT GROUND, and a reader who can read four paragraphs of
                examining-attorney prose is not the reader this product is for.

                IT IS A BUTTON BECAUSE IT SPENDS SOMETHING. Every other panel
                on this surface reads a public register and costs nothing;
                this one makes a metered call, so it runs on a press — the rule
                § Portfolio reading already sets for the other reading in Bird.
              */}
              <ActionInPlainWords serial={serial} issuedOn={action.at} />
            </>
          ) : (
            /*
              THREE REASONS AND ONE SENTENCE EACH, because they are different
              facts and § Live sources rule 6 is the rule that they are never
              printed as one. "The file lists no letter" and "the request did
              not complete" would otherwise both read as the letter saying
              nothing.
            */
            <p className="text-xs leading-relaxed text-muted-foreground">
              {letter.data?.outcome === "absent"
                ? "The register lists no document for this letter, so what it set out is not on the file Bird can read."
                : letter.data?.outcome === "unreadable"
                  ? "The letter is on the file and could not be read — it carries no text Bird can lift, only an image of the page."
                  : "The letter could not be retrieved just now. Trying again may work, and until it does nothing here says what it asked for."}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1 border-t border-border px-3.5 py-2.5">
          <p className="num text-[11px] leading-snug text-muted-foreground">
            {period ? `${period.authority} · ${rule.authority}` : rule.authority}
          </p>
        </div>
      </div>
    </div>
  );
}

/**
 * The letter restated in plain English, on request.
 *
 * IT LEADS WITH A BUTTON AND NOT A SUMMARY, which is the metered-call rule
 * showing on screen. A panel that read every letter it rendered would bill for
 * answers nobody asked for, on a surface a reader may open twenty times.
 *
 * EVERY POINT CARRIES ITS RULE, and that is the citation rather than a
 * flourish. The restatement is attributed to the examining attorney in its own
 * words — `normalizeActionReading` refuses a sentence that is not — so a reader
 * can always tell what USPTO decided from what Bird is reporting, and the rule
 * beside it is one the letter itself named and this code checked.
 */
function ActionInPlainWords({ serial, issuedOn }: { serial: string; issuedOn: string }) {
  const reading = useOfficeActionReading();
  const answer = reading.data?.reading;

  if (answer) {
    return (
      <div className="flex flex-col gap-2.5 border-t border-border pt-3">
        <p className="text-sm leading-relaxed text-foreground">{answer.headline}</p>

        <ul className="flex flex-col gap-2.5">
          {answer.points.map((point) => (
            <li key={point.authority + point.text} className="flex flex-col gap-1">
              <p className="text-sm leading-relaxed text-foreground">{point.text}</p>
              {point.answer ? (
                <p className="text-xs leading-relaxed text-muted-foreground">{point.answer}</p>
              ) : null}
              <p className="num text-[11px] leading-snug text-muted-foreground">
                {point.authority}
              </p>
            </li>
          ))}
        </ul>

        {/*
          THE CAVEAT IS NEVER EMPTY, the rule `PortfolioReading` already holds —
          it is what keeps a restatement from reading as the letter itself.
        */}
        <p className="text-xs leading-relaxed text-muted-foreground">{answer.limits.join(" ")}</p>
      </div>
    );
  }

  if (reading.isPending) {
    return (
      <div className="border-t border-border pt-3">
        <PendingBar label="Reading the letter…" />
      </div>
    );
  }

  return (
    <div className="flex flex-col items-start gap-1.5 border-t border-border pt-3">
      <Button
        variant="outline"
        size="sm"
        onClick={() => reading.mutate({ serial, issuedOn })}
        disabled={reading.isPending}
      >
        Put this in plain words
      </Button>
      {/*
        A FAILURE SAYS SO RATHER THAN LEAVING THE BUTTON LOOKING UNPRESSED.
        It names no vendor and no credential — § What a reader is never told —
        and it says nothing about the letter, because a reading that did not
        happen is not evidence about what USPTO wrote.
      */}
      <p className="text-xs leading-relaxed text-muted-foreground">
        {reading.isError || reading.data
          ? "That could not be read just now. The letter's own summary is above, and trying again may work."
          : ACTION_READING_DISCLAIMER}
      </p>
    </div>
  );
}

/**
 * USPTO's event wording, made readable — and NEVER reinterpreted.
 *
 * "NON-FINAL ACTION E-MAILED" is precise and shouts; "Non-final office action
 * issued" is the same fact in the voice the rest of this panel uses. The kind
 * is what decides the words, so nothing here depends on parsing the register's
 * string twice.
 *
 * THEY NAME THE EVENT RATHER THAN NARRATING IT. These read "an office action"
 * and "a response was filed" — sentence fragments in a list that has no
 * sentence around them, and the first of those was the vaguest line on a panel
 * whose entire subject is that letter. A row in a dated list is a label.
 */
function plainAction(milestone: Milestone): string {
  switch (milestone.kind) {
    case "filed":
      return "Application filed";
    case "office-action":
      return "Non-final office action issued";
    case "final-refusal":
      return "Final refusal issued";
    case "priority-action":
      return "Priority action issued";
    case "suspended":
      return "Application suspended";
    case "response":
      return "Response filed";
    case "examiners-amendment":
      return "Examiner’s amendment, made by agreement";
    case "approved":
      return "Approved for publication";
    case "published":
      return "Published for opposition";
    case "opposed":
      return `Opposition filed${milestone.proceedingNumber ? ` (${milestone.proceedingNumber})` : ""}`;
    case "opposition-extension":
      return "Extension of time to oppose";
    case "allowed":
      return "Notice of Allowance issued";
    case "statement-of-use":
      return "Statement of Use, or a request for more time to file one";
    case "registered":
      return "Mark registered";
    case "maintenance":
      return "Maintenance filing";
    case "abandoned":
      return "Application abandoned";
    case "cancelled":
      return "Registration cancelled";
    case "expired":
      return "Registration expired";
    case "petition":
      return "Petition filed";
  }
}
