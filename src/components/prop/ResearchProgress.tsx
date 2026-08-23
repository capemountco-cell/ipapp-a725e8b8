/**
 * The progress panel on a research job.
 *
 * THERE IS NO PERCENTAGE, IN EITHER DIRECTION, AND EACH HALF OF THAT COST A BUG.
 *
 * WHILE IT RUNS. The bar used to sit frozen at 19% for the whole retrieval and
 * then jump to 100%, because that is genuinely all a step count can know: the
 * job is one server request, the server reports no milestones, so every step it
 * covers is `running` simultaneously. 19% was not a measurement — it was 1
 * settled step out of 8, plus a half for "something is happening", rendered as
 * though it were a position. The fix is not a smoother fake: a bar creeping
 * upward on a timer is a number nobody measured. So the panel shows only what
 * is true — a band that travels because the request is open, and an elapsed
 * time that ticks.
 *
 * ONCE IT RESOLVES. The percentage came back at that point, and it read 100% on
 * every job prop has ever run — including the ones that searched six of eight
 * sources. `international` is ALWAYS `not-checked`, and a not-checked step is
 * settled, so `settled / total` was 8/8 by construction. A reader saw "Research
 * complete · 100%" over a page whose steps each said, correctly, that a whole
 * family of registers was never searched.
 *
 * So a resolved job reports the SPLIT — `jobCoverage`, which counts `ran`,
 * `notChecked` and `failed` to `total` exactly and states the reasons. It
 * reconciles against the step list underneath by counting markers, like every
 * other headline number in prop. No single figure can be honest here: any one
 * number has to fold "we searched it" and "we could not" together, and that
 * fold is the whole problem.
 *
 * The bar goes with it. At 100% it was decoration; its real job is saying a
 * request is open, which is the running state's alone.
 */
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import type { ResearchJob } from "@/domain/types";
import { formatElapsed, useElapsed } from "@/hooks/use-elapsed";
import { cn } from "@/lib/utils";
import { jobCoverage } from "@/services/research";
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
  const elapsed = useElapsed(job.startedAt, running);

  if (running) {
    return (
      <Panel className="mt-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            {/*
              Shimmers only while the request is genuinely open. The moment it
              resolves the text goes solid, which is itself the completion cue.
            */}
            <p className="shimmer-text text-sm font-medium text-foreground">Researching…</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Retrieval runs on the server, against the registers directly.
            </p>
          </div>
          {/* The only live figure prop can honestly report. */}
          <div className="shrink-0 text-right" role="status" aria-live="polite">
            <p className="num text-2xl font-semibold text-muted-foreground">
              {formatElapsed(elapsed)}
            </p>
            <p className="text-[11px] text-muted-foreground">elapsed</p>
          </div>
        </div>

        <div
          className="relative mt-3 h-1.5 w-full overflow-hidden rounded-full bg-primary/15"
          role="progressbar"
          aria-label="Research progress"
          // Omitting `aria-valuenow` is what marks a progressbar indeterminate
          // to assistive technology — the same claim the visual makes.
        >
          <span aria-hidden className="indeterminate-band absolute inset-y-0 left-0 w-1/3">
            <span className="block h-full w-full rounded-full bg-gradient-to-r from-primary/0 via-primary to-primary/0" />
          </span>
        </div>
      </Panel>
    );
  }

  return <ResearchOutcome job={job} isError={isError} onRetry={onRetry} />;
}

/**
 * What the job covered, once it has stopped.
 *
 * The headline word follows the SPLIT rather than the job's own state, because
 * `done` is true of a job that never reached half its sources. "Retrieval
 * finished with gaps" is the honest heading for that, and it is the ordinary
 * case rather than the exception — every job hits it, since no international
 * adapter exists.
 */
function ResearchOutcome({
  job,
  isError,
  onRetry,
}: {
  job: ResearchJob;
  isError: boolean;
  onRetry: () => void;
}) {
  const coverage = jobCoverage(job);
  const failed = coverage.failed > 0 || isError;
  const gaps = coverage.notChecked > 0;

  const heading = failed
    ? "Retrieval needs attention"
    : gaps
      ? "Retrieval finished with gaps"
      : "Retrieval finished";

  return (
    <Panel className="mt-5">
      <div className="flex items-start gap-2.5">
        <span
          aria-hidden
          className={cn(
            "mt-px flex size-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold leading-none",
            failed
              ? "border-destructive/50 bg-destructive/15 text-destructive"
              : gaps
                ? "border-warning/60 bg-warning/22 text-warning-foreground"
                : "border-positive/55 bg-positive/18 text-positive-foreground",
          )}
        >
          {/*
            A DASH, NOT AN EXCLAMATION MARK, FOR THE GAPS CASE.

            Nothing failed: the sources that ran returned valid records and the
            ones that did not were never configured. `!` in a yellow disc reads
            as an error, and § Research jobs is explicit that dressing a
            coverage disclosure as an alarm is the opposite mistake to hiding
            it. The dash is the same glyph the not-checked step markers carry,
            so the summary and the list speak one language.
          */}
          {failed ? "!" : gaps ? "–" : "✓"}
        </span>

        <div className="min-w-0">
          <p className="text-[15px] font-semibold text-foreground">{heading}</p>

          {/*
            The split, and it reconciles to the step list underneath exactly —
            a reader can count the markers. This replaced "100%", which every
            finished job reported however many sources it had actually reached.
          */}
          <p className="num mt-1 text-[13px] text-muted-foreground">
            <span className="font-medium text-foreground">
              {coverage.ran} step{coverage.ran === 1 ? "" : "s"} ran
            </span>
            {gaps ? (
              <>
                {" · "}
                <span className="font-medium text-warning-foreground">
                  {coverage.notChecked} not checked
                </span>
              </>
            ) : null}
            {coverage.failed > 0 ? (
              <>
                {" · "}
                <span className="font-medium text-destructive">{coverage.failed} failed</span>
              </>
            ) : null}
          </p>

          {/*
            Named, not counted. "1 not checked" without saying WHICH source
            leaves the reader to hunt the list for it, and the whole point of
            surfacing this is that it should not need hunting.
          */}
          {gaps ? (
            <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-muted-foreground">
              {coverage.notCheckedReasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
              <li className="text-muted-foreground">
                Those are gaps in coverage, not findings of nothing — the profile carries no figure
                for them, rather than a zero.
              </li>
            </ul>
          ) : null}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {isError ? (
          <Button onClick={onRetry}>Retry retrieval</Button>
        ) : (
          <Button asChild>
            <Link to="/profile/$entityId" params={{ entityId: job.entityId }}>
              View IP profile
            </Link>
          </Button>
        )}
        <Button asChild variant="outline">
          <Link to="/">Research something else</Link>
        </Button>
      </div>
    </Panel>
  );
}
