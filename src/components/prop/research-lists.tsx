/**
 * The three lists of a reader's own work: the open job, the history, the pins.
 *
 * ONE COPY, BECAUSE THERE WERE TWO AND ONLY ONE WAS EVER FIXED. The landing and
 * `/saved` both show a reader their recent research, their saved profiles and
 * their research jobs — built separately, so every defect corrected on one
 * stayed on the other. Measured on the shipped app: `/saved` still labelled a
 * row with the typed QUERY, so "Pixate" appeared twice and opened two unrelated
 * companies; it printed absolute dates in TWO formats one list above the other
 * (`toLocaleDateString()` for jobs, `at.slice(0, 10)` for searches); and it gave
 * a saved profile, a search and a job the same white pill.
 *
 * That is the pattern § One logo runner, not two already names: two components
 * doing one job drift immediately, and only one of them is ever tested. These
 * are the shared ones. A screen may choose WHICH to show and how much of it —
 * it may not have its own opinion about what a row says.
 */
import { Link } from "@tanstack/react-router";
import { X } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import type { OpenSearch, RecentSearch, ResearchJob, SavedProfile } from "@/domain/types";
import { cn } from "@/lib/utils";
import { DAY_BUCKET_LABEL, groupByDay, relativeTime, shortDate } from "@/services/display";
import { jobCoverage } from "@/services/research";

/** A stable empty list, so a default prop does not remount the section each render. */
const NO_CHECKS: readonly OpenSearch[] = [];

/**
 * The unfinished job. The only block on either screen that keeps the accent
 * card, because it is the only one asking for anything.
 *
 * `needs-attention` is not `running` and the card says which — it read "Resume
 * research" for both once, so a job that had STOPPED presented as one still
 * going.
 */
export function OpenJobCard({
  job,
  now,
  className,
  onDismiss,
}: {
  job: ResearchJob;
  now: Date;
  className?: string;
  /** Given, the card can be swiped away and carries a dismiss button. */
  onDismiss?: ((id: string) => void) | undefined;
}) {
  const swipe = useSwipeToDismiss(onDismiss ? () => onDismiss(job.id) : undefined);
  const stalled = job.state === "needs-attention";
  const done = job.steps.filter((s) => s.state === "complete").length;

  /*
    AN UNFINISHED JOB IS OUTSTANDING, NOT IN PROGRESS — SO IT IS YELLOW. But it
    is a yellow MARKER on a white card, not a yellow card.

    It was `bg-warning/20` across the whole panel, and six abandoned searches
    stack up in ordinary use — which rendered as a column of solid yellow
    blocks with the entity names lost inside them. A state that shouts at that
    volume stops being a state and becomes the page.

    Worse, the wash was TRANSLUCENT, and that is what broke the right-hand side:
    the "Clear" panel revealed by a swipe sits behind this card, so at 20% it
    showed straight through at rest. Every row printed "Clear" between its
    timestamp and its Resume link, which reads as a third control nobody put
    there. An opaque `bg-card` is the fix for both at once — the state moves to
    a rail and a label, and nothing behind the card can bleed through it.

    The ladder still matches `ResearchOutcome`: warning for a gap or a hold,
    destructive for something that actually failed. `needs-attention` escalates
    off yellow rather than sharing it.
  */
  const tone = stalled
    ? { rail: "bg-destructive", text: "text-destructive", done: "bg-destructive" }
    : { rail: "bg-warning", text: "text-warning-foreground", done: "bg-warning" };

  /*
    A STORED JOB HAS NO STEPS UNTIL THE RESEARCH ROUTE HYDRATES IT.
    `createResearchJob` writes `steps: []`, and `hydrateJob` runs on
    `/research/$id` alone — so a job created and never opened reached this card
    empty and it rendered "0 of 0 steps" beside an empty track. A count of
    nothing is not a measurement; the row simply does not claim one until there
    is something to count.
  */
  const measured = job.steps.length > 0;

  return (
    <div className={cn("relative", className)} {...swipe.container}>
      {/*
        Revealed as the card slides. Without something underneath, a swipe reads
        as the card coming loose rather than as an action with a consequence.
      */}
      {onDismiss ? (
        <div
          aria-hidden
          className="absolute inset-0 flex items-center justify-end rounded-xl bg-muted pr-5 text-xs font-medium text-muted-foreground"
        >
          Clear
        </div>
      ) : null}

      {/*
        THE CARD IS A DIV AND "RESUME" IS THE ANCHOR, stretched over it.

        The whole card used to be the `<Link>`, which left nowhere valid to put
        a dismiss button: nesting a button inside an anchor is invalid, so it
        had to be positioned over the card from outside — and then it did not
        travel with the swipe, so a half-open card had its ✕ sitting on the
        "Clear" panel behind it. In flow it also stops colliding with the
        timestamp it was overlapping.

        Same stretched-link pattern the landscape rows use: one link per card in
        the accessibility tree, and the ✕ on `z-10` beside it.
      */}
      <div
        {...swipe.target}
        className={cn(
          /*
            OPAQUE, and that word is doing the work. `bg-card` is what stops the
            "Clear" panel behind this card showing through it at rest — see the
            tone note above. `overflow-hidden` clips the rail to the rounded
            corner; the stretched link inside is `inset-0` so it is unaffected.
          */
          "relative block overflow-hidden rounded-xl border border-border bg-card p-4 pl-5 shadow-panel",
          "transition-[border-color] hover:border-border-strong",
          swipe.target.className,
        )}
      >
        {/*
          The rail carries the state now. Inside the card so it travels with a
          swipe — the row leaves as one object rather than shedding its colour.
        */}
        <span aria-hidden className={cn("absolute inset-y-0 left-0 w-[3px]", tone.rail)} />

        <div className="flex items-baseline justify-between gap-2">
          <span className={cn("label-eyebrow min-w-0 truncate", tone.text)}>
            {stalled ? "Research needs attention" : "Unfinished research"}
          </span>
          <span className="flex shrink-0 items-center gap-1.5">
            <span className={cn("num text-[11px]", tone.text)}>
              {relativeTime(job.createdAt, now)}
            </span>
            {/*
              A SWIPE ALONE IS NOT AN AFFORDANCE. It is invisible, unavailable to
              a keyboard and to a screen reader, and absent from a desktop
              pointer entirely. The button is the real control; the swipe is the
              shortcut for people who already expect one.
            */}
            {onDismiss ? (
              <button
                type="button"
                aria-label={`Clear ${job.displayName ?? job.query}`}
                onClick={() => onDismiss(job.id)}
                className={cn(
                  "spring-snappy relative z-10 -my-1 -mr-1 flex size-6 items-center justify-center rounded-full transition-[background-color] hover:bg-foreground/10",
                  tone.text,
                )}
              >
                <X className="size-3.5" />
              </button>
            ) : null}
          </span>
        </div>

        <div className="mt-1.5 flex items-center justify-between gap-3">
          {/*
            LABELLED BY WHO WAS REACHED, not by what was typed — the rule
            `RecentSearch` already follows, arriving in the jobs list. The query
            drops underneath only when the two differ, because printing
            "searched Pixate" under "Pixate" is one fact said twice.
          */}
          <span className="min-w-0">
            <span className="block truncate text-[15px] font-semibold text-foreground">
              {job.displayName ?? job.query}
            </span>
            {job.displayName && job.displayName !== job.query ? (
              <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                searched “{job.query}”
              </span>
            ) : null}
          </span>
          <Link
            to="/research/$researchId"
            params={{ researchId: job.id }}
            className={cn(
              "shrink-0 text-[13px] font-semibold after:absolute after:inset-0",
              tone.text,
            )}
          >
            {stalled ? "Review →" : "Resume →"}
          </Link>
        </div>

        {measured ? (
          <div className="mt-3 flex items-center gap-2">
            <div className="flex min-w-0 flex-1 gap-1" aria-hidden>
              {job.steps.map((step) => (
                <span
                  key={step.id}
                  className={cn(
                    "spring h-1 flex-1 rounded-full transition-[background-color]",
                    step.state === "complete"
                      ? tone.done
                      : /*
                          A failed step is red in EITHER tone — it is a failure
                          whatever the card around it says. The empty track is a
                          neutral rather than a lighter shade of the tone, which
                          on a 20% wash of the same hue was almost invisible.
                        */
                        step.state === "failed"
                        ? "bg-destructive"
                        : "bg-foreground/15",
                  )}
                />
              ))}
            </div>
            <span className={cn("num shrink-0 text-[11px]", tone.text)}>
              {done} of {job.steps.length} steps
            </span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Swipe LEFT to clear, on a pointer that can do it.
 *
 * Pointer events rather than touch events, so a trackpad drag behaves the same
 * as a thumb. `setPointerCapture` is what keeps the gesture alive when the
 * finger leaves the card, which is exactly what a fast swipe does.
 *
 * VERTICAL WINS UNTIL PROVEN OTHERWISE. The first few pixels decide: a gesture
 * that is more vertical than horizontal is a page scroll and this releases it,
 * because a card that hijacks a scroll makes a list feel broken in a way that
 * is hard to attribute.
 *
 * A drag that does not pass the threshold springs back rather than staying
 * ajar, and a drag never becomes a navigation — `onClick` is suppressed after
 * any real movement, so a swipe cannot open the job it was clearing.
 */
export const SWIPE_THRESHOLD = 72;

/**
 * How far the card actually moves for a given drag.
 *
 * LEFT ONLY, AND RESISTANT PAST THE THRESHOLD. Dragging right does nothing, so
 * the card cannot be pulled off the side of the screen that has no action
 * behind it. Beyond the point where releasing would clear the row, further
 * travel moves it a third as far — the standard way a gesture says "you have
 * done enough" without a hard stop, which reads as the card having jammed.
 *
 * Pulled out of the handler so the curve is checkable. The rest of the gesture
 * needs a touch device and a DOM, which this project's test runner has neither
 * of; this is the part that is arithmetic rather than feel.
 */
export function swipeOffset(deltaX: number, threshold = SWIPE_THRESHOLD): number {
  const raw = Math.min(0, deltaX);
  if (raw >= -threshold) return raw;
  return -threshold + (raw + threshold) / 3;
}

function useSwipeToDismiss(onDismiss: (() => void) | undefined) {
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; y: number; live: boolean } | null>(null);
  const moved = useRef(false);
  /*
    THE DISTANCE IS HELD IN A REF AS WELL AS IN STATE, and that is not
    belt-and-braces. `onPointerUp` used to read `dx` out of its closure to
    decide whether the swipe passed the threshold — which is the value from the
    render that installed the handler, not the one the last move produced. A
    fast flick is exactly the gesture where those differ, so the swipe that most
    deserved to dismiss was the one most likely to spring back instead.
  */
  const travelled = useRef(0);

  if (!onDismiss) return { container: {}, target: { className: "" } } as const;

  const settle = () => {
    start.current = null;
    travelled.current = 0;
    setDragging(false);
    setDx(0);
  };

  return {
    container: { className: "relative" },
    target: {
      /*
        NO TRANSITION WHILE DRAGGING, a spring on release. The card used to
        carry `transition-[background-color,border-color]` and nothing else, so
        `translateX` was never animated at all: the card tracked the finger
        correctly and then TELEPORTED back to zero when it was let go. That jump
        is the whole of "the swiping feels broken" — the gesture had no ending,
        it just stopped existing.

        `spring-snappy` sets the curve and the duration only, so it is paired
        with an explicit `transition-transform`, per § Motion.
      */
      className: dragging ? "touch-pan-y" : "spring-snappy touch-pan-y transition-transform",
      style: { transform: `translateX(${String(dx)}px)` },
      onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => {
        if (event.pointerType === "mouse" && event.button !== 0) return;
        start.current = { x: event.clientX, y: event.clientY, live: false };
        moved.current = false;
      },
      onPointerMove: (event: React.PointerEvent<HTMLDivElement>) => {
        const from = start.current;
        if (!from) return;
        const deltaX = event.clientX - from.x;
        const deltaY = event.clientY - from.y;

        if (!from.live) {
          if (Math.abs(deltaX) < 8 && Math.abs(deltaY) < 8) return;
          // Decided once, on the first meaningful movement, and never revisited
          // — a gesture that flips mid-drag is worse than one that commits.
          if (Math.abs(deltaY) > Math.abs(deltaX)) {
            start.current = null;
            return;
          }
          from.live = true;
          setDragging(true);
          event.currentTarget.setPointerCapture(event.pointerId);
        }

        moved.current = true;
        /*
          The REAL distance decides dismissal; the RESISTED one is what is
          drawn. Deciding on the drawn value would tie the threshold to the
          resistance curve, so tuning the feel would silently move the point at
          which a swipe counts.
        */
        travelled.current = Math.min(0, deltaX);
        setDx(swipeOffset(deltaX));
      },
      onPointerUp: () => {
        const past = travelled.current <= -SWIPE_THRESHOLD;
        settle();
        if (past) onDismiss();
      },
      onPointerCancel: settle,
      onClick: (event: React.MouseEvent) => {
        // A swipe that ended on the card must not also open it.
        if (moved.current) {
          event.preventDefault();
          moved.current = false;
        }
      },
    },
  } as const;
}

/**
 * An open NAME CHECK — a multi-term search somebody has not finished with.
 *
 * WHY IT SITS BESIDE THE JOB CARD RATHER THAN INSIDE IT. A job researches one
 * entity through a pipeline of register steps and reports how many of them
 * settled; a name check has no entity, no steps and no profile, and its unit of
 * progress is a NAME. Bending `ResearchJob` around that would put an empty
 * `entityId` and a fake step list into a type whose whole value is that neither
 * is ever empty.
 *
 * WHAT IT REPLACED. A bulk search left one row in recent research reading
 * `Icq,America online, aim` — the raw string, no label, no count, and nothing
 * saying it stood for three separate answers. It looked like a search that had
 * gone wrong sitting under one that had gone right.
 *
 * Same shell as the job card on purpose: the yellow rail, the eyebrow, the
 * swipe, the ✕ and the stretched Resume link. It is the same kind of thing to a
 * reader — something they started and can come back to — so it must not be a
 * second visual language for that.
 */
export function OpenSearchCard({
  check,
  now,
  className,
  onDismiss,
}: {
  check: OpenSearch;
  now: Date;
  className?: string;
  onDismiss?: ((id: string) => void) | undefined;
}) {
  const swipe = useSwipeToDismiss(onDismiss ? () => onDismiss(check.id) : undefined);
  const label = check.terms.join(", ");

  return (
    <div className={cn("relative", className)} {...swipe.container}>
      {onDismiss ? (
        <div className="absolute inset-y-0 right-0 flex w-24 items-center justify-center rounded-xl bg-secondary text-xs font-medium text-muted-foreground">
          Clear
        </div>
      ) : null}

      <div
        {...swipe.target}
        className={cn(
          "relative block overflow-hidden rounded-xl border border-border bg-card p-4 pl-5 shadow-panel",
          "transition-[border-color] hover:border-border-strong",
          swipe.target.className,
        )}
      >
        <span aria-hidden className="absolute inset-y-0 left-0 w-[3px] bg-warning" />

        <div className="flex items-baseline justify-between gap-2">
          <span className="label-eyebrow min-w-0 truncate text-warning-foreground">
            Unfinished name check
          </span>
          <span className="flex shrink-0 items-center gap-1.5">
            <span className="num text-[11px] text-warning-foreground">
              {relativeTime(check.createdAt, now)}
            </span>
            {onDismiss ? (
              <button
                type="button"
                aria-label={`Clear the check on ${label}`}
                onClick={() => onDismiss(check.id)}
                className="spring-snappy relative z-10 -my-1 -mr-1 flex size-6 items-center justify-center rounded-full text-warning-foreground transition-[background-color] hover:bg-foreground/10"
              >
                <X className="size-3.5" />
              </button>
            ) : null}
          </span>
        </div>

        <div className="mt-1.5 flex items-center justify-between gap-3">
          <span className="min-w-0">
            {/*
              THE NAMES ARE THE LABEL, because they are what was asked about.
              A job is labelled by the company it reached; a check reached no
              company and inventing one would be the exact substitution this
              change exists to undo.
            */}
            <span className="block truncate text-[15px] font-semibold text-foreground">
              {label}
            </span>
            <span className="mt-0.5 block truncate text-xs text-muted-foreground">
              {check.terms.length} names checked against the register
            </span>
          </span>
          {/*
            RESUME RE-RUNS THE SEARCH rather than reopening a stored answer.
            prop holds no copy of what the register returned, so a card claiming
            to reopen one would go stale silently — the same reason a shared
            search link carries `?q=` and not a snapshot.
          */}
          <Link
            to="/"
            search={{ q: check.raw }}
            className="shrink-0 text-[13px] font-semibold text-warning-foreground after:absolute after:inset-0"
          >
            Resume →
          </Link>
        </div>
      </div>
    </div>
  );
}

/**
 * Every unfinished job, with one control that clears the lot.
 *
 * ONE CARD BECAME A STACK because they accumulate: a job is created the moment
 * a candidate is picked and only settles when its page is opened, so a few
 * abandoned searches leave a column of banners nobody wants to dismiss one at a
 * time. The clear-all sits ABOVE them, centred, and states the count — it is the
 * control a reader is looking for when the stack is what they noticed.
 *
 * It appears only when there is more than one. With a single card the per-card
 * dismiss is already the shortest path, and a second control for the same act
 * is noise.
 */
export function OpenJobList({
  jobs,
  checks = NO_CHECKS,
  now,
  onDismiss,
  onDismissCheck,
  onClearAll,
  className,
}: {
  jobs: readonly ResearchJob[];
  /**
   * Open name checks, listed in the SAME region and under the same count.
   *
   * They are not jobs, but to a reader they are the same kind of thing —
   * something started and not finished — and giving them their own heading and
   * their own clear-all would be two controls for one act. The clear-all is the
   * control somebody reaches for when the STACK is what they noticed, and the
   * stack does not care which kind each card is.
   */
  checks?: readonly OpenSearch[];
  now: Date;
  onDismiss: (id: string) => void;
  onDismissCheck?: ((id: string) => void) | undefined;
  onClearAll: () => void;
  className?: string;
}) {
  const total = jobs.length + checks.length;
  if (total === 0) return null;

  return (
    <section className={cn("space-y-2", className)}>
      {total > 1 ? (
        <div className="flex items-center justify-center gap-2 pb-0.5">
          <span className="num text-xs text-muted-foreground">{total} unfinished</span>
          <span aria-hidden className="text-xs text-border-strong">
            ·
          </span>
          <button
            type="button"
            onClick={onClearAll}
            className="spring-snappy rounded-sm text-xs font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
          >
            Clear all
          </button>
        </div>
      ) : null}

      {checks.map((check) => (
        <OpenSearchCard key={check.id} check={check} now={now} onDismiss={onDismissCheck} />
      ))}

      {jobs.map((job) => (
        <OpenJobCard key={job.id} job={job} now={now} onDismiss={onDismiss} />
      ))}
    </section>
  );
}

/**
 * Recent research, under day headings.
 *
 * The entity leads and the typed query drops underneath only when the two
 * differ — `pushRecent` de-duplicates on `entityId`, so two rows can only ever
 * be two DIFFERENT companies, and labelling by query alone showed "Pixate"
 * twice opening two unrelated profiles.
 */
export function RecentResearchList({
  recent,
  now,
}: {
  recent: readonly RecentSearch[];
  now: Date;
}) {
  return (
    <>
      {groupByDay(recent, now).map(([bucket, entries]) => (
        <div key={bucket}>
          <div className="label-eyebrow pt-2 pb-1">{DAY_BUCKET_LABEL[bucket]}</div>
          <ul>
            {entries.map((entry) => (
              <li
                key={entry.entityId ?? entry.query}
                className="border-t border-border last:border-b"
              >
                {/*
                  TWO DESTINATIONS, because a row records two different things.

                  A search that reached a company opens that profile. One that
                  did not — a term, a serial, a pasted article — re-runs itself
                  through `?q=`, which is the honest destination because it is
                  all there was. Sending both to `/profile/$entityId` is what
                  used to make the second kind unrecordable in the first place.
                */}
                <RecentRow entry={entry}>
                  <span className="min-w-0">
                    <span className="block truncate text-sm text-foreground underline-offset-2 group-hover:underline">
                      {entry.displayName ?? entry.query}
                    </span>
                    {entry.displayName && entry.displayName !== entry.query ? (
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                        searched “{entry.query}”
                      </span>
                    ) : null}
                  </span>
                  {/* Past yesterday a heading has stopped locating anything. */}
                  {bucket === "earlier" ? (
                    <span className="num shrink-0 text-[11px] text-muted-foreground">
                      {shortDate(entry.at, now)}
                    </span>
                  ) : null}
                </RecentRow>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}

/**
 * One recent row's link, which is not always the same kind of link.
 *
 * `hover:text-primary` on these was a no-op the whole time: both children set
 * their own colour, so nothing inherited it. Now that the accent is a value
 * rather than a hue there is nothing to inherit anyway, so the row underlines
 * the NAME — the same affordance a mark row in the landscape uses.
 */
function RecentRow({ entry, children }: { entry: RecentSearch; children: ReactNode }) {
  const className = "spring group flex items-baseline justify-between gap-3 py-2.5";

  return entry.entityId ? (
    <Link to="/profile/$entityId" params={{ entityId: entry.entityId }} className={className}>
      {children}
    </Link>
  ) : (
    <Link to="/" search={{ q: entry.query }} className={className}>
      {children}
    </Link>
  );
}

/**
 * Finished research jobs, under day headings, labelled by what they COVERED.
 *
 * A date was the only thing a job row used to say, and it is the one fact
 * nobody needs from a finished job. `jobCoverage` already computes what a
 * reader does want — how many steps ran and how many were never checked — for
 * the research screen, and the same split reconciles here.
 */
export function JobHistoryList({ jobs, now }: { jobs: readonly ResearchJob[]; now: Date }) {
  return (
    <>
      {groupByDay(
        jobs.map((job) => ({ job, at: job.createdAt })),
        now,
      ).map(([bucket, entries]) => (
        <div key={bucket}>
          <div className="label-eyebrow pt-2 pb-1">{DAY_BUCKET_LABEL[bucket]}</div>
          <ul>
            {entries.map(({ job }) => {
              const coverage = jobCoverage(job);
              return (
                <li key={job.id} className="border-t border-border last:border-b">
                  <Link
                    to="/research/$researchId"
                    params={{ researchId: job.id }}
                    className="spring group flex items-baseline justify-between gap-3 py-2.5"
                  >
                    {/* Who was reached, same rule as the open cards above. */}
                    <span className="min-w-0 truncate text-sm text-foreground underline-offset-2 group-hover:underline">
                      {job.displayName ?? job.query}
                    </span>
                    <span className="num shrink-0 text-[11px] text-muted-foreground">
                      {/*
                        A job whose steps were never hydrated has nothing to
                        report, so it reports nothing rather than "0 ran".
                      */}
                      {job.steps.length === 0
                        ? shortDate(job.createdAt, now)
                        : coverage.notChecked > 0
                          ? `${coverage.ran} ran · ${coverage.notChecked} skipped`
                          : `${coverage.ran} ran`}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </>
  );
}

/**
 * A saved profile: the name, how stale it is, and how much it holds.
 *
 * THE NAME GETS THE FULL WIDTH, WHICH IS THE WHOLE FIX. On `/saved` three
 * action buttons sat in a `flex-wrap` row beside it and took the width, leaving
 * the entity a ~90px column — "GoDaddy / Media Temple / Inc." on three lines
 * with a five-line meta ribbon underneath. § Design names that trap twice: a
 * flex item that MAY shrink to zero will do exactly that rather than force its
 * sibling to wrap.
 *
 * `actions` is rendered on its own row beneath, so a caller can hang Refresh /
 * Export / Remove off it without ever competing with the name again. The
 * landing passes none and gets the compact row it already had.
 */
export function SavedProfileList({
  saved,
  now,
  actions,
}: {
  saved: readonly SavedProfile[];
  now: Date;
  actions?: ((entry: SavedProfile) => React.ReactNode) | undefined;
}) {
  return (
    <ul className="overflow-hidden rounded-xl border border-border bg-card">
      {saved.map((entry) => (
        <li key={entry.entityId} className="border-t border-border first:border-t-0">
          <div className={actions ? "p-3.5" : ""}>
            <Link
              to="/profile/$entityId"
              params={{ entityId: entry.entityId }}
              className={cn(
                "spring flex items-start justify-between gap-3 transition-[background-color]",
                actions ? "" : "px-3.5 py-3 hover:bg-muted/60",
              )}
            >
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-foreground">
                  {entry.displayName}
                </span>
                {/*
                  ONE date, not two. "saved 8/22/2026 · last verified 8/22/2026"
                  printed the same day twice on almost every card, and of the
                  two only staleness is a fact a reader acts on.
                */}
                <span className="num mt-0.5 block text-[11px] text-muted-foreground">
                  Verified {relativeTime(entry.lastCheckedAt, now)}
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className="num block text-base font-semibold text-foreground">
                  {entry.assetCount}
                </span>
                <span className="block text-[11px] text-muted-foreground">records</span>
              </span>
            </Link>
            {actions ? <div className="mt-3 flex gap-2">{actions(entry)}</div> : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
