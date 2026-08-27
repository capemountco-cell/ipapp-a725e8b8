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
import { useEffect, useRef, useState } from "react";
import type { IpAsset } from "@/domain/types";
import { cn } from "@/lib/utils";
import { statusEventTone } from "@/services/normalize";
import { getRegister } from "@/domain/registers";
import { explainStatus, longDate } from "@/services/status-explanation";
import type { ResolvedWindow } from "@/services/status-explanation";
import { CollapsiblePanel, KeyValue, Panel, SectionHeading } from "./primitives";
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

      <div className="mt-3 border-t border-border pt-3">
        <p className="label-eyebrow">Source-native status</p>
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
          Normalized to{" "}
          <span className="font-medium text-foreground">{statusLabel(asset.status)}</span>. A
          terminal status reported by any register is never presented as active.
        </p>
      </div>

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
export function StatusHistory({ asset }: { asset: IpAsset }) {
  return (
    <Panel>
      <SectionHeading
        title="Status history"
        hint="Dated milestones as the registers recorded them, oldest first."
      />
      {asset.statusEvents.length === 0 ? (
        <p className="text-sm text-muted-foreground">No dated events accompany this record.</p>
      ) : (
        <ol className="relative space-y-4 pl-6">
          {asset.statusEvents.map((event) => {
            const tone = EVENT_TONE_STYLE[statusEventTone(event)];
            return (
              <li key={event.id} className="relative">
                {/*
                  The rail segment belongs to the event BELOW it, so its colour
                  is that event's — the line leading into a grant is green, the
                  line leading into an abandonment is red. Drawn per item rather
                  than as one full-height rule so the history reads as a
                  sequence of transitions.
                */}
                <span
                  aria-hidden
                  className={cn("absolute -left-6 top-3 h-full w-px", tone.rail, "last:hidden")}
                />
                <span
                  aria-hidden
                  className={cn(
                    "spring-snappy absolute -left-[26px] top-1 size-2 rounded-full ring-4 transition-colors",
                    tone.dot,
                  )}
                />
                <p className="num text-[11px] text-muted-foreground">{event.at}</p>
                <p className={cn("mt-0.5 text-sm font-medium", tone.label)}>{event.code}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  {event.description}
                </p>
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
            "mt-1 text-sm leading-relaxed text-foreground",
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
export function StatusExplanationPanel({
  asset,
  now = new Date(),
}: {
  asset: IpAsset;
  now?: Date;
}) {
  const explanation = explainStatus(asset, now);

  return (
    <CollapsiblePanel
      title="Why this status"
      hint="What the register's own rules say about a record in this state."
      defaultOpen={false}
      meta={(open) => (
        <>
          {explanation.routes.length ? (
            <span className="hidden sm:inline">
              <span className="num">{explanation.routes.length}</span> route
              {explanation.routes.length === 1 ? "" : "s"}
            </span>
          ) : null}
          <span className="underline decoration-border underline-offset-4">
            {open ? "Hide" : "Show"}
          </span>
        </>
      )}
    >
      <p className="label-eyebrow">The register&rsquo;s own words</p>
      <p className="mt-1 text-sm font-medium text-foreground">
        {explanation.headline}
        {explanation.code ? (
          <span className="ml-1.5 font-normal text-muted-foreground">
            &middot; USPTO status code <span className="num">{explanation.code}</span>
          </span>
        ) : null}
      </p>

      <div className="mt-3 space-y-2">
        {explanation.meaning.map((paragraph) => (
          <p key={paragraph} className="text-sm leading-relaxed text-foreground">
            {paragraph}
          </p>
        ))}
      </div>

      {explanation.course.length > 0 ? (
        <div className="mt-3 border-t border-border pt-3">
          <p className="label-eyebrow">On this record</p>
          <div className="mt-1 space-y-2">
            {explanation.course.map((note) => (
              <p key={note.text} className="text-sm leading-relaxed text-foreground">
                {note.text}
              </p>
            ))}
          </div>
        </div>
      ) : null}

      {explanation.routes.length > 0 ? (
        <div className="mt-3 border-t border-border pt-3">
          <p className="label-eyebrow">What the register allows from here</p>
          <ul className="mt-1 space-y-3">
            {explanation.routes.map((route) => (
              <li key={route.title}>
                <p className="text-sm font-medium text-foreground">{route.title}</p>
                <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">
                  {route.detail}
                </p>
                {route.window ? <WindowLine window={route.window} /> : null}
                <p className="mt-1 text-[11px] text-muted-foreground">{route.authority}</p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="mt-3 border-t border-border pt-3">
        <p className="label-eyebrow">What this does not say</p>
        <ul className="mt-1 space-y-1">
          {explanation.limits.map((limit) => (
            <li key={limit} className="text-xs leading-relaxed text-muted-foreground">
              {limit}
            </li>
          ))}
        </ul>
      </div>
    </CollapsiblePanel>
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
    <p
      /*
        THE STATE SENTENCE IS ALWAYS THE INK, AND ONLY A LIVE WINDOW TAKES
        WEIGHT. "This window closed 30 October 2021" is the most
        decision-relevant line on the panel and it was set in exactly the same
        muted grey as the arithmetic behind it, so the fact and its apparatus
        read as one paragraph of small print. Weight separates a window still
        open from one that has closed; ink separates both from the sentence
        explaining what they were measured against. No hue, per § Design — four
        colours on this screen already mean four register facts.
      */
      className={cn("mt-1.5 text-sm leading-relaxed text-foreground", live && "font-medium")}
    >
      {w.state === "not-yet" && opens ? `Opens ${opens} and closes ${closes}.` : null}
      {w.state === "open" ? `Open until ${closes}.` : null}
      {w.state === "grace" && grace
        ? `The main period closed ${closes}. A further period runs to ${grace} on a surcharge.`
        : null}
      {w.state === "closed"
        ? grace
          ? `This window closed ${closes}, and the further period on a surcharge closed ${grace}.`
          : `This window closed ${closes}.`
        : null}{" "}
      <span className="font-normal text-muted-foreground">
        Measured from {w.anchorName}
        {measured ? (
          <>
            , which this record dates <span className="num">{measured}</span>
          </>
        ) : null}
        .{w.proxyNote ? ` ${w.proxyNote}` : ""}
      </span>
    </p>
  );
}
