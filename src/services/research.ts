/**
 * Research job engine.
 *
 * Jobs are derived deterministically from `startedAt` + persisted flags, so a
 * user can leave a research screen and resume it: progress is computed from
 * elapsed time rather than an in-memory timer. A live implementation swaps
 * this for a queue + server events with the same ResearchJob shape.
 */
import type { JobStepId, JobStepState, ResearchJob, ResearchStep } from "@/domain/types";
import { assetService, entityIdsFor, wipoEnrichment } from "./registers";
import { getJob, putJob } from "./store";

interface StepSpec {
  id: JobStepId;
  label: string;
  detail: string;
  offset: number; // ms after start when the step begins
  duration: number;
}

const SPEC: StepSpec[] = [
  { id: "resolve-owner", label: "Resolving owner aliases", detail: "Matching owner strings, former names and affiliated entities", offset: 0, duration: 2200 },
  { id: "uspto-trademarks", label: "Searching USPTO trademark records", detail: "Querying the trademark register for matched owner strings", offset: 2200, duration: 3400 },
  { id: "uspto-patents", label: "Searching patent records", detail: "Querying granted patents and published applications", offset: 5600, duration: 3200 },
  { id: "assignments", label: "Reviewing recorded assignments", detail: "Reading assignment reels for chain-of-title changes", offset: 8800, duration: 2600 },
  { id: "international", label: "Checking international records", detail: "WIPO and EUIPO enrichment for cross-border counterparts", offset: 11400, duration: 2600 },
  { id: "normalize", label: "Normalizing statuses", detail: "Mapping register status codes to active / pending / inactive", offset: 14000, duration: 1800 },
  { id: "quantify", label: "Calculating totals", detail: "Deriving asset, owner, jurisdiction and clarity metrics", offset: 15800, duration: 1600 },
];

const TOTAL = SPEC[SPEC.length - 1]!.offset + SPEC[SPEC.length - 1]!.duration;

export const createResearchJob = (query: string, entityId: string, scope: ResearchJob["scope"]): ResearchJob => {
  const now = Date.now();
  const job: ResearchJob = {
    id: `r-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    query,
    entityId,
    scope,
    createdAt: new Date(now).toISOString(),
    startedAt: now,
    steps: [],
    state: "running",
  };
  return putJob(job);
};

function summaryFor(id: JobStepId, entityId: string): string {
  const assets = assetService.forEntity(entityId);
  switch (id) {
    case "resolve-owner":
      return `${entityIdsFor(entityId).length} recorded owner entit${entityIdsFor(entityId).length === 1 ? "y" : "ies"} matched`;
    case "uspto-trademarks":
      return `${assets.filter((a) => a.type === "trademark" && a.jurisdiction === "United States").length} US trademark records retrieved`;
    case "uspto-patents":
      return `${assets.filter((a) => a.type === "patent").length} patent records retrieved`;
    case "assignments":
      return `${new Set(assets.flatMap((a) => a.assignmentIds)).size} assignment events reviewed`;
    case "international":
      return `${wipoEnrichment.internationalCount(entityId)} non-US records matched`;
    case "normalize":
      return `${assets.length} records normalized`;
    case "quantify":
      return "Metrics calculated from the retrieved record set";
  }
}

/** Derives live step states from a persisted job. Pure — safe to call on render. */
export function hydrateJob(job: ResearchJob, now = Date.now()): ResearchJob {
  const elapsed = now - job.startedAt;
  let failedGate = false;

  const steps: ResearchStep[] = SPEC.map((spec) => {
    const startedAt = new Date(job.startedAt + spec.offset).toISOString();
    const finishedAt = new Date(job.startedAt + spec.offset + spec.duration).toISOString();

    // international is the retryable failure path until retried or skipped
    if (spec.id === "international" && !job.retriedInternationalAt && !job.skippedInternational) {
      if (elapsed < spec.offset) return base(spec, "queued");
      if (elapsed < spec.offset + spec.duration) return { ...base(spec, "running"), startedAt };
      failedGate = true;
      return {
        ...base(spec, "failed"),
        startedAt,
        finishedAt,
        retryable: true,
        resultSummary: "WIPO endpoint timed out after 2 attempts — international coverage is incomplete.",
      };
    }

    if (spec.id === "international" && job.retriedInternationalAt) {
      const retryElapsed = now - job.retriedInternationalAt;
      if (retryElapsed < spec.duration) return { ...base(spec, "running"), startedAt: new Date(job.retriedInternationalAt).toISOString() };
      return { ...base(spec, "complete"), startedAt, finishedAt, resultSummary: summaryFor(spec.id, job.entityId) };
    }

    if (spec.id === "international" && job.skippedInternational) {
      return { ...base(spec, "partial"), startedAt, finishedAt, resultSummary: "Skipped — profile marked as partial international coverage." };
    }

    const gateDelay = job.retriedInternationalAt
      ? Math.max(0, job.retriedInternationalAt + SPEC[4]!.duration - (job.startedAt + SPEC[4]!.offset + SPEC[4]!.duration))
      : 0;
    const offset = spec.offset + (spec.offset > SPEC[4]!.offset ? gateDelay : 0);

    if (failedGate && spec.offset > SPEC[4]!.offset) return base(spec, "queued");
    if (elapsed < offset) return base(spec, "queued");
    if (elapsed < offset + spec.duration) return { ...base(spec, "running"), startedAt: new Date(job.startedAt + offset).toISOString() };
    return {
      ...base(spec, "complete"),
      startedAt: new Date(job.startedAt + offset).toISOString(),
      finishedAt: new Date(job.startedAt + offset + spec.duration).toISOString(),
      resultSummary: summaryFor(spec.id, job.entityId),
    };
  });

  const hasFailure = steps.some((s) => s.state === "failed");
  const allSettled = steps.every((s) => s.state === "complete" || s.state === "partial");
  const state: ResearchJob["state"] = hasFailure ? "needs-attention" : allSettled ? "done" : "running";

  return { ...job, steps, state };
}

const base = (spec: StepSpec, state: JobStepState): ResearchStep => ({
  id: spec.id,
  label: spec.label,
  detail: spec.detail,
  state,
});

export function progressPct(job: ResearchJob): number {
  const done = job.steps.filter((s) => s.state === "complete" || s.state === "partial").length;
  const running = job.steps.some((s) => s.state === "running") ? 0.5 : 0;
  return Math.min(100, Math.round(((done + running) / SPEC.length) * 100));
}

export function retryInternational(jobId: string) {
  const job = getJob(jobId);
  if (!job) return;
  putJob({ ...job, retriedInternationalAt: Date.now(), skippedInternational: false });
}

export function skipInternational(jobId: string) {
  const job = getJob(jobId);
  if (!job) return;
  putJob({ ...job, skippedInternational: true });
}

export const estimatedTotalMs = TOTAL;
