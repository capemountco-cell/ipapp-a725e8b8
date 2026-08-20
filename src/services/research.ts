/**
 * Research job engine.
 *
 * Steps are DERIVED from `startedAt` plus persisted flags rather than driven by
 * an in-memory timer, so leaving the screen or reloading resumes the same job
 * at the same point instead of restarting or hanging.
 *
 * Every step's result line is a real count produced by the demo adapter for
 * this entity — not decorative text. A live implementation swaps this for a
 * queue emitting the same ResearchStep shape.
 */
import type { IpProfile, JobStepId, JobStepState, ResearchJob, ResearchStep } from "@/domain/types";
import { getJob, putJob } from "./store";

interface StepSpec {
  id: JobStepId;
  label: string;
  detail: string;
  /** ms after job start when this step begins. */
  offset: number;
  duration: number;
}

const SPEC: StepSpec[] = [
  {
    id: "resolve-owner",
    label: "Resolving entity aliases",
    detail: "Matching owner strings, former names and affiliated entities",
    offset: 0,
    duration: 1800,
  },
  {
    id: "uspto-trademarks",
    label: "Searching trademark records",
    detail: "Querying the trademark register for every matched owner string",
    offset: 1800,
    duration: 2600,
  },
  {
    id: "uspto-patents",
    label: "Searching patent records",
    detail: "Querying granted patents and published applications",
    offset: 4400,
    duration: 2400,
  },
  {
    id: "assignments",
    label: "Reviewing recorded assignments",
    detail: "Reading assignment reels for chain-of-title changes",
    offset: 6800,
    duration: 2000,
  },
  {
    id: "international",
    label: "Checking international records",
    detail: "WIPO, EUIPO and UKIPO enrichment for cross-border counterparts",
    offset: 8800,
    duration: 2200,
  },
  {
    id: "normalize",
    label: "Normalizing recorded owner names",
    detail: "Collapsing owner-string and status variants onto canonical values",
    offset: 11000,
    duration: 1600,
  },
  {
    id: "reconcile",
    label: "Checking source discrepancies",
    detail: "Comparing what each register asserts about the same right",
    offset: 12600,
    duration: 1600,
  },
  {
    id: "quantify",
    label: "Calculating portfolio metrics",
    detail: "Deriving asset, owner, jurisdiction and clarity totals",
    offset: 14200,
    duration: 1400,
  },
];

const INTERNATIONAL_INDEX = SPEC.findIndex((s) => s.id === "international");
const INTERNATIONAL = SPEC[INTERNATIONAL_INDEX]!;

export const estimatedTotalMs = SPEC[SPEC.length - 1]!.offset + SPEC[SPEC.length - 1]!.duration;

const base = (spec: StepSpec, state: JobStepState): ResearchStep => ({
  id: spec.id,
  label: spec.label,
  detail: spec.detail,
  state,
});

export function createResearchJob(
  query: string,
  entityId: string,
  scope: ResearchJob["scope"],
): ResearchJob {
  const now = Date.now();
  return putJob({
    id: `r-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    query,
    entityId,
    scope,
    createdAt: new Date(now).toISOString(),
    startedAt: now,
    steps: [],
    state: "running",
  });
}

/**
 * Real per-step results, read off the profile the job produced. Keeping these
 * derived means the activity stream can never claim a count the profile
 * contradicts.
 */
export function stepSummaries(
  profile: IpProfile | null | undefined,
): Partial<Record<JobStepId, string>> {
  if (!profile) return {};
  const { assets, metrics, sourceRecords, assignments, discrepancies, owners } = profile;
  const domestic = sourceRecords.filter((r) => r.register.startsWith("uspto"));
  const international = sourceRecords.filter((r) => !r.register.startsWith("uspto"));

  return {
    "resolve-owner": `${owners.length} recorded owner string${owners.length === 1 ? "" : "s"} matched across ${profile.entity.aliases.length} alias${profile.entity.aliases.length === 1 ? "" : "es"}`,
    "uspto-trademarks": `${domestic.filter((r) => r.assetType === "trademark").length} trademark source records retrieved`,
    "uspto-patents": `${domestic.filter((r) => r.assetType === "patent").length} patent source records retrieved`,
    assignments: `${assignments.length} assignment event${assignments.length === 1 ? "" : "s"} reviewed`,
    international: `${international.length} non-USPTO record${international.length === 1 ? "" : "s"} matched`,
    normalize: `${sourceRecords.length} source records normalized into ${assets.length} canonical asset${assets.length === 1 ? "" : "s"} (${metrics.deduplicatedRecords} duplicate${metrics.deduplicatedRecords === 1 ? "" : "s"} collapsed)`,
    reconcile: discrepancies.length
      ? `${discrepancies.length} unresolved discrepanc${discrepancies.length === 1 ? "y" : "ies"} recorded`
      : "No source discrepancies found",
    quantify: `${metrics.identifiableAssets} asset${metrics.identifiableAssets === 1 ? "" : "s"} · ${metrics.jurisdictions} jurisdiction${metrics.jurisdictions === 1 ? "" : "s"} · ${metrics.ownershipClarityPct}% ownership clarity`,
  };
}

/* ---------- live jobs ---------- */

/**
 * Result lines for a job that ran against the live USPTO adapter.
 *
 * The two `undefined` entries are deliberate: those steps are reported as
 * `not-checked`, and a result line would imply a search happened. What the
 * adapter genuinely cannot do is stated in the step detail instead.
 */
function liveStepSummaries(profile: IpProfile): Partial<Record<JobStepId, string>> {
  const { assets, metrics, sourceRecords, assignments, discrepancies, owners } = profile;
  const conflicts = discrepancies.filter((d) => d.kind !== "coverage");

  return {
    "resolve-owner": `${owners.length} applicant spelling${owners.length === 1 ? "" : "s"} in the register collapsed onto one recorded owner`,
    "uspto-patents": `${sourceRecords.length} patent application record${sourceRecords.length === 1 ? "" : "s"} retrieved`,
    assignments: `${assignments.length} recorded assignment${assignments.length === 1 ? "" : "s"} matched to these applications`,
    normalize: `${sourceRecords.length} source records normalized into ${assets.length} canonical asset${assets.length === 1 ? "" : "s"} (${metrics.deduplicatedRecords} duplicate${metrics.deduplicatedRecords === 1 ? "" : "s"} collapsed)`,
    reconcile: conflicts.length
      ? `${conflicts.length} unresolved discrepanc${conflicts.length === 1 ? "y" : "ies"} recorded`
      : "No source discrepancies found",
    quantify: `${metrics.identifiableAssets} asset${metrics.identifiableAssets === 1 ? "" : "s"} · ${metrics.jurisdictions} jurisdiction${metrics.jurisdictions === 1 ? "" : "s"} · ${metrics.ownershipClarityPct}% ownership clarity`,
  };
}

/** Steps the live adapter cannot perform at all, with the reason stated. */
const LIVE_UNAVAILABLE: Partial<Record<JobStepId, string>> = {
  "uspto-trademarks":
    "USPTO publishes no API that lists a company’s trademarks from an owner name, so no trademark search was performed. Nothing here implies this company has none.",
  international:
    "No live WIPO, EUIPO or UKIPO adapter is configured, so cross-border counterparts were not searched.",
};

export type LiveJobPhase = "running" | "settled" | "failed";

/**
 * Derives steps for a live job from the real request lifecycle rather than a
 * clock. There is nothing to simulate: the retrieval either is in flight, has
 * come back, or has errored, and the steps say exactly that.
 */
export function hydrateLiveJob(
  job: ResearchJob,
  phase: LiveJobPhase,
  profile: IpProfile | null | undefined,
): ResearchJob {
  const summaries = profile ? liveStepSummaries(profile) : {};
  const finishedAt = profile?.lastCheckedAt;
  // A settled retrieval that produced nothing is a real answer, not a failure —
  // but it must say so, or the steps read as complete with the results missing.
  const empty = phase === "settled" && !profile;

  const steps: ResearchStep[] = SPEC.map((spec) => {
    const unavailable = LIVE_UNAVAILABLE[spec.id];
    if (unavailable) {
      return { id: spec.id, label: spec.label, detail: unavailable, state: "not-checked" };
    }

    const step = base(spec, phase === "running" ? "running" : "complete");
    if (phase === "failed") {
      return {
        ...step,
        state: "failed",
        resultSummary: "The register did not return a usable response for this step.",
      };
    }
    if (phase === "running") return step;
    if (empty) {
      return {
        ...step,
        resultSummary:
          spec.id === "uspto-patents"
            ? "No patent applications are recorded against this applicant name."
            : undefined,
      };
    }
    return { ...step, finishedAt, resultSummary: summaries[spec.id] };
  });

  const state: ResearchJob["state"] =
    phase === "failed" ? "needs-attention" : phase === "running" ? "running" : "done";

  return { ...job, steps, state };
}

/**
 * Derives live step states from a persisted job. Pure — safe to call on render.
 *
 * The international step deliberately fails once, to exercise the retryable
 * failure path; retrying or skipping it is what unblocks the remaining steps.
 */
export function hydrateJob(
  job: ResearchJob,
  now = Date.now(),
  summaries: Partial<Record<JobStepId, string>> = {},
): ResearchJob {
  const elapsed = now - job.startedAt;

  // Retrying international pushes every later step back by the retry's overrun.
  const retryGate = job.retriedInternationalAt
    ? Math.max(
        0,
        job.retriedInternationalAt +
          INTERNATIONAL.duration -
          (job.startedAt + INTERNATIONAL.offset + INTERNATIONAL.duration),
      )
    : 0;

  const unresolvedFailure = !job.retriedInternationalAt && !job.skippedInternational;

  const steps: ResearchStep[] = SPEC.map((spec, index) => {
    const isLater = index > INTERNATIONAL_INDEX;
    const offset = spec.offset + (isLater ? retryGate : 0);
    const startedAt = new Date(job.startedAt + offset).toISOString();
    const finishedAt = new Date(job.startedAt + offset + spec.duration).toISOString();

    if (spec.id === "international") {
      if (job.retriedInternationalAt) {
        const retryElapsed = now - job.retriedInternationalAt;
        if (retryElapsed < spec.duration) {
          return {
            ...base(spec, "running"),
            startedAt: new Date(job.retriedInternationalAt).toISOString(),
          };
        }
        return {
          ...base(spec, "complete"),
          startedAt,
          finishedAt,
          resultSummary: summaries[spec.id],
        };
      }
      if (job.skippedInternational) {
        return {
          ...base(spec, "partial"),
          startedAt,
          finishedAt,
          resultSummary:
            "Skipped — this profile is marked as having partial international coverage.",
        };
      }
      if (elapsed < spec.offset) return base(spec, "queued");
      if (elapsed < spec.offset + spec.duration) return { ...base(spec, "running"), startedAt };
      return {
        ...base(spec, "failed"),
        startedAt,
        finishedAt,
        retryable: true,
        resultSummary:
          "International enrichment timed out after 2 attempts — cross-border coverage is incomplete.",
      };
    }

    // Later steps stay queued while the international failure is unresolved.
    if (isLater && unresolvedFailure && elapsed >= INTERNATIONAL.offset + INTERNATIONAL.duration) {
      return base(spec, "queued");
    }
    if (elapsed < offset) return base(spec, "queued");
    if (elapsed < offset + spec.duration) return { ...base(spec, "running"), startedAt };
    return {
      ...base(spec, "complete"),
      startedAt,
      finishedAt,
      resultSummary: summaries[spec.id],
    };
  });

  const state: ResearchJob["state"] = steps.some((s) => s.state === "failed")
    ? "needs-attention"
    : steps.every((s) => s.state === "complete" || s.state === "partial")
      ? "done"
      : "running";

  return { ...job, steps, state };
}

/**
 * A `not-checked` step counts as settled: the job is not waiting on it and never
 * will be. Leaving it out would park a finished live job at 75%.
 */
export function progressPct(job: ResearchJob): number {
  const settled = job.steps.filter(
    (s) => s.state === "complete" || s.state === "partial" || s.state === "not-checked",
  ).length;
  const running = job.steps.some((s) => s.state === "running") ? 0.5 : 0;
  return Math.min(100, Math.round(((settled + running) / SPEC.length) * 100));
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
