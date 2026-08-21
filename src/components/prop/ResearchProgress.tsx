/**
 * The progress panel on a research job.
 *
 * WHY THERE IS NO PERCENTAGE WHILE IT RUNS.
 *
 * The bar used to sit frozen at 19% for the whole retrieval and then jump to
 * 100%, because that is genuinely all `progressPct` can know: the whole job is
 * one server request, the server reports no milestones, so every step it covers
 * is `running` simultaneously. 19% was not a measurement — it was 1 settled step
 * out of 8, plus a half for "something is happening", rendered as though it were
 * a position.
 *
 * The fix is not a smoother fake. A bar that creeps upward on a timer is a
 * number nobody measured, in a product whose one promise is that every number is
 * traceable to the records behind it. So while the work is in flight this panel
 * shows only things that are true: a band that travels because the request is
 * live and stops when it resolves, and an elapsed time that ticks in realtime.
 * The percentage appears when it means something — at the point steps actually
 * settle — and springs there rather than jumping.
 */
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import type { ResearchJob } from "@/domain/types";
import { formatElapsed, useElapsed } from "@/hooks/use-elapsed";
import { useSpringNumber } from "@/hooks/use-spring-number";
import { cn } from "@/lib/utils";
import { progressPct, stepProgress } from "@/services/research";
import { Panel } from "./primitives";

export function ResearchProgress({
  job,
  isError,
  onRetry,
}: {
  job: ResearchJob;
  isError: boolean;
  onRetry: () => void;
}) {
  const running = job.state === "running";
  const pct = progressPct(job);
  const { settled, total } = stepProgress(job);

  const elapsed = useElapsed(job.startedAt, running);
  // Held at zero while running, so the count-up starts from nothing at the
  // moment the figure becomes meaningful rather than from a number nobody saw.
  const shownPct = useSpringNumber(running ? 0 : pct);

  const heading = running
    ? "Researching…"
    : job.state === "needs-attention"
      ? "Needs attention"
      : "Research complete";

  return (
    <Panel className="mt-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p
            className={cn(
              "text-sm font-medium text-foreground",
              // Shimmers only while the request is genuinely open. The moment it
              // resolves the text goes solid, which is itself the completion cue.
              running && "shimmer-text",
            )}
          >
            {heading}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Retrieval runs on the server, against the registers directly.
          </p>
        </div>

        {/*
          One slot, two different true things. Elapsed while running — the only
          live figure prop can honestly report — and the settled percentage once
          there is one. `num` keeps the digits tabular so neither jitters as it
          changes.
        */}
        <div className="shrink-0 text-right" role="status" aria-live="polite">
          {running ? (
            <>
              <p className="num text-2xl font-semibold text-muted-foreground">
                {formatElapsed(elapsed)}
              </p>
              <p className="text-[11px] text-muted-foreground">elapsed</p>
            </>
          ) : (
            <>
              <p className="num text-2xl font-semibold text-foreground">{Math.round(shownPct)}%</p>
              <p className="text-[11px] text-muted-foreground">
                {settled} of {total} settled
              </p>
            </>
          )}
        </div>
      </div>

      <div
        className="relative mt-3 h-1.5 w-full overflow-hidden rounded-full bg-primary/15"
        role="progressbar"
        aria-label="Research progress"
        // Omitting `aria-valuenow` is what marks a progressbar indeterminate to
        // assistive technology — the same claim the visual makes.
        {...(running ? {} : { "aria-valuenow": pct, "aria-valuemin": 0, "aria-valuemax": 100 })}
      >
        {running ? (
          <span aria-hidden className="indeterminate-band absolute inset-y-0 left-0 w-1/3">
            <span className="block h-full w-full rounded-full bg-gradient-to-r from-primary/0 via-primary to-primary/0" />
          </span>
        ) : (
          /*
            No CSS transition on the width. `shownPct` is already the spring,
            re-integrated every frame — adding `transition-[width]` on top would
            restart a 600ms interpolation on each of those frames, which does
            not compound into a smoother curve, it compounds into lag.
          */
          <span
            aria-hidden
            className={cn(
              "block h-full rounded-full",
              job.state === "needs-attention" ? "bg-destructive" : "bg-primary",
            )}
            style={{ width: `${shownPct}%` }}
          />
        )}
      </div>

      {job.state === "done" ? (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button asChild>
            <Link to="/profile/$entityId" params={{ entityId: job.entityId }}>
              View IP profile
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/">Research something else</Link>
          </Button>
        </div>
      ) : isError ? (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={onRetry}>Retry retrieval</Button>
          <Button asChild variant="outline">
            <Link to="/">Research something else</Link>
          </Button>
        </div>
      ) : null}
    </Panel>
  );
}
