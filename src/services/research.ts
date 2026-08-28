/**
 * Research job engine.
 *
 * Every job runs against live registers, so there is no timeline to simulate.
 * Steps are derived from the real request lifecycle — in flight, returned, or
 * errored — and each result line is a count read off the profile the job
 * produced. Nothing here can claim a number the profile contradicts.
 */
import type { IpProfile, JobStepId, JobStepState, ResearchJob, ResearchStep } from "@/domain/types";
import { listJobs, putJob } from "./store";

interface StepSpec {
  id: JobStepId;
  label: string;
  detail: string;
}

const SPEC: StepSpec[] = [
  {
    id: "resolve-owner",
    label: "Resolving entity aliases",
    detail: "Collapsing owner-name spellings recorded across the registers",
  },
  {
    id: "uspto-trademarks",
    label: "Searching trademark records",
    detail: "Querying the USPTO trademark register for every matched owner string",
  },
  {
    id: "uspto-patents",
    label: "Searching patent records",
    detail: "Querying granted patents and published applications",
  },
  {
    id: "assignments",
    label: "Reviewing recorded assignments",
    detail: "Reading assignment reels for chain-of-title changes",
  },
  {
    id: "international",
    label: "Checking international records",
    detail: "WIPO and UKIPO enrichment for cross-border counterparts",
  },
  {
    id: "normalize",
    label: "Normalizing recorded owner names",
    detail: "Collapsing owner-string and status variants onto canonical values",
  },
  {
    id: "reconcile",
    label: "Checking source discrepancies",
    detail: "Comparing what each register asserts about the same right",
  },
  {
    id: "quantify",
    label: "Calculating portfolio metrics",
    detail: "Deriving asset, owner, jurisdiction and clarity totals",
  },
];

const base = (spec: StepSpec, state: JobStepState): ResearchStep => ({
  id: spec.id,
  label: spec.label,
  detail: spec.detail,
  state,
});

/**
 * Opens research on an entity, or RETURNS THE ONE ALREADY OPEN ON IT.
 *
 * TWO UNFINISHED JOBS ON THE SAME ENTITY ARE ONE JOB. Every call used to mint a
 * fresh random id, and `putJob` de-duplicates on that id, so nothing ever
 * collapsed them: researching Pixate, going back, and researching Pixate again
 * left two cards that were identical in every particular — same name, same
 * timestamp, same destination — and clearing one did nothing about the other.
 *
 * A job is a POINTER, not data: the profile behind it is re-retrieved whenever
 * it is opened, so there is no sense in which a second pointer at the same
 * entity holds anything the first does not. Resuming is the same act as
 * starting again.
 *
 * `createdAt` is deliberately NOT refreshed on reuse. It is what the card
 * reports as "unfinished for 15 hours", and that staleness is the fact a reader
 * is acting on — re-searching does not make the task newer, it is the same task
 * still not done.
 *
 * Scoped to jobs that are not `done`, because a FINISHED job is history. Having
 * researched an entity last week is no reason to refuse to research it now.
 */
export function createResearchJob(
  query: string,
  entityId: string,
  scope: ResearchJob["scope"],
  displayName?: string,
): ResearchJob {
  const open = listJobs().find(
    (job) => job.state !== "done" && job.entityId === entityId && job.scope === scope,
  );
  if (open) {
    // The label may have been missing or may have improved since — the id, the
    // steps and the age are what must survive.
    return displayName && displayName !== open.displayName
      ? putJob({ ...open, displayName })
      : open;
  }

  const now = Date.now();
  return putJob({
    id: `r-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    query,
    displayName,
    entityId,
    scope,
    createdAt: new Date(now).toISOString(),
    startedAt: now,
    steps: [],
    state: "running",
  });
}

/**
 * Steps prop cannot perform at all, with the reason stated.
 *
 * Only genuinely unreachable sources belong here. A step listed here renders as
 * `Not checked`, which tells the reader that the absence of records says
 * nothing about the register — the opposite of a zero result.
 */
const UNAVAILABLE: Partial<Record<JobStepId, string>> = {
  /*
    NAMED AS A COVERAGE GAP, NOT AS A SETTING. This said "no live WIPO, EUIPO or
    UKIPO adapter is configured", which describes Bird's own build to somebody
    reading their research — § What a reader is never told. What survives is the
    half that is theirs: those registers were not searched, so an absence there
    is a gap rather than a finding.

    AND EUIPO CAME OFF THE LIST, BECAUSE IT STOPPED BEING TRUE. The EU adapter
    is implemented and on screen — § EUIPO, the EU register — so a reader was
    being told Bird cannot see a register it reads and reports beside the US
    one. This step is a research JOB, which does not run it, and that is
    exactly why the sentence must name only what genuinely went unsearched
    rather than every register that is not USPTO. The same line was corrected
    once already for describing the build; a list of names goes stale the same
    way a setting does.
  */
  international:
    "WIPO and UKIPO are not searched, so cross-border counterparts were not retrieved.",
};

/** Real per-step results, read off the profile the job produced. */
function stepSummaries(profile: IpProfile): Partial<Record<JobStepId, string>> {
  const { assets, metrics, sourceRecords, assignments, discrepancies, owners } = profile;
  const marks = sourceRecords.filter((r) => r.assetType === "trademark").length;
  const patents = sourceRecords.filter((r) => r.assetType === "patent").length;
  // Coverage notes state what was NOT checked; counting them as discrepancies
  // would turn an honesty disclosure into an alarm.
  const conflicts = discrepancies.filter((d) => d.kind !== "coverage");

  const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

  return {
    "resolve-owner": `${plural(owners.length, "owner spelling")} in the registers collapsed onto one recorded owner`,
    "uspto-trademarks": `${plural(marks, "trademark record")} retrieved`,
    "uspto-patents": `${plural(patents, "patent application record")} retrieved`,
    assignments: `${plural(assignments.length, "recorded assignment")} matched to these records`,
    normalize: `${sourceRecords.length} source records normalized into ${plural(assets.length, "canonical asset")} (${plural(metrics.deduplicatedRecords, "duplicate")} collapsed)`,
    reconcile: conflicts.length
      ? `${conflicts.length} unresolved discrepanc${conflicts.length === 1 ? "y" : "ies"} recorded`
      : "No source discrepancies found",
    quantify: `${plural(metrics.identifiableAssets, "asset")} · ${plural(metrics.jurisdictions, "jurisdiction")} · ${metrics.ownershipClarityPct}% ownership clarity`,
  };
}

export type JobPhase = "running" | "settled" | "failed";

/**
 * Derives steps from the real request lifecycle rather than a clock. Pure, so
 * it is safe to call on render.
 */
export function hydrateJob(
  job: ResearchJob,
  phase: JobPhase,
  profile: IpProfile | null | undefined,
): ResearchJob {
  const summaries = profile ? stepSummaries(profile) : {};
  const finishedAt = profile?.lastCheckedAt;
  // A settled retrieval that produced nothing is a real answer, not a failure —
  // but it must say so, or the steps read as complete with results missing.
  const empty = phase === "settled" && !profile;

  const steps: ResearchStep[] = SPEC.map((spec) => {
    const unavailable = UNAVAILABLE[spec.id];
    if (unavailable) {
      return { id: spec.id, label: spec.label, detail: unavailable, state: "not-checked" };
    }

    if (phase === "failed") {
      return {
        ...base(spec, "failed"),
        resultSummary: "The register did not return a usable response for this step.",
      };
    }
    if (phase === "running") return base(spec, "running");
    if (empty) {
      return {
        ...base(spec, "complete"),
        resultSummary:
          spec.id === "uspto-patents" || spec.id === "uspto-trademarks"
            ? "No records are registered to this owner name."
            : undefined,
      };
    }
    return { ...base(spec, "complete"), finishedAt, resultSummary: summaries[spec.id] };
  });

  const state: ResearchJob["state"] =
    phase === "failed" ? "needs-attention" : phase === "running" ? "running" : "done";

  return { ...job, steps, state };
}

/**
 * Steps that will not change again, and the total.
 *
 * A `not-checked` step counts as settled: the job is not waiting on it and
 * never will be. Leaving it out would park a finished job below 100%.
 *
 * This is the honest measure of a running job, and it is a coarse one. The
 * retrieval is a single server request that reports no milestones, so while it
 * is in flight every step it covers is `running` at once — the count moves from
 * "1 of 8" to "8 of 8" with nothing in between. That is why the progress bar is
 * indeterminate until the request resolves: there is no intermediate figure to
 * show, and a percentage that drifted upward on a timer would be invented.
 */
export function stepProgress(job: ResearchJob): { settled: number; total: number } {
  const settled = job.steps.filter(
    (s) => s.state === "complete" || s.state === "partial" || s.state === "not-checked",
  ).length;
  return { settled, total: SPEC.length };
}

/**
 * WHAT A FINISHED JOB ACTUALLY COVERED — and why this is not `stepProgress`.
 *
 * `settled` answers "is the job still waiting?", which is the right question
 * WHILE it runs and the wrong one once it has stopped. A `not-checked` step is
 * settled — it is never going to change — so a finished job always reported
 * `8 of 8` and `100%`. That is not a rounding problem: `international` is
 * ALWAYS not-checked, because no WIPO, EUIPO or UKIPO adapter is configured, so
 * EVERY completed job in prop claimed 100% having never searched a whole family
 * of registers. With no patent credential it claimed 100% having searched six.
 *
 * That is § Live sources rule 6 broken by the summary sitting on top of the
 * steps that state it correctly — each one carries its own "Not checked" chip
 * and its own reason, and the headline above them erased the distinction.
 *
 * So a resolved job is reported as a SPLIT rather than a percentage. `ran` and
 * `notChecked` and `failed` sum to `total` exactly, which makes the sentence
 * countable against the list underneath — the same reconciliation rule every
 * other headline number in prop follows. A percentage cannot be made honest
 * here by adjusting what it counts: any single figure has to fold "we searched
 * it" and "we could not" into one number, and that is the fold that misleads.
 */
export interface JobCoverage {
  /** Steps that produced a real answer, complete or partial. */
  ran: number;
  /** Steps that did not run at all. Never a zero result — an absent one. */
  notChecked: number;
  failed: number;
  total: number;
  /** The reasons, in step order, for anything not checked. */
  notCheckedReasons: string[];
}

export function jobCoverage(job: ResearchJob): JobCoverage {
  const count = (...states: JobStepState[]) =>
    job.steps.filter((s) => states.includes(s.state)).length;
  return {
    ran: count("complete", "partial"),
    notChecked: count("not-checked"),
    failed: count("failed"),
    total: SPEC.length,
    notCheckedReasons: job.steps
      .filter((s) => s.state === "not-checked")
      .map((s) => s.resultSummary ?? s.detail),
  };
}
