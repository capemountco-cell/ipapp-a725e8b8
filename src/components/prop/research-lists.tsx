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
}: {
  job: ResearchJob;
  now: Date;
  className?: string;
}) {
  const stalled = job.state === "needs-attention";
  const done = job.steps.filter((s) => s.state === "complete").length;

  /*
    AN UNFINISHED JOB IS OUTSTANDING, NOT IN PROGRESS — SO IT IS YELLOW.

    This card was the app's indigo, which is the colour prop uses for a LINK and
    a primary action everywhere else. On a card whose whole point is "you left
    something half-done", that read as decoration rather than as a state: a
    reader scanning /saved saw a blue panel and took it for a heading.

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
    <Link
      to="/research/$researchId"
      params={{ researchId: job.id }}
      className={cn(
        "spring block rounded-xl border p-4 transition-[background-color,border-color]",
        tone.card,
        className,
      )}
    >
      <div className="flex items-baseline justify-between gap-3">
        <span className={cn("label-eyebrow", tone.text)}>
          {stalled ? "Research needs attention" : "Unfinished research"}
        </span>
        <span className={cn("num shrink-0 text-[11px]", tone.text)}>
          {relativeTime(job.createdAt, now)}
        </span>
      </div>

      <div className="mt-1.5 flex items-center justify-between gap-3">
        <span className="min-w-0 truncate text-[15px] font-semibold text-foreground">
          {job.query}
        </span>
        <span className={cn("shrink-0 text-[13px] font-semibold", tone.text)}>
          {stalled ? "Review →" : "Resume →"}
        </span>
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
    </Link>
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
                  className="spring flex items-baseline justify-between gap-3 py-2.5 transition-[color,opacity] hover:text-primary"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm text-foreground">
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
                    className="spring flex items-baseline justify-between gap-3 py-2.5 transition-[color] hover:text-primary"
                  >
                    <span className="min-w-0 truncate text-sm text-foreground">{job.query}</span>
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
