/**
 * Every mark reading a term, and the state of each — the "is this name taken?"
 * screen.
 *
 * WHAT IT IS FOR. Somebody weighing up a name wants to see the field at once:
 * how many marks read it, how many are still live, which classes they sit in,
 * who holds them. Resolving the term to a COMPANY answered a question they did
 * not ask, and the eighteen owners it offered for "Pixate" — Pirate Mike's,
 * Captain Sundae, AMPLIFY SNACK BRANDS — were the fuzzy tail of the index's
 * search presented as matches.
 *
 * THE ANSWER LEADS, and that is the whole layout. The first version stacked
 * five sections at identical weight and pushed the figure a reader acts on off
 * the bottom of a phone. Here one sentence carries it, the proportion follows,
 * and every other panel is subordinate.
 *
 * WHAT IT REFUSES TO BE. Not a clearance opinion and not a risk score. It
 * counts what the register records and shows every row behind every number;
 * whether a live mark actually bars a new one turns on goods, channels and mark
 * strength under a multi-factor legal test, on evidence prop does not hold.
 * § Out of scope governs it and the note at the foot says so plainly.
 */
import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { statusAdds } from "@/services/display";
import { CollapsiblePanel, Panel } from "./primitives";
import { RecordSheet } from "./RecordSheet";
import { ShareButton } from "./ShareButton";
import {
  describeLandscape,
  US_REGISTER,
  verdictLines,
  type LandscapeResult,
  type LandscapeMark,
  type RegisterVoice,
} from "@/services/mark-landscape";
import type { StatusBucket } from "@/domain/types";

/**
 * The buckets in the order a reader weighs them: living rights first.
 *
 * DEAD IS BLACK, NOT GREY, and undetermined takes the grey. Measured on
 * "Pixate" the whole landscape is four dead marks, so the divided bar was 100%
 * `border-strong` — a bar so pale it read as an EMPTY track, on a panel whose
 * entire finding is that four marks exist. Grey said "nothing here" about the
 * one bucket that had everything in it.
 *
 * The ladder tracks certainty rather than importance: black is a settled fact,
 * grey is one Bird could not resolve. That keeps the rule the dashed
 * `StatusPill` border already states — "we could not tell" must not look like
 * "dead" — and widens the gap between them rather than narrowing it.
 *
 * DEAD IS `--dead` AND NOT `--foreground`, WHICH IS A CORRECTION. The two were
 * the same value, so the widest segment of this bar was painted byte for byte
 * the colour of the verdict above it: 1.00:1 between the data and the
 * furniture. `--dead` is a neutral near-black that inverts to a bone in dark
 * mode — the strongest swatch the surface has, at either end.
 *
 * AND UNDETERMINED IS HATCHED RATHER THAN FILLED. Every other bucket is told
 * apart by hue and value, and a reader can lose both; a texture survives
 * greyscale and every kind of colour blindness. It is also the honest picture
 * of the bucket — a status the register did not state should not look like a
 * solid fact.
 */
const BUCKETS: { key: StatusBucket; label: string; bar: string; dot: string; ink: string }[] = [
  { key: "active", label: "Registered", bar: "bg-positive", dot: "bg-positive", ink: "text-white" },
  {
    key: "pending",
    label: "Pending",
    bar: "bg-warning",
    dot: "bg-warning",
    /*
      The amber is bright enough that its own label has to be DARK — white on
      #ffab00 is 1.9:1. Every other segment takes the light ink.
    */
    ink: "text-warning-foreground",
  },
  { key: "inactive", label: "Dead", bar: "bg-dead", dot: "bg-dead", ink: "text-background" },
  {
    key: "undetermined",
    label: "Undetermined",
    bar: "hatch-undetermined",
    dot: "hatch-undetermined",
    ink: "text-dead",
  },
];

/**
 * A SEGMENT ONLY GETS TO SAY ITS COUNT IF THE COUNT FITS.
 *
 * The bar is 28px now rather than 10px, which is enough room for a figure —
 * and a labelled segment is the one thing that survives greyscale, colour
 * blindness and a bad screen all at once. But a 4%-wide sliver cannot hold
 * "34" without clipping it, and a clipped number is worse than none: it reads
 * as a different number. Measured at 320px, the narrowest viewport this
 * product supports, a two-digit figure needs about 11% of the width.
 */
const LABEL_MIN_PERCENT = 12;

const pct = (part: number, whole: number) => (whole === 0 ? 0 : (part / whole) * 100);

/** Every class filter is "all" plus one code. `undefined` is all. */
type ClassFilter = string | undefined;

export function MarkLandscape({
  landscape,
  compact = false,
  collapsed = false,
  voice = US_REGISTER,
}: {
  landscape: LandscapeResult;
  /**
   * Which register answered, in words.
   *
   * The arithmetic, the buckets and `matchTerm` are shared — one definition of
   * "reads this name" for every jurisdiction. Only the three sentences that
   * would be FALSE if copied across change: the adjective, what answered, and
   * what a zero does not mean. See `RegisterVoice`.
   */
  voice?: RegisterVoice;
  /**
   * The ANSWER only — verdict, proportion, counts, caveat — with no class
   * filter, no row lists and no near-misses.
   *
   * WHY A BULK CHECK NEEDS IT. Eight names each rendering a full landscape is
   * eight screens of rows, and the whole point of typing eight names at once is
   * to COMPARE their answers. Measured on "Icq, America online, aim": three
   * full landscapes came to 7,600px, with the third name's 34 live marks
   * burying the two verdicts above it.
   *
   * It is the same component, the same `verdictLines` and the same
   * `describeLandscape` — a screen chooses how MUCH of a landscape to show and
   * never gets its own opinion about what it says. The rows are one tap away on
   * the single-name search.
   */
  compact?: boolean;
  /**
   * FOLDED AWAY, BEHIND A HEADER THAT STILL STATES THE ANSWER.
   *
   * Somebody who typed "iPod patents" asked about patents. The marks still
   * belong on the screen — they are the evidence for the sentence naming the
   * company whose patents these are, and a term is legitimately a mark and a
   * subject at once — but leading with them answers the wrong question first,
   * and on a phone the patent rows were below a full landscape.
   *
   * The COUNT stays on the closed header, the same rule the dead-marks
   * disclosure follows: a fold may move an answer, never hide one. So the
   * collapsed state still says "54 marks · 18 live", which is the whole verdict
   * in the space of an eyebrow.
   */
  collapsed?: boolean;
}) {
  const [classFilter, setClassFilter] = useState<ClassFilter>(undefined);

  /*
    ONE SHEET FOR THE WHOLE LANDSCAPE, NOT ONE PER ROW.

    A landscape lists every counted mark and up to a dozen near-misses, so a
    `<Drawer>` per row would mount a portal, an overlay and a focus trap for
    every one of thirty rows to have at most one of them open. The open mark is
    state here and the sheet is rendered once.

    `openMark` is kept while `open` goes false so the sheet still has its
    content to draw during the close animation — clearing both together empties
    the panel mid-slide, which reads as the sheet breaking rather than leaving.
  */
  const [openMark, setOpenMark] = useState<LandscapeMark | undefined>(undefined);
  const [sheetOpen, setSheetOpen] = useState(false);
  const openRecord = (mark: LandscapeMark) => {
    setOpenMark(mark);
    setSheetOpen(true);
  };

  const total = landscape.marks.length;
  const verdict = verdictLines(landscape, voice);

  /*
   * The filter narrows the LIST, never the verdict. "Is this name taken" is a
   * question about the whole register; "how crowded is my class" is the next
   * one down, and answering the second in the headline would overstate how
   * clear the name is.
   */
  const shown = useMemo(
    () =>
      classFilter
        ? landscape.marks.filter((mark) => mark.niceClasses.includes(classFilter))
        : landscape.marks,
    [landscape.marks, classFilter],
  );
  /*
   * Live and dead are DIFFERENT QUESTIONS, so they are different sections.
   * "Which rights could bite me" is answered by eleven rows; "what has been
   * tried here before" is answered by thirty-six, and mixing them buried the
   * first under the second.
   */
  const [live, dead] = useMemo(() => {
    const alive: LandscapeMark[] = [];
    const gone: LandscapeMark[] = [];
    for (const mark of shown) {
      (mark.status === "active" || mark.status === "pending" ? alive : gone).push(mark);
    }
    return [alive, gone] as const;
  }, [shown]);

  if (total === 0 && landscape.excluded === 0) return null;

  const body = (
    <div className="space-y-4">
      {/* ---------- the answer ---------- */}
      <Panel>
        {/*
          THE SHARE CONTROL SITS ON THE ANSWER, not in a menu. This panel IS
          the result somebody wants to send — "here is what the register says
          about that name" — and a search is shareable by its own `?q=`, which
          re-runs the same reading rather than pointing at a stored snapshot.
        */}
        <div
          className={cn(
            "flex items-start gap-3",
            /*
              A REPEATED FACT IS ONE FACT. Collapsed, the disclosure header
              already names the term, so printing it again eight pixels below
              is the profile header's "Media Temple, Inc. (legal) · MEDIA
              TEMPLE, INC. (legal)" arriving in a different panel. `justify-end`
              rather than `justify-between`, which with one child would push the
              share control to the left — the masthead's documented trap.
            */
            collapsed ? "justify-end" : "justify-between",
          )}
        >
          {collapsed ? null : (
            <p className="min-w-0 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
              {voice.short === "US" ? "Marks" : `${voice.short} marks`} reading “{landscape.term}”
            </p>
          )}
          {/*
            THE LANDSCAPE SHARES A PICTURE, and it is the only surface that
            does. This card IS an answer — two lines and a proportion — so it
            renders as an image somebody can send; a record page is a page, and
            a photograph of one would just be a worse way to read it.
          */}
          <ShareButton
            path={`/?q=${encodeURIComponent(landscape.term)}`}
            label={`Share the marks reading “${landscape.term}”`}
            landscape={landscape}
            className="-mr-1.5 -mt-2.5"
          />
        </div>

        {/*
          ONE LINE IF IT FITS, ONE SENTENCE PER LINE IF IT DOES NOT — the same
          rule the share card follows, and this was a hard `<br />`.

          The verdict is two sentences that read as one statement: "60 US marks
          have this name. 14 are live." Breaking after the first sentence at
          every width made the second look like a separate finding, and left a
          short line beside a long one even on a desktop, where the pair fits
          across less than half the panel.

          Two things make it fit rather than merely un-break it.

          THE SIZE IS FLUID, NOT STEPPED, because what has to fit varies with
          the ANSWER as much as with the screen: this verdict is 40 characters
          and "No US mark has this name. The index returned 12 near-misses,
          uncounted." is 71. A breakpoint picks a size per width; `clamp()`
          picks one per width and lets the longer verdict wrap under it. The
          ceiling is the old `text-2xl`, so nothing about the desktop headline
          changes; the ramp is measured rather than chosen — at 4.3vw the
          ordinary verdict is one line from 360px up, with about 4% of width to
          spare against a font stack that resolves differently per platform.

          EACH SENTENCE IS ITS OWN INLINE BOX, so the break lands where a
          reader would put it. Left to wrap as plain text at 320px, `balance`
          split it as "60 US marks have / this name. 14 are live." — a sentence
          broken across lines mid-clause, which reads as a rendering fault.
          Two `inline-block` spans sit together while they fit and take a line
          each when they do not; a single sentence too wide for the panel still
          wraps INSIDE its own box rather than overflowing it, which is what
          keeps the longest verdict from clipping.
        */}
        <p className="mt-2.5 text-pretty text-[clamp(0.9375rem,4.3vw,1.5rem)] font-semibold leading-[1.25] tracking-tight text-foreground">
          <span className="tabular-nums inline-block">{verdict.count}</span>{" "}
          <span
            className={cn(
              "inline-block",
              landscape.live === 0 ? "text-muted-foreground" : "text-foreground",
            )}
          >
            <span className="tabular-nums">{verdict.live}</span>
          </span>
        </p>

        {total > 0 ? (
          <>
            {/*
             * One divided bar rather than four cards. The question is a
             * proportion — how much of this field is still alive — and that is
             * what a single bar shows and four separate figures do not.
             */}
            <div
              /*
                28px, not 10px. The old bar spent about 28 square pixels of
                colour on each category — the whole finding of the panel,
                rendered too small to read a tone off. At this height the
                segments can also carry their own counts, which is the one
                channel no colour vision or greyscale takes away.
              */
              className="mt-4 flex h-7 w-full gap-0.5 overflow-hidden rounded-lg bg-muted"
              role="img"
              aria-label={BUCKETS.filter((b) => landscape.status[b.key] > 0)
                .map((b) => `${String(landscape.status[b.key])} ${b.label.toLowerCase()}`)
                .join(", ")}
            >
              {BUCKETS.map((bucket) => {
                const count = landscape.status[bucket.key];
                if (count === 0) return null;
                const width = pct(count, total);
                return (
                  <span
                    key={bucket.key}
                    className={cn(
                      /*
                        `swatch` is the ink hairline. It is what lets the amber
                        be a real amber: a bright fill needs a contrasting
                        BOUNDARY rather than a darker fill, and requiring the
                        fill to carry it is what made every tone an olive.
                      */
                      "swatch spring flex items-center justify-center transition-[width]",
                      bucket.bar,
                    )}
                    style={{ width: `${String(width)}%` }}
                  >
                    {width >= LABEL_MIN_PERCENT ? (
                      <span aria-hidden className={cn("num text-[11px] font-semibold", bucket.ink)}>
                        {count}
                      </span>
                    ) : null}
                  </span>
                );
              })}
            </div>

            <dl className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
              {BUCKETS.filter((b) => landscape.status[b.key] > 0 || b.key !== "undetermined").map(
                (bucket) => (
                  <div key={bucket.key} className="flex min-w-0 items-center gap-1.5">
                    <span aria-hidden className={cn("swatch size-2 rounded-full", bucket.dot)} />
                    <dt className="text-xs text-muted-foreground">{bucket.label}</dt>
                    <dd className="text-xs font-semibold tabular-nums text-foreground">
                      {landscape.status[bucket.key]}
                    </dd>
                  </div>
                ),
              )}
            </dl>
          </>
        ) : null}

        <p className="mt-3.5 text-pretty text-xs leading-relaxed text-muted-foreground">
          {describeLandscape(landscape, voice)}
        </p>
      </Panel>

      {compact ? null : (
        <>
          {/* ---------- class filter ---------- */}
          {landscape.classes.length > 1 ? (
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
              <ClassChip
                label="All classes"
                count={total}
                selected={classFilter === undefined}
                onSelect={() => setClassFilter(undefined)}
              />
              {/*
                THE CHIP CARRIES THE NUMBER THE LIST WILL ACTUALLY SHOW.
                `landscape.classes` counts a mark once per class it is filed
                in, which is the right denominator for "how crowded is this
                class" and the wrong one for a chip that filters a list: a chip
                reading 25 above a list of 18 is two numbers for one filter
                with nothing on screen reconciling them, and § Quantification
                requires every headline number to equal what its own filter
                returns.
              */}
              {landscape.classes.map((entry) => (
                <ClassChip
                  key={entry.code}
                  label={entry.code}
                  count={landscape.marks.filter((m) => m.niceClasses.includes(entry.code)).length}
                  selected={classFilter === entry.code}
                  onSelect={() =>
                    setClassFilter(classFilter === entry.code ? undefined : entry.code)
                  }
                />
              ))}
            </div>
          ) : null}

          {/* ---------- live marks, then the dead ones folded away ---------- */}
          {total > 0 ? (
            <div className="space-y-3">
              {classFilter ? (
                /*
                  THE LIVE COUNT IS STATED ONCE, ON THE HEADING IT BELONGS TO.
                  This sentence said "12 live" and the "Live 12" heading forty
                  pixels below said it again — one number, twice, with nothing
                  distinguishing the two. What only this line can say is the
                  DENOMINATOR: how many of the class are being shown at all.
                */
                <p className="text-xs text-muted-foreground">
                  Showing <span className="tabular-nums">{shown.length}</span> of{" "}
                  <span className="tabular-nums">{total}</span> in class {classFilter}.
                </p>
              ) : null}

              {live.length > 0 ? (
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-foreground">
                    Live{" "}
                    <span className="tabular-nums font-normal text-muted-foreground">
                      {live.length}
                    </span>
                  </h3>
                  <Panel className="p-0">
                    <ul className="divide-y divide-border">
                      {live.map((mark) => (
                        <MarkRow key={mark.assetId} mark={mark} onOpen={openRecord} />
                      ))}
                    </ul>
                  </Panel>
                </div>
              ) : null}

              {/*
               * THE DEAD ONES FOLD AWAY. Measured on "altavista": 47 marks, 11
               * live, 36 dead. Listed flat, the nine registered marks a reader has
               * to weigh sat under thirty-six rows of "Cancelled — Section 8".
               *
               * Folded, not dropped: the count is on the header, so the section
               * states its own denominator and nothing goes missing silently —
               * which is the rule every other number on this screen obeys.
               *
               * AND IT IS `CollapsiblePanel`, WHICH IT SPENT ITS WHOLE LIFE NOT
               * BEING. This was a bordered button with a SEPARATE panel below it
               * on `mt-2`, so opening it pushed a detached card into the page
               * rather than growing the one that was tapped — nothing tied the
               * rows to the control that revealed them, and on a phone the header
               * scrolls away before the first row arrives. The shared component
               * is one surface: the rows appear INSIDE the panel, under a
               * hairline, and the fold is animated rather than a hard swap.
               *
               * It also had none of what that component already solves — the
               * `0fr -> 1fr` fold, `aria-controls` tying the header to the body,
               * `inert` keeping Tab out of a closed list, and a body that stays
               * mounted so a printed report carries it. Four copies of a
               * disclosure was three too many; § One logo runner, not two,
               * arriving from a new direction.
               */}
              {dead.length > 0 ? (
                <CollapsiblePanel
                  headingLevel={3}
                  flush
                  defaultOpen={false}
                  meta={(open) => (open ? "Hide" : "Show")}
                  title={
                    <span className="flex items-center gap-2.5">
                      {/*
                        The dot is the STATUS, not an ornament: black is dead, the
                        same swatch the bar and the legend use. It is the one
                        piece of the old header worth keeping.
                      */}
                      <span aria-hidden className="swatch size-1.5 shrink-0 rounded-full bg-dead" />
                      <span className="font-medium">
                        Dead{" "}
                        <span className="tabular-nums font-normal text-muted-foreground">
                          {dead.length}
                        </span>
                      </span>
                    </span>
                  }
                >
                  <ul className="divide-y divide-border">
                    {dead.map((mark) => (
                      <MarkRow key={mark.assetId} mark={mark} onOpen={openRecord} />
                    ))}
                  </ul>
                </CollapsiblePanel>
              ) : null}
            </div>
          ) : null}

          {/* ---------- near misses ---------- */}
          {landscape.nearMisses.length > 0 ? (
            <Panel>
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-sm font-semibold text-foreground">Similar, not counted</h3>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {landscape.excluded}
                </span>
              </div>
              <p className="mt-1 text-pretty text-xs leading-relaxed text-muted-foreground">
                The index searches loosely, so it also returned these. Their text does not contain “
                {landscape.term}”, so Bird does not count them — whether they are close enough to
                matter is a judgement it will not make for you.
              </p>

              <ul className="mt-3 space-y-2">
                {landscape.nearMisses.map((mark) => (
                  <li key={mark.assetId} className="flex min-w-0 items-center gap-2.5">
                    <span
                      aria-hidden
                      className={cn(
                        "swatch size-1.5 shrink-0 rounded-full",
                        BUCKETS.find((b) => b.key === mark.status)?.dot,
                      )}
                    />
                    {/*
                  Same dead link as the counted rows carried: `/asset/{id}` on a
                  landscape mark resolves nothing, because these are
                  canonicalized under a synthetic entity with no profile. The
                  register's own record always resolves.
                */}
                    <NearMissLink mark={mark} onOpen={openRecord} />
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      {mark.nativeStatus ?? BUCKETS.find((b) => b.key === mark.status)?.label}
                    </span>
                  </li>
                ))}
              </ul>

              {landscape.excluded > landscape.nearMisses.length ? (
                <p className="mt-3 text-xs text-muted-foreground">
                  and{" "}
                  <span className="tabular-nums">
                    {landscape.excluded - landscape.nearMisses.length}
                  </span>{" "}
                  more.
                </p>
              ) : null}
            </Panel>
          ) : null}

          <p className="text-pretty text-[11px] leading-relaxed text-muted-foreground">
            US register records from a third-party index, retrieved just now.
            {landscape.truncated
              ? " More marks matched than were retrieved, so this is a floor rather than a total."
              : ""}{" "}
            Shows what is recorded — not whether a name can be registered, and not whether anything
            would be confused with anything else.
          </p>

          <RecordSheet mark={openMark} open={sheetOpen} onOpenChange={setSheetOpen} />
        </>
      )}
    </div>
  );

  if (!collapsed) return body;

  /*
    `flush`, because the body is a stack of panels rather than prose — inside
    the disclosure's own padding they would sit in a box within a box. The
    hairline under the header is what says they are in this panel rather than
    beneath it.
  */
  return (
    <CollapsiblePanel
      flush
      defaultOpen={false}
      title={<>Marks reading “{landscape.term}”</>}
      meta={(open) =>
        open
          ? "Hide"
          : `${String(total)} mark${total === 1 ? "" : "s"} · ${String(landscape.live)} live`
      }
    >
      <div className="p-3 sm:p-4">{body}</div>
    </CollapsiblePanel>
  );
}

function ClassChip({
  label,
  count,
  selected,
  onSelect,
}: {
  label: string;
  count: number;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        "spring-snappy flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] transition-[color,background-color,border-color,transform] active:scale-95",
        selected
          ? "border-primary bg-accent font-medium text-accent-foreground"
          : "border-border bg-card text-foreground hover:border-border-strong",
      )}
    >
      {label}
      <span
        className={cn(
          "tabular-nums",
          selected ? "text-accent-foreground" : "text-muted-foreground",
        )}
      >
        {count}
      </span>
    </button>
  );
}

/**
 * A near-miss row: opens the record sheet, or plain text when there is no
 * serial.
 *
 * A near-miss is uncounted, not unimportant — for "Pixate" the index returns
 * PIRATE MIKE'S, registered and live, which is the single most
 * decision-relevant row on the screen. So it opens the same sheet the counted
 * rows do; being outside prop's count is a statement about the ARITHMETIC, not
 * a reason to make the record harder to read.
 */
function NearMissLink({
  mark,
  onOpen,
}: {
  mark: LandscapeMark;
  onOpen: (mark: LandscapeMark) => void;
}) {
  const className = "min-w-0 flex-1 basis-32 truncate text-sm text-foreground";

  /*
    No serial, no sheet: the index is keyed by serial, so there is nothing to
    retrieve and nothing to link to. Plain text is the same rule the rest of
    this file follows — prop never invents an identifier to make a row
    clickable.
  */
  return mark.serialNumber ? (
    <button
      type="button"
      onClick={() => onOpen(mark)}
      className={cn(
        className,
        "focus-ring rounded-sm text-left underline-offset-2 hover:underline",
      )}
      title={`Open the register record for serial ${mark.serialNumber}`}
    >
      {mark.text}
    </button>
  ) : (
    <span className={className}>{mark.text}</span>
  );
}

/**
 * One mark, and TWO destinations, because a row raises two questions.
 *
 * THE WHOLE CARD IS THE TARGET, AND IT USED TO BE THE WORDMARK ALONE — about
 * fifteen characters of a card the width of a phone. Everything else on the row
 * looked clickable and was not.
 *
 * IT ALSO USED TO GO NOWHERE. The link was `/asset/{id}`, and that page resolves
 * a record out of its owner's PROFILE — no register offers "fetch one record by
 * prop's canonical id". A landscape's marks are canonicalized under the
 * synthetic entity `tm-landscape`, which has no profile, so every mark in every
 * landscape landed on "Record not found. Open it from a profile so prop knows
 * which portfolio it belongs to." Making that target bigger would have made a
 * dead end easier to hit.
 *
 * So the card opens the REGISTER's own record on TSDR, which always resolves
 * and is the authoritative copy — the same place every source record already
 * links to for verification. And the OWNER gets its own link into prop's entity
 * resolution (`/?q=`), which is the established answer to "which company is
 * this string": the logo funnel hands recorded owners over the same way, rather
 * than deciding from the name.
 *
 * Stretched-link pattern: the wordmark is the real anchor and its `::after`
 * covers the card, so the accessibility tree still sees one link per row rather
 * than a card-shaped div with a click handler. The owner sits above it on `z-10`
 * — nesting one anchor inside another is invalid, and this is how you get two
 * targets without doing that.
 */
function MarkRow({ mark, onOpen }: { mark: LandscapeMark; onOpen: (mark: LandscapeMark) => void }) {
  const bucket = BUCKETS.find((b) => b.key === mark.status);
  const record = !!mark.serialNumber;
  const rest = [
    mark.niceClasses.length > 0 ? `class ${mark.niceClasses.join(", ")}` : "",
    mark.filingYear ? `filed ${String(mark.filingYear)}` : "",
  ].filter(Boolean);

  return (
    <li
      className={cn(
        "relative flex min-w-0 px-4 py-3.5 transition-colors",
        record && "hover:bg-muted/50",
      )}
    >
      {/*
        ONE DOT PER ROW, AND IT IS THE ONE BESIDE THE WORD. A row carried a
        swatch at the mark AND a swatch at the status label 300px away, both
        the same colour, both saying the same thing — with the register's own
        wording underneath saying it a third time. The leading dot was the copy
        that said it without a label attached, so it is the one that goes: at
        11px a bare dot is a tone a reader has to remember the key for, while
        the one at the right edge sits against the word it encodes.
      */}
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2.5">
          {record ? (
            <button
              type="button"
              onClick={() => onOpen(mark)}
              /*
                A row prop holds no serial for opens nothing — the index is
                keyed by serial, so there is no record to retrieve and TSDR
                takes no other handle either. Rendering it as plain text is the
                same rule as everywhere else here: prop never invents an
                identifier to make a row clickable.

                Still the stretched-target pattern, now on a button: `::after`
                covers the card, so the whole row is the hit area while the
                accessibility tree sees ONE control per row rather than a
                card-shaped div with a click handler. `text-left` because a
                button centres its text and a wordmark is not a label.
              */
              className="focus-ring min-w-0 rounded-sm text-left text-[15px] font-medium text-foreground underline-offset-2 after:absolute after:inset-0 hover:underline"
              title={`Open the register record for serial ${mark.serialNumber ?? ""}`}
            >
              {mark.text}
            </button>
          ) : (
            <span className="min-w-0 text-[15px] font-medium text-foreground">{mark.text}</span>
          )}
          {/*
           * Only the BUCKET goes in the right-hand column — one short word.
           * The register's own wording used to live here in a 92px box and
           * "Response after non-final action — Entered mediathreat letter"
           * wrapped over the owner line and truncated mid-word. It now has its
           * own line below and is free to wrap.
           */}
          {/*
            The DOT carries the tone, not the text. At 11px a green or a yellow
            dark enough to be readable has lost most of what makes it green or
            yellow — dark yellow at this size reads olive, which is how
            "pending" came to look brown. The swatch beside it is the hue at
            full strength and is what the eye picks up scanning a column.
          */}
          <span
            className={cn(
              "flex shrink-0 items-center gap-1.5 text-[11px] font-medium",
              mark.status === "active" && "text-positive-foreground",
              mark.status === "pending" && "text-warning-foreground",
              mark.status === "inactive" && "text-foreground",
              mark.status === "undetermined" && "text-muted-foreground",
            )}
          >
            <span
              aria-hidden
              className={cn(
                "swatch size-1.5 shrink-0 rounded-full",
                mark.status === "active" && "bg-positive",
                mark.status === "pending" && "bg-warning",
                mark.status === "inactive" && "bg-dead",
                mark.status === "undetermined" && "bg-muted-foreground",
              )}
            />
            {bucket?.label}
          </span>
        </div>

        <p className="mt-0.5 text-pretty text-xs leading-snug text-muted-foreground">
          {mark.owner ? (
            /*
              Deciding which company a string means was never possible from the
              string. Offering the register's own answer is — so the owner hands
              off to entity resolution rather than asserting anything.
            */
            <Link
              to="/"
              search={{ q: mark.owner }}
              className="relative z-10 underline-offset-2 hover:text-foreground hover:underline"
              title={`Resolve “${mark.owner}” against the registers`}
            >
              {mark.owner}
            </Link>
          ) : (
            "owner not recorded"
          )}
          {rest.length > 0 ? ` · ${rest.join(" · ")}` : ""}
        </p>

        {/*
          A ROW SAID ITS STATUS THREE TIMES: a dot beside the mark, the bucket
          label at the right edge, and the register's own wording underneath —
          which for most records is that same word again. Only the part the
          register ADDS survives; see `statusAdds`.
        */}
        {statusAdds(mark.nativeStatus, BUCKETS.find((b) => b.key === mark.status)?.label ?? "") ? (
          <p className="mt-0.5 text-pretty text-[11px] leading-snug text-muted-foreground">
            {statusAdds(mark.nativeStatus, BUCKETS.find((b) => b.key === mark.status)?.label ?? "")}
          </p>
        ) : null}
      </div>
    </li>
  );
}
