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
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import type { ResearchStep } from "@/domain/types";
import { useProfile } from "@/hooks/use-ip-data";
import { useStoreSnapshot } from "@/hooks/use-store-snapshot";
import { hydrateJob, progressPct } from "@/services/research";
import { listJobs } from "@/services/store";

export const Route = createFileRoute("/research/$researchId")({
  head: () => ({
    meta: [
      { title: "Research in progress — prop" },
      {
        name: "description",
        content:
          "Structured research activity: alias resolution, register searches, assignment review, normalization, discrepancy checks and quantification.",
      },
      { property: "og:title", content: "Research in progress — prop" },
      {
        property: "og:description",
        content: "Follow each step as prop retrieves and normalizes IP records.",
      },
    ],
  }),
  component: ResearchPage,
});

const stateStyles: Record<ResearchStep["state"], string> = {
  queued: "border-border bg-surface text-muted-foreground",
  running: "border-primary/40 bg-accent/50 text-primary",
  complete: "border-positive/30 bg-positive/10 text-positive",
  partial: "border-warning/40 bg-warning/10 text-warning-foreground",
  failed: "border-destructive/30 bg-destructive/10 text-destructive",
  "not-checked": "border-border bg-surface text-muted-foreground",
};

/** The dot on the rail. Colour carries the state; the label repeats it. */
const stepMarker: Record<ResearchStep["state"], string> = {
  queued: "border-border text-border-strong",
  running: "border-primary/50 text-primary",
  complete: "border-positive/40 text-positive",
  partial: "border-warning/50 text-warning",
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

  const pct = progressPct(job);

  return (
    <AppShell>
      <BackLink to="/" label="New search" />

      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="label-eyebrow">Research job</p>
          <h1 className="mt-1 text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            {profile?.entity.displayName ?? job.query}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Query “{job.query}” · scope{" "}
            {job.scope === "ecosystem" ? "brand ecosystem" : "single legal entity"} · started{" "}
            {new Date(job.createdAt).toLocaleTimeString()}
          </p>
        </div>
        {profile ? <SourceBadge provenance={profile.provenance} /> : null}
      </div>

      <p className="mt-3 rounded-md border border-warning/30 bg-warning/10 p-3 text-xs leading-relaxed text-warning-foreground">
        <strong className="font-semibold">Live register retrieval.</strong> These steps query the
        USPTO trademark register and the USPTO Open Data Portal for real records. A step marked{" "}
        <em>Not checked</em> was not performed at all — its absence from the totals is a coverage
        limit, not a finding.
      </p>

      <Panel className="mt-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-foreground">
              {job.state === "done"
                ? "Research complete"
                : job.state === "needs-attention"
                  ? "Needs attention"
                  : "Researching…"}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Retrieval runs on the server, against the registers directly.
            </p>
          </div>
          <span className="num text-2xl font-semibold text-foreground">{pct}%</span>
        </div>
        <Progress value={pct} className="mt-3 h-1.5" aria-label="Research progress" />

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
            <Button onClick={() => void refetch()}>Retry retrieval</Button>
            <Button asChild variant="outline">
              <Link to="/">Research something else</Link>
            </Button>
          </div>
        ) : null}
      </Panel>

      <Panel className="mt-4">
        <SectionHeading title="Activity" hint="Structured job events, in execution order." />
        {/*
          A connected stepper rather than a stack of cards. A finished step is
          struck through so the eye lands on what is still outstanding — but
          only for `complete`: striking through a partial, failed or unchecked
          step would file it away as done when it is precisely the one the
          reader has to notice.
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
                <span
                  aria-hidden
                  className={`absolute -left-7 top-0.5 flex size-[19px] items-center justify-center rounded-full border bg-background ${stepMarker[step.state]}`}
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
                    className={
                      done
                        ? "text-sm text-muted-foreground line-through decoration-border-strong"
                        : "text-sm font-medium text-foreground"
                    }
                  >
                    {step.label}
                  </p>
                  {done ? null : (
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${stateStyles[step.state]}`}
                    >
                      {stateLabel[step.state]}
                    </span>
                  )}
                </div>

                <p className="mt-0.5 text-xs text-muted-foreground">{step.detail}</p>

                {step.resultSummary ? (
                  <p
                    className={
                      step.state === "failed"
                        ? "mt-1 text-xs font-medium text-destructive"
                        : "mt-1 text-xs font-medium text-foreground"
                    }
                  >
                    {step.resultSummary}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ol>
      </Panel>
    </AppShell>
  );
}
