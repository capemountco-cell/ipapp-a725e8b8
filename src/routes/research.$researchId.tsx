import { createFileRoute, Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { AppShell } from "@/components/prop/AppShell";
import {
  BackLink,
  SourceBadge,
  EmptyState,
  Panel,
  SectionHeading,
} from "@/components/prop/primitives";
import { ResearchProgress } from "@/components/prop/ResearchProgress";
import { Button } from "@/components/ui/button";
import type { ResearchStep } from "@/domain/types";
import { useProfile } from "@/hooks/use-ip-data";
import { useStoreSnapshot } from "@/hooks/use-store-snapshot";
import { cn } from "@/lib/utils";
import { exactTime, relativeTime } from "@/services/display";
import { hydrateJob } from "@/services/research";
import { listJobs } from "@/services/store";

export const Route = createFileRoute("/research/$researchId")({
  head: () => ({
    meta: [
      { title: "Research in progress — Bird" },
      {
        name: "description",
        content:
          "Structured research activity: alias resolution, register searches, assignment review, normalization, discrepancy checks and quantification.",
      },
      { property: "og:title", content: "Research in progress — Bird" },
      {
        property: "og:description",
        content: "Follow each step as Bird retrieves and normalizes IP records.",
      },
    ],
  }),
  component: ResearchPage,
});

const stateStyles: Record<ResearchStep["state"], string> = {
  queued: "border-border bg-surface text-muted-foreground",
  running: "border-primary/40 bg-accent/50 text-primary",
  complete: "border-positive/30 bg-positive/10 text-positive-foreground",
  partial: "border-warning/40 bg-warning/10 text-warning-foreground",
  failed: "border-destructive/30 bg-destructive/10 text-destructive",
  "not-checked": "border-border bg-surface text-muted-foreground",
};

/** The dot on the rail. Colour carries the state; the label repeats it. */
const stepMarker: Record<ResearchStep["state"], string> = {
  queued: "border-border text-border-strong",
  running: "border-primary/50 text-primary",
  complete: "border-positive/40 text-positive-foreground",
  partial: "border-warning/50 text-warning-foreground",
  failed: "border-destructive/40 text-destructive",
  "not-checked": "border-dashed border-border-strong text-muted-foreground",
};

const stateLabel: Record<ResearchStep["state"], string> = {
  queued: "Queued",
  running: "Running",
  complete: "Complete",
  partial: "Partial",
  failed: "Failed",
  "not-checked": "Not checked",
};

function ResearchPage() {
  const { researchId } = Route.useParams();
  const jobs = useStoreSnapshot(listJobs, []);
  const stored = jobs.find((j) => j.id === researchId);

  const { data: profile, isPending, isError, refetch } = useProfile(stored?.entityId ?? "");

  // Steps follow the real request lifecycle — there is no timeline to advance.
  const job = stored
    ? hydrateJob(stored, isError ? "failed" : isPending ? "running" : "settled", profile)
    : undefined;

  if (!job) {
    return (
      <AppShell>
        <EmptyState
          title="Research job not found"
          body="Research jobs are stored on this device. Start a new search to create one."
          action={
            <Button asChild size="sm">
              <Link to="/">New search</Link>
            </Button>
          }
        />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <BackLink to="/" label="New search" />

      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="label-eyebrow">Research job</p>
          <h1 className="display mt-1 text-2xl text-foreground sm:text-3xl">
            {profile?.entity.displayName ?? job.query}
          </h1>
          {/*
            Relative, like every other timestamp in prop. "started 8:57:25 PM"
            spent three digits on a precision nobody reads and, on a job opened
            the next morning, told you nothing about how old it was.
          */}
          <p className="mt-1 text-sm text-muted-foreground">
            Query “{job.query}” ·{" "}
            {job.scope === "ecosystem" ? "brand ecosystem" : "single legal entity"} ·{" "}
            <span title={exactTime(job.createdAt)}>
              started {relativeTime(job.createdAt, new Date())}
            </span>
          </p>
        </div>
        {profile ? <SourceBadge provenance={profile.provenance} /> : null}
      </div>

      {/*
        The standing "Live register retrieval" banner is gone. What it explained
        — that a `Not checked` step was not performed at all — is not lost: each
        step carries its own detail line saying exactly why, right beside the
        chip, which is where a reader actually looks. A permanent warning-styled
        band above every job said it once, in advance, about steps the reader
        had not reached yet.
      */}
      <ResearchProgress job={job} isError={isError} onRetry={() => void refetch()} />

      <Panel className="mt-4">
        <SectionHeading title="Activity" hint="Every step, in execution order." />
        {/*
          A connected stepper rather than a stack of cards.

          THE STRIKETHROUGH IS GONE. A finished step used to be struck through
          so the eye would land on what was outstanding — but a struck-through
          label reads as CANCELLED, not as done, and on a finished job EVERY
          label is struck, so the whole list read as deleted. That is also why
          the grey descriptions looked more prominent than the step names.

          The marker already says done. WEIGHT says which step is live: the
          running one is the only row in foreground medium, everything settled
          sits at muted, and the result line underneath carries the emphasis.
        */}
        <ol className="relative space-y-4 pl-7">
          <span
            aria-hidden
            className="absolute bottom-2 left-[9px] top-2 w-px bg-border"
            style={{ zIndex: 0 }}
          />
          {job.steps.map((step) => {
            const done = step.state === "complete";
            return (
              <li
                key={step.id}
                className="relative"
                aria-current={step.state === "running" ? "step" : undefined}
              >
                {/*
                  The marker springs as a step settles. `transition-[colors,transform]`
                  rather than `transition-all`: animating every property means
                  animating the border-radius and width too, which on a circle
                  reads as a wobble rather than a state change.
                */}
                <span
                  aria-hidden
                  className={`spring-snappy absolute -left-7 top-0.5 flex size-[19px] items-center justify-center rounded-full border bg-background transition-[color,background-color,border-color,transform] ${stepMarker[step.state]} ${done ? "scale-100" : "scale-95"}`}
                >
                  {done ? (
                    <Check className="size-3" strokeWidth={3} />
                  ) : step.state === "running" ? (
                    <span className="size-1.5 animate-pulse rounded-full bg-current" />
                  ) : (
                    <span className="size-1.5 rounded-full bg-current" />
                  )}
                </span>

                <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                  <p
                    className={cn(
                      "spring text-sm transition-colors",
                      step.state === "running"
                        ? "font-medium text-foreground"
                        : done
                          ? "text-muted-foreground"
                          : "text-foreground",
                    )}
                  >
                    {step.label}
                  </p>
                  {done ? null : (
                    <span
                      className={`spring-snappy shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors ${stateStyles[step.state]}`}
                    >
                      {stateLabel[step.state]}
                    </span>
                  )}
                </div>

                {/*
                  THE RESULT LEADS, THE DESCRIPTION FOLLOWS.

                  "8 trademark records retrieved" is the fact. "Querying the
                  USPTO trademark register for every matched owner string"
                  describes work that has already happened, so once there is a
                  result it belongs underneath rather than above the number.

                  It is kept rather than dropped: which register was searched is
                  coverage information, and this product cares about that more
                  than it cares about brevity. A step with no result yet shows
                  only the description, which is the same rule and not an
                  exception to it.
                */}
                {step.resultSummary ? (
                  <p
                    className={cn(
                      "num mt-0.5 text-[13px] font-medium",
                      step.state === "failed" ? "text-destructive" : "text-foreground",
                    )}
                  >
                    {step.resultSummary}
                  </p>
                ) : null}

                <p
                  className={cn(
                    "mt-0.5 text-[11px] leading-relaxed",
                    // A not-checked step's detail IS its reason, so it stays
                    // readable rather than dropping to the quietest tier.
                    step.state === "not-checked"
                      ? "text-muted-foreground"
                      : "text-muted-foreground/80",
                  )}
                >
                  {step.detail}
                </p>
              </li>
            );
          })}
        </ol>
      </Panel>
    </AppShell>
  );
}
