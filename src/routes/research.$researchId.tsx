import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/prop/AppShell";
import { BackLink, DemoBadge, EmptyState, Panel, SectionHeading } from "@/components/prop/primitives";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useNow, useStoreSnapshot } from "@/hooks/use-store-snapshot";
import type { ResearchStep } from "@/domain/types";
import { getEntity } from "@/services/registers";
import { hydrateJob, progressPct, retryInternational, skipInternational } from "@/services/research";
import { listJobs } from "@/services/store";

export const Route = createFileRoute("/research/$researchId")({
  head: () => ({
    meta: [
      { title: "Research in progress — prop" },
      { name: "description", content: "Live research activity: register searches, alias resolution, assignment review, normalization and quantification." },
      { property: "og:title", content: "Research in progress — prop" },
      { property: "og:description", content: "Follow each research step as prop retrieves and normalizes IP records." },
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
};

const stateLabel: Record<ResearchStep["state"], string> = {
  queued: "Queued",
  running: "Running",
  complete: "Complete",
  partial: "Partial",
  failed: "Failed",
};

function ResearchPage() {
  const { researchId } = Route.useParams();
  const jobs = useStoreSnapshot(listJobs, []);
  const stored = jobs.find((j) => j.id === researchId);
  const now = useNow(500, !!stored);
  const job = stored ? hydrateJob(stored, now || stored.startedAt) : undefined;

  if (!job) {
    return (
      <AppShell>
        <EmptyState
          title="Research job not found"
          body="Research jobs are stored on this device in the demo build. Start a new search to create one."
          action={
            <Button asChild size="sm">
              <Link to="/">New search</Link>
            </Button>
          }
        />
      </AppShell>
    );
  }

  const entity = getEntity(job.entityId);
  const pct = progressPct(job);

  return (
    <AppShell>
      <BackLink to="/" label="New search" />
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="label-eyebrow">Research job</p>
          <h1 className="mt-1 text-xl font-semibold tracking-tight text-foreground sm:text-2xl">{entity?.displayName ?? job.query}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Query “{job.query}” · scope {job.scope === "ecosystem" ? "brand ecosystem" : "single legal entity"} · started{" "}
            {new Date(job.createdAt).toLocaleTimeString()}
          </p>
        </div>
        <DemoBadge />
      </div>

      <Panel className="mt-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-foreground">
              {job.state === "done" ? "Research complete" : job.state === "needs-attention" ? "Needs attention" : "Researching…"}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              You can leave this page — the job resumes where it left off.
            </p>
          </div>
          <span className="num text-2xl font-semibold text-foreground">{pct}%</span>
        </div>
        <Progress value={pct} className="mt-3 h-1.5" />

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
        ) : null}
      </Panel>

      <div className="mt-6">
        <SectionHeading title="Activity" hint="Structured job events, newest step last." />
        <ol className="space-y-2">
          {job.steps.map((step, i) => (
            <li
              key={step.id}
              className="rounded-lg border border-border bg-card p-4 shadow-panel"
              aria-current={step.state === "running" ? "step" : undefined}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="num text-[11px] text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
                    <p className="truncate text-sm font-medium text-foreground">{step.label}</p>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{step.detail}</p>
                  {step.resultSummary ? (
                    <p
                      className={
                        step.state === "failed"
                          ? "mt-2 text-xs font-medium text-destructive"
                          : "mt-2 text-xs font-medium text-foreground"
                      }
                    >
                      {step.resultSummary}
                    </p>
                  ) : null}
                  {step.state === "failed" && step.retryable ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button size="sm" onClick={() => retryInternational(job.id)}>
                        Retry step
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => skipInternational(job.id)}>
                        Continue without it
                      </Button>
                    </div>
                  ) : null}
                </div>
                <span
                  className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-medium ${stateStyles[step.state]}`}
                >
                  {stateLabel[step.state]}
                  {step.state === "running" ? <span className="ml-1 animate-pulse">•</span> : null}
                </span>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </AppShell>
  );
}
