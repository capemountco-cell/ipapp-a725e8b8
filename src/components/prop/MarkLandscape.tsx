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
import { SlidersHorizontal } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { statusAdds } from "@/services/display";
import { BUCKETS, StatusBar } from "./StatusBar";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CollapsiblePanel, Panel } from "./primitives";
import { RecordSheet } from "./RecordSheet";
import { ShareButton } from "./ShareButton";
import {
  describeLandscape,
  US_REGISTER,
  termMatchRank,
  verdictLines,
  type LandscapeResult,
  type LandscapeMark,
  type RegisterVoice,
} from "@/services/mark-landscape";
import type { StatusBucket } from "@/domain/types";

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

  /*
    FILTER NARROWS AND ORDERS THE LIST ON SCREEN. IT DOES NOT RUN A SEARCH.

    This was a panel under the search box with its own filters, its own submit
    and its own results — so a reader who wanted to narrow the 120 marks in
    front of them got a SECOND list of 120 instead, and the rows in it opened a
    record page that cannot resolve. The controls belong to the list they
    control, and they belong beside it rather than a fold above it.

    THREE CONTROLS, NOT SIX, AND EACH DROPPED ONE HAS A REASON.
      - CLASS already has the chips above, with the count each filter returns.
        Repeating it here is one fact twice.
      - OWNER COUNTRY is gone because a counted mark carries its text, owner,
        status, classes, filing year and serial — and nothing about where the
        owner is. A control that cannot filter is worse than no control.
      - FILING is by YEAR, because `filingYear` is what a mark carries. A date
        picker would promise a precision the data has not got.

    AND THERE IS NO SUBMIT, so there is nothing to be disabled. Every control
    applies as it changes, which is what lets the heading say "12 of 49" and
    mean it.
  */
  const filterId = useId();
  const [filterOpen, setFilterOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"all" | StatusBucket>("all");
  const [sort, setSort] = useState<"relevance" | "exact" | "newest" | "oldest">("relevance");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const filtered =
    statusFilter !== "all" || sort !== "relevance" || fromDate !== "" || toDate !== "";
  const clearFilter = () => {
    setStatusFilter("all");
    setSort("relevance");
    setFromDate("");
    setToDate("");
  };

  const total = landscape.marks.length;
  const verdict = verdictLines(landscape, voice);

  /*
   * The filter narrows the LIST, never the verdict. "Is this name taken" is a
   * question about the whole register; "how crowded is my class" is the next
   * one down, and answering the second in the headline would overstate how
   * clear the name is.
   */
  const shown = useMemo(() => {
    /*
      COMPARED AS `YYYY-MM-DD` STRINGS, WHICH IS AN ORDERING RATHER THAN A
      SHORTCUT: an ISO date sorts lexically exactly as it sorts chronologically,
      so this needs no parsing and cannot drift a day across a timezone — which
      `new Date("2015-03-14")` genuinely can.
    */
    const from = /^\d{4}-\d{2}-\d{2}$/.test(fromDate) ? fromDate : undefined;
    const to = /^\d{4}-\d{2}-\d{2}$/.test(toDate) ? toDate : undefined;
    const kept = landscape.marks.filter((mark) => {
      if (classFilter && !mark.niceClasses.includes(classFilter)) return false;
      if (statusFilter !== "all" && mark.status !== statusFilter) return false;
      /*
        A MARK WITH NO FILING DATE IS NOT EXCLUDED BY A BOUND IT CANNOT BE
        COMPARED AGAINST. The register publishes some marks with no filing date
        at all, and dropping those on a `from` bound would report them as
        outside a range Bird never measured them against — a gap presented as a
        finding, which is § Live sources rule 6 arriving in a filter.
      */
      if (mark.filingDate) {
        if (from !== undefined && mark.filingDate < from) return false;
        if (to !== undefined && mark.filingDate > to) return false;
      }
      return true;
    });
    if (sort === "relevance") return kept;
    /*
      SORTED HERE, NOT AT THE INDEX. `termMatchRank` is the same grading the
      count uses, so "exact" means on this list what it means in the verdict
      above it. The retrieved order is kept inside each grade, so an ordering
      reorders and changes nothing else.
    */
    return [...kept]
      .map((mark, i) => ({ mark, i }))
      .sort((a, b) => {
        if (sort === "exact") {
          const rank =
            termMatchRank(a.mark.text, landscape.term) - termMatchRank(b.mark.text, landscape.term);
          if (rank !== 0) return rank;
        } else {
          // A mark with no filing year sorts last either way: it is unplaced,
          // not oldest and not newest.
          const ay = a.mark.filingYear;
          const by = b.mark.filingYear;
          if (ay === undefined || by === undefined) {
            if (ay !== by) return ay === undefined ? 1 : -1;
          } else if (ay !== by) {
            return sort === "newest" ? by - ay : ay - by;
          }
        }
        return a.i - b.i;
      })
      .map((entry) => entry.mark);
  }, [landscape.marks, landscape.term, classFilter, statusFilter, sort, fromDate, toDate]);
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

  /**
   * The buckets the folded section actually holds, in bar order.
   *
   * THE FOLD IS "NOT LIVE", AND IT WAS LABELLED "DEAD". `undetermined` is not
   * `active` or `pending`, so it lands here — and the header printed
   * `Dead {gone.length}` with the black dead swatch beside it, which reported a
   * status the register never stated as a settled one. Measured on
   * "Instacart": the legend read `Dead 0 · Undetermined 1` and the fold forty
   * pixels below it read `Dead 1`, on the same screen, about the same mark.
   *
   * That is § Live sources rule 7 arriving in a heading — the rule the
   * normalizer obeys, undone by the thing that names its output — and it is
   * also a count that does not reconcile with the legend above it, which
   * § Quantification asks of every number here.
   *
   * So the header names what is in it. One bucket reads as it always did; two
   * read as the legend does, because the legend is the component that already
   * decides what a bucket is called and what colour it takes. Never a fifth
   * word covering both: "Dead or undetermined" is Bird summarising two
   * different facts into one, which is what the black dot was doing.
   */
  const goneBuckets = useMemo(
    () =>
      BUCKETS.filter((bucket) => bucket.key !== "active" && bucket.key !== "pending")
        .map((bucket) => ({ ...bucket, count: dead.filter((m) => m.status === bucket.key).length }))
        .filter((bucket) => bucket.count > 0),
    [dead],
  );

  if (total === 0 && landscape.excluded === 0) return null;

  const body = (
    <div className="space-y-4">
      {/* ---------- the answer ---------- */}
      {/*
        THE ANSWER IS ON PAPER, LIKE EVERY OTHER PANEL, and the dark ground it
        used to have is gone from the product entirely.

        It was the last region on `.instrument`, kept on the argument that
        light is where a NUMBER is: this panel is counted and everything below
        it is read. That survived the profile's metric block moving to paper —
        this really is one numeral and two sentences — and it did not survive
        the screen. A black rectangle dropped into a warm near-white page is a
        different OBJECT, not an emphasis: it reads as a widget somebody
        embedded rather than as this product's own answer, and it took the
        panel's own border with it (`border-transparent`) to stop looking like
        a card.

        What made the figure the light source was never the ground. It is the
        TYPE — 128px at hairline weight, which is how the share card has always
        drawn this same verdict on the same bone, and that card is the version
        of this panel people actually forward.
      */}
      <Panel className="overflow-hidden">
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
            /*
              AND IT SAYS “EXACTLY” WHEN THE COUNT UNDER IT DOES. A narrowed
              panel read "MARKS READING “FARK”" above "4 US marks are exactly
              this name" and below a link offering "see all 60 marks reading
              “Fark”" — one phrase standing for two different figures on one
              card, which is exactly the ambiguity the verdict was reworded to
              remove. The label follows the arithmetic rather than keeping its
              own idea of what was counted.
            */
            <p className="min-w-0 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
              {voice.short === "US" ? "Marks" : `${voice.short} marks`} reading{" "}
              {landscape.wider ? "exactly " : ""}“{landscape.term}”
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
        {/*
          THE VERDICT IS A SENTENCE, AND THE 128px NUMERAL IS GONE.

          The count was pulled out of the sentence and set as a display figure,
          on the argument that the answer is a NUMBER and should be the light
          source for the panel around it. That argument belonged to the dark
          ground: a hairline numeral is the light source when there is
          something to light. On paper it is just very large — measured, the
          figure alone was 128px on a 390px screen and pushed the bar, the
          legend and the caveat most of a fold down, for an answer that reads
          in full in one line at 17px.

          The share card is the check. It has always set this same verdict as
          ONE SENTENCE at a size chosen to fit — and that card is the version
          of this panel people forward, so a screen that shouts where the card
          speaks is the second-copy defect arriving in the type rather than in
          the palette.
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
            <StatusBar counts={landscape.status} total={total} className="mt-4" />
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
            /*
              NO SCROLLBAR UNDER THE CHIPS. On a phone the bar is an overlay
              and invisible at rest; on a desktop set to classic scrollbars it
              is a grey rule sitting under one chip, which reads as a stray
              underline on a row of controls rather than as a scroll
              affordance. The chips clipping at the edge is what says the row
              continues, and it says it on every platform.
            */
            <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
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
              {/*
                THE FILTER BELONGS TO THE WHOLE LIST, AND SCOPING IT TO THE LIVE
                SECTION MADE IT DELETE ITSELF. It sat on the `Live` heading, so
                filtering the list to DEAD emptied that section, unmounted the
                heading, and took the only control that could undo the filter
                down with it — a reader who narrowed to dead marks was left
                looking at a list they could no longer widen, with nothing on
                screen admitting a filter was on. Measured on "Instacart": 103
                marks, status set to Dead, and the control was gone.

                A control that can remove its own affordance is a trap whatever
                it is filtering, so it is hoisted above BOTH sections. § Filter
                already said the controls belong to the list they control; the
                live heading was a narrower thing than the list.
              */}
              <div>
                {/*
                  THE CONTROL SITS ON THE LIST HEADING, TO THE RIGHT OF IT.

                  Hoisting it out of the live SECTION is what stopped it
                  deleting itself; putting it on a row of its own was a step
                  too far, and it read as a floating control belonging to
                  nothing. The heading row is the answer: `Live 16` on the left
                  and the control on the right, one line, exactly where it was
                  — and the ROW is what is hoisted, so an empty live section
                  can no longer take the control down with it.

                  The heading renders whatever `live.length` is, `Live 0`
                  included. That is a true statement about a list narrowed to
                  dead marks, it reconciles with the fold below it, and it is
                  what keeps this row from being conditional again.
                */}
                <div className="mb-2 flex items-center justify-between gap-3">
                  <h3 className="min-w-0 text-sm font-semibold text-foreground">
                    Live{" "}
                    <span className="num font-normal text-muted-foreground">
                      {live.length}
                      {/*
                        THE DENOMINATOR RIDES ON THE HEADING, NOT ON A SENTENCE
                        ABOVE IT. A filtered landscape printed "Showing 18 of 54
                        in class 009." and then "Live 12" forty pixels below —
                        two lines for one narrowing, and the first restating
                        what the selected chip already says.
                      */}
                      {classFilter
                        ? ` of ${String(shown.length)} in class ${classFilter}`
                        : filtered
                          ? ` of ${String(total)}`
                          : ""}
                    </span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => setFilterOpen((v) => !v)}
                    aria-expanded={filterOpen}
                    aria-controls={filterId}
                    className={cn(
                      "focus-ring spring-snappy flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors",
                      filterOpen || filtered
                        ? "bg-secondary text-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    Filter
                    <SlidersHorizontal aria-hidden className="size-3.5" />
                  </button>
                </div>

                {/*
                    THE SAME `0fr -> 1fr` FOLD THE DISCLOSURES USE, so it opens
                    to its own height rather than a guessed one.
                  */}
                <div
                  id={filterId}
                  {...(filterOpen ? {} : { inert: true })}
                  className={cn(
                    "spring grid transition-[grid-template-rows]",
                    filterOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
                  )}
                >
                  <div className="min-h-0 overflow-hidden">
                    <Panel className="p-3.5">
                      <div className="grid grid-cols-2 gap-2.5">
                        <label className="block min-w-0">
                          <span className="label-eyebrow text-foreground">Sort</span>
                          <Select
                            value={sort}
                            onValueChange={(v) => {
                              setSort(v as typeof sort);
                            }}
                          >
                            <SelectTrigger className="mt-1.5 h-10 w-full min-w-0 text-sm [&>span]:min-w-0 [&>span]:truncate">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="relevance">Best match</SelectItem>
                              <SelectItem value="exact">Exact match first</SelectItem>
                              <SelectItem value="newest">Newest filing</SelectItem>
                              <SelectItem value="oldest">Oldest filing</SelectItem>
                            </SelectContent>
                          </Select>
                        </label>

                        <label className="block min-w-0">
                          <span className="label-eyebrow text-foreground">Status</span>
                          <Select
                            value={statusFilter}
                            onValueChange={(v) => {
                              setStatusFilter(v as typeof statusFilter);
                            }}
                          >
                            <SelectTrigger className="mt-1.5 h-10 w-full min-w-0 text-sm [&>span]:min-w-0 [&>span]:truncate">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="all">Any</SelectItem>
                              {BUCKETS.map((bucket) => (
                                <SelectItem key={bucket.key} value={bucket.key}>
                                  {bucket.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </label>
                      </div>

                      <div className="mt-2.5">
                        <span className="label-eyebrow text-foreground">Filed between</span>
                        <div className="mt-1.5 flex items-center gap-2">
                          {/*
                              `type="date"` IS THE WHOLE POINT: it is what
                              raises the platform's own date picker — the wheel
                              on iOS, the calendar on a desktop — where a text
                              field asking for a year raises a numeric keypad
                              and leaves the reader to type one.

                              It became possible when `LandscapeMark` started
                              carrying `filingDate`. The bounds were YEARS
                              because the mark carried only a year, and a date
                              picker would then have promised a precision the
                              filter did not have. That precision was never
                              missing from the register — it was dropped in the
                              mapper, so the honest fix was to carry it rather
                              than to keep the control coarse.
                            */}
                          <Input
                            type="date"
                            value={fromDate}
                            onChange={(e) => {
                              setFromDate(e.target.value);
                            }}
                            aria-label="Filed on or after"
                            className="h-10 w-full min-w-0 flex-1"
                          />
                          <span aria-hidden className="shrink-0 text-xs text-muted-foreground">
                            –
                          </span>
                          <Input
                            type="date"
                            value={toDate}
                            onChange={(e) => {
                              setToDate(e.target.value);
                            }}
                            aria-label="Filed on or before"
                            className="h-10 w-full min-w-0 flex-1"
                          />
                        </div>
                      </div>

                      {/*
                          THE FOOT STATES WHAT THE CONTROLS DID, because an
                          ordering that moves nothing and a filter that removes
                          nothing look exactly like controls that did not run.
                        */}
                      <div className="mt-3 flex items-baseline justify-between gap-3 border-t border-border pt-2.5 text-xs text-muted-foreground">
                        <span className="tabular-nums">
                          {shown.length} of {total} shown
                        </span>
                        {filtered ? (
                          <button
                            type="button"
                            onClick={clearFilter}
                            className="focus-ring link rounded-sm font-medium"
                          >
                            Clear
                          </button>
                        ) : null}
                      </div>
                    </Panel>
                  </div>
                </div>
              </div>

              {live.length > 0 ? (
                <Panel className="p-0">
                  <ul className="divide-y divide-border">
                    {live.map((mark) => (
                      <MarkRow key={mark.assetId} mark={mark} onOpen={openRecord} />
                    ))}
                  </ul>
                </Panel>
              ) : null}

              {/*
                A FILTER THAT REMOVES EVERYTHING SAYS SO. With both sections
                empty the list region rendered nothing at all under a control
                that had just been pressed, which reads as the page breaking
                rather than as the narrowing being too tight. It is a fact
                about the FILTER and never about the register — the marks were
                counted, and the verdict above still states how many.
              */}
              {shown.length === 0 ? (
                <Panel>
                  <p className="text-sm text-muted-foreground">
                    No mark matches this filter. <span className="tabular-nums">{total}</span> were
                    counted.
                  </p>
                  <button
                    type="button"
                    onClick={clearFilter}
                    className="focus-ring link mt-2 rounded-sm text-sm font-medium"
                  >
                    Clear the filter
                  </button>
                </Panel>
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
                    <span className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
                      {/*
                        A DOT IS A STATUS, NOT AN ORNAMENT, which is why there is
                        one per bucket rather than one for the section. The
                        swatch and the label both come from `BUCKETS`, so this
                        header cannot disagree with the legend above it about
                        what a bucket is called or what colour it is —
                        § status-colour-guards, arriving in a disclosure title.
                      */}
                      {goneBuckets.map((bucket) => (
                        <span key={bucket.key} className="flex items-center gap-2.5">
                          <span
                            aria-hidden
                            className={cn("swatch size-1.5 shrink-0 rounded-full", bucket.dot)}
                          />
                          <span className="font-medium">
                            {bucket.label}{" "}
                            <span className="tabular-nums font-normal text-muted-foreground">
                              {bucket.count}
                            </span>
                          </span>
                        </span>
                      ))}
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
                  /*
                    THE REGISTER'S WORDING IS LONGER THAN THE ROW, AND THE ROW
                    LET IT OUT OF THE PANEL.

                    The status sat on `shrink-0`, which is correct for a chip
                    and wrong for a sentence: "New Application — Record
                    initialized, not assigned to examiner" is 58 characters,
                    so the row grew past the card and the wording was clipped
                    by the panel's own edge on a phone. § Design names the
                    min-width trap twice and this is it once more — a flex
                    child that refuses to shrink widens everything above it.

                    The MARK is the fact a reader is scanning for, so it keeps
                    its width and the status takes what is left, wrapping to a
                    second line rather than escaping. `items-start` so a
                    wrapped status still aligns with the mark it belongs to.
                  */
                  <li key={mark.assetId} className="flex min-w-0 items-start gap-2.5">
                    <span
                      aria-hidden
                      className={cn(
                        "swatch mt-1.5 size-1.5 shrink-0 rounded-full",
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
                    <span className="min-w-0 text-right text-[11px] leading-relaxed text-muted-foreground">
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
        "spring-snappy flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[13px] transition-[color,background-color,border-color,transform] active:scale-95",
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
 * So the card opens the RECORD SHEET, which resolves from the serial alone and
 * keeps the reader in the list they are comparing against. (It opened TSDR when
 * this was written; that was corrected once the sheet existed, and this comment
 * outlived the correction by months.) And the OWNER gets its own link into prop's entity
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
