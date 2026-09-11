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
import type {
  OpenSearch,
  RecentSearch,
  ResearchJob,
  SavedProfile,
  SavedRecord,
  SearchSubject,
} from "@/domain/types";
import { savedRecordKey } from "@/domain/types";
import { cn } from "@/lib/utils";
import {
  DAY_BUCKET_LABEL,
  collapseRepeatedName,
  groupByDay,
  relativeTime,
  shortDate,
  shortenTyped,
} from "@/services/display";
import { jobCoverage } from "@/services/research";
import { readIntent, searchSubject } from "@/services/search-intent";
import { recentIdOf } from "@/services/store";

/* ---------- what kind of IP a row is about ---------- */

/**
 * THE TYPE IS A GLYPH AND A WORD, NOT A HUE, AND THAT IS A DELIBERATE ANSWER
 * TO THE OBVIOUS DESIGN.
 *
 * Colour-coding rows by IP type is the intuitive move and it collides with the
 * one rule this palette holds hardest: a colour here encodes a REGISTER FACT or
 * nothing. Green, yellow, black and grey already mean registered, pending, dead
 * and undetermined inside every landscape on the same screen, and yellow and
 * red already mean outstanding and failed on this very row. Two more hues that
 * mean neither leaves six competing, and the one a reader must not miss — a
 * failed step — stops being the only red thing on the page.
 *
 * So type takes the shape and the label, and hue stays with state.
 */
/**
 * What a stored query MEANS, read fresh rather than remembered.
 *
 * `searchSubject` is the same pure function `start()` used to write the field,
 * so re-deriving costs nothing and cannot disagree with what a new search would
 * record. A row written before the field existed — or before a rule changed —
 * then labels itself correctly instead of carrying an old belief forever.
 */
function readSubject(query: string): SearchSubject | undefined {
  const typed = query.trim();
  if (!typed) return undefined;
  try {
    return searchSubject(readIntent(typed));
  } catch {
    // A stored query is data from another version of this app; a reader that
    // throws on one must not take the whole history list down with it.
    return undefined;
  }
}

/**
 * The record page a query addresses, when it addresses one.
 *
 * A patent number and a serial each name a record that already has a route, so
 * a history row can open it rather than re-running the search that would
 * navigate there anyway. `readIntent` has decided the kind and normalized the
 * digits — `RE47,533` arrives here as `RE47533` — so this only picks the route.
 */
type RecordDestination =
  | { to: "/patent/$applicationNumber"; params: { applicationNumber: string } }
  | { to: "/mark/$serial"; params: { serial: string } };

function recordDestination(query: string): RecordDestination | undefined {
  const typed = query.trim();
  if (!typed) return undefined;
  let intent;
  try {
    intent = readIntent(typed);
  } catch {
    return undefined;
  }
  const number = intent.terms[0]?.trim();
  if (!number) return undefined;
  if (intent.kind === "patent") {
    return { to: "/patent/$applicationNumber", params: { applicationNumber: number } };
  }
  if (intent.kind === "serial") return { to: "/mark/$serial", params: { serial: number } };
  return undefined;
}

const SUBJECT_LABEL: Record<SearchSubject, string> = {
  marks: "Trademarks",
  patents: "Patents",
  both: "Marks + patents",
  check: "Name check",
  record: "Record",
};

function SubjectIcon({ subject }: { subject: SearchSubject }) {
  const common = {
    width: 15,
    height: 15,
    viewBox: "0 0 16 16",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.35,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
    className: "mt-px shrink-0",
  };

  if (subject === "marks") {
    return (
      <svg {...common}>
        <path d="M2.9 8.7 8.7 2.9a1.6 1.6 0 0 1 1.13-.47h3.24a1 1 0 0 1 1 1v3.24a1.6 1.6 0 0 1-.47 1.13L7.8 13.6a1.2 1.2 0 0 1-1.7 0l-3.2-3.2a1.2 1.2 0 0 1 0-1.7Z" />
        <circle cx="11" cy="5" r=".95" />
      </svg>
    );
  }
  if (subject === "check") {
    return (
      <svg {...common}>
        <path d="M6.2 4.1h7.6M6.2 8h7.6M6.2 11.9h7.6" />
        <path d="m2.2 4.1 1 1 1.4-1.7M2.2 8l1 1 1.4-1.7" />
      </svg>
    );
  }
  if (subject === "both") {
    return (
      <svg {...common}>
        <path d="M2.6 6.9 6.9 2.6a1.3 1.3 0 0 1 .92-.38h2.3a.8.8 0 0 1 .8.8v2.3a1.3 1.3 0 0 1-.38.92L6.2 10.6a1 1 0 0 1-1.42 0L2.6 8.3a1 1 0 0 1 0-1.4Z" />
        <path d="M8.4 8.3h5.2v5.5H8.4z" />
      </svg>
    );
  }
  // `patents` and `record` are both a filing sheet; a record adds no second line.
  return (
    <svg {...common}>
      <path d="M4.1 2.2h5.1L13 6v7.8H4.1Z" />
      <path d="M9.2 2.2V6H13" />
      {subject === "patents" ? <path d="M6.3 9.9h4.4M6.3 11.6h2.7" /> : <path d="M6.4 9.6h3.2" />}
    </svg>
  );
}

/**
 * The step track, which appears ONLY where there are steps.
 *
 * A term search is one answer, complete on arrival — it has no pipeline and
 * giving it a bar would be the "0 of 0 steps" measurement that measures
 * nothing, which this card already had to remove once.
 *
 * A GAP IS A DISCLOSURE, NOT AN ALARM. A not-checked step is dashed and
 * neutral, never red: nothing failed, the register was simply never
 * configured — `jobCoverage` names the reasons and `stepSummaries` already
 * refuses to count a coverage note as a discrepancy.
 */
function StepTrack({ job, tone }: { job: ResearchJob; tone: string }) {
  return (
    <div className="flex min-w-0 flex-1 gap-[3px]" aria-hidden>
      {job.steps.map((step) => (
        <span
          key={step.id}
          className={cn(
            "spring h-[3px] flex-1 rounded-full transition-[background-color]",
            step.state === "complete" || step.state === "partial"
              ? tone
              : step.state === "failed"
                ? "bg-destructive"
                : step.state === "not-checked"
                  ? "bg-foreground/15 outline-dashed outline-1 -outline-offset-1 outline-border-strong"
                  : "bg-foreground/15",
          )}
        />
      ))}
    </div>
  );
}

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
    : {
        rail: "bg-warning-foreground",
        text: "text-warning-foreground",
        done: "bg-warning-foreground",
      };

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
    <div
      ref={swipe.container.ref}
      style={swipe.container.style}
      className={cn("relative", swipe.container.className, className)}
    >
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
                aria-label={`Clear ${collapseRepeatedName(job.displayName ?? job.query)}`}
                onClick={swipe.leave}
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
              {collapseRepeatedName(job.displayName ?? job.query)}
            </span>
            {job.displayName && job.displayName !== job.query ? (
              <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                searched “{job.query}”
              </span>
            ) : null}
          </span>
          {/*
            `draggable={false}` — see `ResearchRow`. This link covers the whole
            card, so a press-and-drag lands on an anchor and the browser answers
            with a native link drag that swallows every pointermove after the
            first. The swipe documented below has therefore never worked with a
            trackpad; a thumb never hit it because touch starts no such drag.
          */}
          <Link
            to="/research/$researchId"
            params={{ researchId: job.id }}
            draggable={false}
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

/**
 * How long a row takes to leave, in step with `spring`.
 *
 * Exported so the timer that unmounts the row and the CSS that animates it
 * cannot drift apart — the row must still be on screen when the transition
 * ends, and gone the moment after.
 */
export const DISMISS_MS = 500;

/** Honoured per § Motion: reduced motion takes the row away without the trip. */
function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true
  );
}

function useSwipeToDismiss(onDismiss: (() => void) | undefined) {
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  /*
    A ROW USED TO VANISH ON THE FRAME IT WAS CLEARED.

    `onDismiss` wrote straight to the store, the list re-rendered without the
    row, and everything below it jumped up — no slide, no fade, nothing saying
    which row went. That is the same defect the spring-back fixed at the other
    end of the gesture: the swipe had no ending, it just stopped existing.

    So dismissal is two beats. The row finishes the journey the thumb started —
    out to the left, fading, its height closing so the list settles rather than
    snapping — and only then is it removed. The store write is what unmounts
    it, so nothing here can leave a row on screen that is no longer stored.
  */
  const [leaving, setLeaving] = useState(false);
  /*
    THE HEIGHT IS MEASURED, NOT DECLARED, and the first attempt proved why.

    A `0fr` grid row is the right tool for a DISCLOSURE, where the body has no
    padding of its own — it is what `CollapsiblePanel` uses. A card does have
    padding, and padding is not content: `overflow-hidden` clips what is inside
    the box and leaves the box's own 16px top and bottom standing, so the row
    stopped collapsing at 34px and then snapped the rest of the way when it
    unmounted. Measured on the real card: 97px -> 34px -> 0.

    Reading the height once, pinning it, and animating that to zero collapses
    the padding and the border with everything else.
  */
  const box = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | undefined>(undefined);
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

  if (!onDismiss) {
    return {
      container: { className: "", ref: undefined, style: undefined },
      target: { className: "" },
      leave: undefined,
    };
  }

  /*
    THE ✕ AND THE SWIPE END THE SAME WAY. The button called `onDismiss`
    directly, so a row cleared by the control disappeared instantly while one
    cleared by a thumb animated — two endings for one action, on the two
    affordances that exist precisely because they are meant to be equivalent.
  */
  const leave = () => {
    if (leaving) return;
    if (prefersReducedMotion()) {
      onDismiss();
      return;
    }
    /*
      Pinned this frame, animated after the browser has PAINTED it. A
      transition needs a from-value that was rendered, and `auto` is not one —
      but a single `requestAnimationFrame` runs before the paint of the frame
      that carries the pin, so the two heights land in one paint and nothing
      transitions. The second frame is what guarantees the first was drawn.
    */
    setHeight(box.current?.offsetHeight ?? 0);
    setLeaving(true);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => setHeight(0));
    });
    window.setTimeout(onDismiss, DISMISS_MS);
  };

  const settle = () => {
    start.current = null;
    travelled.current = 0;
    setDragging(false);
    setDx(0);
  };

  return {
    leave,
    container: {
      ref: box,
      /*
        AN EXIT IS THE ONE MOVEMENT THAT MUST NOT OVERSHOOT.

        § Motion pairs every other transition with one of the two spring
        curves, and it is right to: a panel opening or a bar filling reads as
        weight when it settles past its target. There is nothing past "gone" —
        a row that springs would collapse below zero and rebound, which is a
        bounce nobody asked for on a thing that is leaving. So this is the
        documented exception: a monotonic ease-out, and a duration long enough
        to be watched.

        `ease-out` is also what makes it read as slow. `--ease-spring` reaches
        its target in about a third of its 600ms and spends the rest settling,
        so the fade was over in 200ms with 400ms of nothing after it — measured
        before this changed.
      */
      className: cn(
        "relative overflow-hidden transition-[height,opacity] duration-500 ease-out",
        leaving && "opacity-0",
      ),
      style: height === undefined ? undefined : { height: `${String(height)}px` },
    },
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
      className: cn(
        "touch-pan-y",
        dragging ? undefined : "transition-transform",
        // The exit travels on the same ease and duration as the collapse
        // above it — two curves on one movement read as a stutter.
        leaving ? "duration-500 ease-out" : dragging ? undefined : "spring-snappy",
      ),
      style: { transform: leaving ? "translateX(-100%)" : `translateX(${String(dx)}px)` },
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
        if (past) leave();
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
    <div
      ref={swipe.container.ref}
      style={swipe.container.style}
      className={cn("relative", swipe.container.className, className)}
    >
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
        <span aria-hidden className="absolute inset-y-0 left-0 w-[3px] bg-warning-foreground" />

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
                onClick={swipe.leave}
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
            draggable={false}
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
/**
 * A reader's own searches — every one of them, saying what it was and how far
 * it got.
 *
 * THIS LIST WAS INERT, AND THE REASON WAS A FIELD NOBODY READ. Only one kind of
 * search left anything with a state: an entity job, created when somebody picks
 * a company out of the candidate list, rendered as an `OpenJobCard`. Everything
 * else — a mark landscape, a patent search, a serial lookup, a bulk name check
 * — landed here as a name and a date. So a session of real work showed one card
 * and six lines that said nothing, and the join that would have fixed it,
 * `RecentSearch.researchId`, had been written since the beginning and read by
 * nothing at all.
 *
 * Three things a row now carries: what KIND of IP it was, what state its
 * research is in, and — only where a pipeline exists — how far that got.
 *
 * NO ROW BECOMES A CARD. Six abandoned searches stack up in ordinary use and a
 * card each is the column of yellow blocks the job list was already redesigned
 * away from; the state lives on a 3px rail and one uppercase word.
 */
export function RecentResearchList({
  recent,
  jobs = NO_JOBS,
  now,
  onDismiss,
}: {
  recent: readonly RecentSearch[];
  /**
   * The jobs a row can join to. Absent, rows render without progress rather
   * than claiming there is none — a screen that did not load the jobs has not
   * discovered that a search never started one.
   */
  jobs?: readonly ResearchJob[] | undefined;
  now: Date;
  /** Given, every row can be swiped away and carries a dismiss button. */
  onDismiss?: ((id: string) => void) | undefined;
}) {
  const byId = new Map(jobs.map((job) => [job.id, job]));

  return (
    <>
      {groupByDay(recent, now).map(([bucket, entries]) => (
        <div key={bucket}>
          <div className="label-eyebrow pt-2 pb-1">{DAY_BUCKET_LABEL[bucket]}</div>
          {/*
            INDIVIDUAL CARDS, NOT A DIVIDED LIST. Grouping them inside one
            bordered panel made the rows read as a table — and a table row is
            not a thing you swipe, dismiss or resume. Each search is its own
            object with its own edges, which is what the unfinished-research
            card already looked like and what the gesture needs to be legible.
          */}
          <ul className="space-y-2">
            {entries.map((entry) => (
              <li key={entry.entityId ?? entry.query}>
                <ResearchRow
                  entry={entry}
                  job={entry.researchId ? byId.get(entry.researchId) : undefined}
                  bucket={bucket}
                  now={now}
                  {...(onDismiss ? { onDismiss } : {})}
                />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}

/** A stable empty list, so the default prop does not remount rows each render. */
const NO_JOBS: readonly ResearchJob[] = [];

/**
 * One search, as its own card — everything the row can honestly say about it.
 *
 * TWO DESTINATIONS, because a row records two different things. A search that
 * reached a company opens that profile; one that did not — a term, a serial, a
 * pasted article — re-runs itself through `?q=`, which is the honest
 * destination because it is all there was. An UNFINISHED one overrides both and
 * goes to its research, which is the thing actually left open.
 *
 * THE CARD IS A DIV AND THE DESTINATION IS A STRETCHED ANCHOR, the same pattern
 * the job card and the landscape rows use: nesting a button inside an anchor is
 * invalid, so a dismissible card cannot BE the link. In flow the ✕ also travels
 * with the swipe instead of sitting on the panel behind it.
 */
function ResearchRow({
  entry,
  job,
  bucket,
  now,
  onDismiss,
}: {
  entry: RecentSearch;
  job: ResearchJob | undefined;
  bucket: string;
  now: Date;
  onDismiss?: ((id: string) => void) | undefined;
}) {
  const id = recentIdOf(entry);
  const swipe = useSwipeToDismiss(onDismiss ? () => onDismiss(id) : undefined);

  /*
    A ROW WRITTEN BEFORE `subject` EXISTED CLAIMS NOTHING, and that is the
    not-checked rule arriving in a history list. Defaulting an unrecorded
    subject to `both` printed "MARKS + PATENTS" over every row somebody had
    ever searched — including "iPod patents", which is exactly the one it was
    wrong about. An absent field is a thing prop does not know, not a thing it
    can assume.
  */
  /*
    AND A STORED SUBJECT IS A CLAIM THAT GOES STALE, so the reading wins.

    `searchSubject` is pure and costs nothing, and it is the same function
    `start()` used to write the field in the first place — so re-deriving it
    from the query says what the input means TODAY rather than what Bird
    believed on the day the row was written. Measured against a real history:
    "RE47533" and "RE47,533" sat side by side reading "MARKS + PATENTS" and
    "NAME CHECK", two wrong labels on one patent citation, and neither could
    ever correct itself because both were remembered rather than read.

    The stored value survives as the FALLBACK, for a row whose query the reader
    can no longer make sense of — and an absent one still claims nothing.
  */
  const subject = readSubject(entry.query) ?? entry.subject;
  const record = recordDestination(entry.query);
  const open = job !== undefined && job.state !== "done";
  const stalled = job?.state === "needs-attention";

  /*
    The ladder `ResearchOutcome` already uses: warning for a gap or a hold,
    destructive for something that actually failed. A settled search has no tone
    at all — it is history, and colouring history is what made six abandoned
    rows read as six alarms.
  */
  const tone = stalled
    ? { rail: "bg-destructive", ink: "text-destructive", done: "bg-destructive" }
    : open
      ? {
          rail: "bg-warning-foreground",
          ink: "text-warning-foreground",
          done: "bg-warning-foreground",
        }
      : { rail: "", ink: "text-muted-foreground", done: "bg-foreground" };

  /*
    THE STATE KEEPS THE HUE AND THE CONTROL TAKES THE INK.

    `tone.ink` was on the destination link too, so "Resume →" was drawn in the
    amber that means OUTSTANDING — the one thing on the card a reader is meant
    to press, wearing the colour of the problem rather than of the way out of
    it. The rail and the eyebrow already say the state twice; a third statement
    on the control only costs the control its legibility as a control.

    A FAILED search is the exception, and it is the same rule rather than a
    break in it: there the destination is "Review →" and reviewing IS the
    failure, so the ink belongs on it. § Design's ladder — a hue on these
    screens encodes a state, and a control is not one.
  */
  const actionInk = stalled ? tone.ink : "text-foreground";

  /*
    "UNFINISHED", NOT "UNFINISHED RESEARCH". The standalone card could afford
    the longer word because it was the only label on its line; here it sits
    beside the type, and at 390px the pair truncated the thing that says what
    the search WAS — "MARK… · UNFINISHED RESEARCH". The section is already
    headed "Recent research", so the second word was saying it twice.
  */
  const state = stalled ? "Needs attention" : open ? "Unfinished" : undefined;

  /*
    A STORED JOB HAS NO STEPS UNTIL `/research/$id` HYDRATES IT, so a job created
    and never opened has nothing to count. The card claims no progress rather
    than drawing an empty track beside "0 of 0".
  */
  const measured = job !== undefined && job.steps.length > 0;
  const coverage = measured && job ? jobCoverage(job) : undefined;

  /*
    THE REGISTER'S OWN REPETITION IS COLLAPSED HERE TOO. `firstApplicantName`
    carries "APPLE INC. APPLE INC.", and a row stored before the collapse
    existed still holds the doubled string — so this is display-time, where
    invariant 6 wants it, rather than a migration of somebody's history.
  */
  const name = collapseRepeatedName(shortenTyped(entry.displayName ?? entry.query));
  const typed = entry.displayName && entry.displayName !== entry.query ? entry.query : undefined;

  /*
    `draggable={false}` ON THE STRETCHED LINK, WHICH IS WHAT MAKES THE SWIPE
    REACHABLE WITH A POINTER AT ALL. The destination covers the whole card
    through `after:inset-0`, so a press-and-drag lands on an anchor — and a
    browser answers that by starting a NATIVE LINK DRAG, which swallows every
    pointermove after the first. Measured: one `pointermove` delivered out of
    twelve, and the card never translated. A thumb never hit it because touch
    does not start a link drag; a trackpad hits it every time.
  */
  const destination =
    open && job ? (
      <Link
        to="/research/$researchId"
        params={{ researchId: job.id }}
        draggable={false}
        className={cn("shrink-0 text-[13px] font-semibold after:absolute after:inset-0", actionInk)}
      >
        {stalled ? "Review →" : "Resume →"}
      </Link>
    ) : entry.entityId ? (
      <Link
        to="/profile/$entityId"
        params={{ entityId: entry.entityId }}
        draggable={false}
        className="shrink-0 text-[13px] font-semibold text-foreground after:absolute after:inset-0"
      >
        Open →
      </Link>
    ) : record ? (
      /*
        A ROW GOES WHERE IT CAN GO. A patent number and a serial each address a
        record page directly — `/patent/{number}`, `/mark/{serial}` — so
        re-running a search to arrive at the page Bird would navigate to anyway
        is a detour with a register walk in the middle of it. `readIntent` has
        already decided which; the row just uses the answer.
      */
      <Link
        {...record}
        draggable={false}
        className="shrink-0 text-[13px] font-semibold text-foreground after:absolute after:inset-0"
      >
        Open record →
      </Link>
    ) : (
      <Link
        to="/"
        search={{ q: entry.query }}
        draggable={false}
        className="shrink-0 text-[13px] font-semibold text-foreground after:absolute after:inset-0"
      >
        Search again →
      </Link>
    );

  return (
    <div
      ref={swipe.container.ref}
      style={swipe.container.style}
      className={cn("relative", swipe.container.className)}
    >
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

      <div
        {...swipe.target}
        className={cn(
          // OPAQUE, so the "Clear" panel behind cannot show through at rest.
          "relative block overflow-hidden rounded-xl border border-border bg-card p-4 pl-5 shadow-panel",
          "transition-[border-color] hover:border-border-strong",
          swipe.target.className,
        )}
      >
        {tone.rail ? (
          <span aria-hidden className={cn("absolute inset-y-0 left-0 w-[3px]", tone.rail)} />
        ) : null}

        <div className="flex items-baseline justify-between gap-2">
          <span className="flex min-w-0 items-baseline gap-1.5">
            {subject ? (
              <>
                <span className={cn("shrink-0", state ? tone.ink : "text-muted-foreground")}>
                  <SubjectIcon subject={subject} />
                </span>
                <span className="label-eyebrow truncate">{SUBJECT_LABEL[subject]}</span>
              </>
            ) : null}
            {state ? (
              <>
                {subject ? (
                  <span aria-hidden className="shrink-0 text-[11px] text-border-strong">
                    ·
                  </span>
                ) : null}
                <span className={cn("label-eyebrow shrink-0", tone.ink)}>{state}</span>
              </>
            ) : null}
          </span>

          <span className="flex shrink-0 items-center gap-1.5">
            <span className={cn("num text-[11px]", state ? tone.ink : "text-muted-foreground")}>
              {/* Past yesterday a day heading has stopped locating anything. */}
              {bucket === "earlier" ? shortDate(entry.at, now) : relativeTime(entry.at, now)}
            </span>
            {/*
              A SWIPE ALONE IS NOT AN AFFORDANCE. It is invisible, unavailable
              to a keyboard and to a screen reader, and absent from a desktop
              pointer entirely. The button is the real control; the swipe is the
              shortcut for people who already expect one.
            */}
            {onDismiss ? (
              <button
                type="button"
                aria-label={`Clear ${name}`}
                onClick={swipe.leave}
                className={cn(
                  "spring-snappy relative z-10 -my-1 -mr-1 flex size-6 items-center justify-center rounded-full transition-[background-color] hover:bg-foreground/10",
                  state ? tone.ink : "text-muted-foreground",
                )}
              >
                <X className="size-3.5" />
              </button>
            ) : null}
          </span>
        </div>

        <div className="mt-1.5 flex items-center justify-between gap-3">
          <span className="min-w-0">
            <span className="block truncate text-[15px] font-semibold text-foreground">{name}</span>
            {typed ? (
              <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                searched “{typed}”
              </span>
            ) : null}
          </span>
          {destination}
        </div>

        {measured && job && coverage ? (
          <div className="mt-3 flex items-center gap-2.5">
            <StepTrack job={job} tone={tone.done} />
            <span className="num shrink-0 text-[11px] text-muted-foreground">
              {/*
                A FINISHED JOB HAS NO PERCENTAGE, and an unfinished one counts
                what it has done rather than claiming a fraction of a whole it
                may never reach. `jobCoverage` splits ran / not-checked /
                failed, and the gap is named rather than folded into a total —
                "8 of 8 settled · 100%" was true of every job prop ever ran,
                including the ones that searched six sources of eight.
              */}
              {open
                ? `${String(coverage.ran)} of ${String(coverage.total)}`
                : coverage.notChecked > 0
                  ? `${String(coverage.ran)} ran · ${String(coverage.notChecked)} not checked`
                  : `${String(coverage.ran)} ran`}
            </span>
          </div>
        ) : null}
      </div>
    </div>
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
                      {collapseRepeatedName(job.displayName ?? job.query)}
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

/**
 * The records a reader kept, as opposed to the companies.
 *
 * A SIBLING OF `SavedProfileList`, NOT A VARIANT OF IT. A profile row leads
 * with a company and a count of what it holds; a record row leads with the
 * mark's own words and ends at the number the register is keyed by. The two
 * carry different facts and go to different routes, and collapsing them into
 * one component with a discriminator would mean every later fix to one of
 * those shapes arriving in a branch.
 *
 * THERE IS NO STATUS ON A ROW, AND ITS ABSENCE IS THE POINT. A status is the
 * fact that MOVES — the whole reason § Watching a record exists — so the only
 * honest place to print one is on the record itself, retrieved. A green
 * "Registered" cached here beside a mark cancelled six months ago is the
 * confident wrong answer this product refuses to give, on the one list whose
 * heading promises that nothing on it goes stale.
 *
 * THE NUMBER IS NAMED BY ITS OWN REGISTER'S WORD. A trademark carries a SERIAL
 * and a patent an APPLICATION number, and they are different series — printing
 * either as the other is the small lie a reader checking prop against a filing
 * catches immediately.
 */
export function SavedRecordList({
  records,
  now,
  actions,
}: {
  records: readonly SavedRecord[];
  now: Date;
  actions?: ((entry: SavedRecord) => ReactNode) | undefined;
}) {
  return (
    <ul className="overflow-hidden rounded-xl border border-border bg-card">
      {records.map((entry) => (
        <li
          key={savedRecordKey(entry.kind, entry.number)}
          className="border-t border-border first:border-t-0"
        >
          <div className={actions ? "p-3.5" : ""}>
            {/*
              TWO DESTINATIONS, ONE PER REGISTER. Both resolve from the number
              alone — no owner, no portfolio, no `?from=` — which is exactly
              what makes a record keepable at all: `/asset/{id}` needs an
              entity these records do not have.
            */}
            {entry.kind === "mark" ? (
              <Link
                to="/mark/$serial"
                params={{ serial: entry.number }}
                className={cn(
                  "spring flex items-start justify-between gap-3 transition-[background-color]",
                  actions ? "" : "px-3.5 py-3 hover:bg-muted/60",
                )}
              >
                <SavedRecordFace entry={entry} now={now} />
              </Link>
            ) : (
              <Link
                to="/patent/$applicationNumber"
                params={{ applicationNumber: entry.number }}
                className={cn(
                  "spring flex items-start justify-between gap-3 transition-[background-color]",
                  actions ? "" : "px-3.5 py-3 hover:bg-muted/60",
                )}
              >
                <SavedRecordFace entry={entry} now={now} />
              </Link>
            )}
            {actions ? <div className="mt-3 flex gap-2">{actions(entry)}</div> : null}
          </div>
        </li>
      ))}
    </ul>
  );
}

/**
 * What a saved record row says, once.
 *
 * Pulled out because the two destinations above are two different `Link`
 * elements — TanStack's params are typed per route, so one element cannot
 * serve both — and the FACE has no business being written twice for that.
 *
 * `min-w-0` is § Design's trap, which this codebase has now hit three times:
 * a flex item will not shrink below its content, so one long mark name widens
 * the whole page rather than truncating inside its own column.
 */
function SavedRecordFace({ entry, now }: { entry: SavedRecord; now: Date }) {
  return (
    <>
      <span className="flex min-w-0 gap-2">
        <span className="mt-0.5 text-muted-foreground">
          <SubjectIcon subject={entry.kind === "mark" ? "marks" : "patents"} />
        </span>
        <span className="min-w-0">
          {/*
            A DESIGN-ONLY MARK IS REGISTERED AS A PICTURE AND HAS NO WORDS, so
            the number stands in rather than an invented label. § Live sources
            rule 9: never supply a value the register did not.
          */}
          <span className="block truncate text-sm font-medium text-foreground">
            {entry.label ?? entry.number}
          </span>
          <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
            {entry.owner ? `${collapseRepeatedName(entry.owner)} · ` : ""}
            Saved {relativeTime(entry.savedAt, now)}
          </span>
        </span>
      </span>
      <span className="shrink-0 text-right">
        <span className="num block text-[13px] font-medium text-foreground">{entry.number}</span>
        <span className="block text-[11px] text-muted-foreground">
          {entry.kind === "mark" ? "Serial" : "Application"}
        </span>
      </span>
    </>
  );
}
