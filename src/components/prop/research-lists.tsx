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
import { useRef, useState } from "react";
import type { RecentSearch, ResearchJob, SavedProfile } from "@/domain/types";
import { cn } from "@/lib/utils";
import { DAY_BUCKET_LABEL, groupByDay, relativeTime, shortDate } from "@/services/display";
import { jobCoverage } from "@/services/research";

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
    AN UNFINISHED JOB IS OUTSTANDING, NOT IN PROGRESS — SO IT IS YELLOW.

    This card was the app's accent, which was indigo at the time and was also
    what a link and a primary action were drawn in. On a card whose whole point
    is "you left something half-done", that read as decoration rather than as a
    state: a reader scanning /saved saw a blue panel and took it for a heading.
    The accent has since gone greyscale for the same reason this card left it —
    a hue on this screen should mean a status and nothing else.

    The ladder now matches `ResearchOutcome`, which already had it: warning for
    a gap or a hold, destructive for something that actually failed. So
    `needs-attention` escalates off yellow rather than sharing it — the two
    states were previously yellow and blue, which put the LESS urgent one in the
    louder colour.

    Only the tone changes; both cards keep the same anatomy.
  */
  const tone = stalled
    ? {
        card: "border-destructive/40 bg-destructive/10 hover:border-destructive/60",
        text: "text-destructive",
        done: "bg-destructive",
      }
    : {
        card: "border-warning/50 bg-warning/20 hover:border-warning/70",
        text: "text-warning-foreground",
        done: "bg-warning",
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
          "spring relative block rounded-xl border p-4 transition-[background-color,border-color]",
          tone.card,
        )}
      >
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
                aria-label={`Clear ${job.query}`}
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
          <span className="min-w-0 truncate text-[15px] font-semibold text-foreground">
            {job.query}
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
const SWIPE_THRESHOLD = 72;

function useSwipeToDismiss(onDismiss: (() => void) | undefined) {
  const [dx, setDx] = useState(0);
  const start = useRef<{ x: number; y: number; live: boolean } | null>(null);
  const moved = useRef(false);

  if (!onDismiss) return { container: {}, target: {} } as const;

  return {
    container: { className: "relative touch-pan-y" },
    target: {
      style: dx ? { transform: `translateX(${String(dx)}px)` } : undefined,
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
          event.currentTarget.setPointerCapture(event.pointerId);
        }

        moved.current = true;
        // Left only. Dragging right does nothing, so the card cannot be pulled
        // off the side of the screen that has no action behind it.
        setDx(Math.min(0, deltaX));
      },
      onPointerUp: () => {
        const past = dx <= -SWIPE_THRESHOLD;
        start.current = null;
        setDx(0);
        if (past) onDismiss();
      },
      onPointerCancel: () => {
        start.current = null;
        setDx(0);
      },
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
  now,
  onDismiss,
  onClearAll,
  className,
}: {
  jobs: readonly ResearchJob[];
  now: Date;
  onDismiss: (id: string) => void;
  onClearAll: () => void;
  className?: string;
}) {
  if (jobs.length === 0) return null;

  return (
    <section className={cn("space-y-2", className)}>
      {jobs.length > 1 ? (
        <div className="flex items-center justify-center gap-2 pb-0.5">
          <span className="num text-xs text-muted-foreground">{jobs.length} unfinished</span>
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
              <li key={entry.entityId} className="border-t border-border last:border-b">
                <Link
                  to="/profile/$entityId"
                  params={{ entityId: entry.entityId }}
                  /*
                    `hover:text-primary` here was a no-op the whole time: both
                    children set their own colour, so nothing inherited it. Now
                    that the accent is a value rather than a hue there is
                    nothing to inherit anyway, so the row underlines the NAME —
                    the same affordance a mark row in the landscape uses.
                  */
                  className="spring group flex items-baseline justify-between gap-3 py-2.5"
                >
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
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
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
                    <span className="min-w-0 truncate text-sm text-foreground underline-offset-2 group-hover:underline">
                      {job.query}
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
