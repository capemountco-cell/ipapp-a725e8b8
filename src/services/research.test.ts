/**
 * The research activity stream is the one screen that describes prop's own
 * behaviour, so a wrong line there is a claim about what was searched — not a
 * cosmetic bug. Two rules hold it in place:
 *
 *   - a step that did not run is never reported as a zero result, and
 *   - every count shown is read off the profile, never invented.
 */
import { beforeAll, describe, expect, it } from "vitest";
import type { JobStepId, ResearchJob } from "@/domain/types";
import {
  fixturePatentRecords,
  fixtureProfile,
  fixtureTrademarkRecords,
} from "./live/__fixtures__/profiles";
import { createResearchJob, hydrateJob, jobCoverage, stepProgress } from "./research";
import { listJobs, putJob } from "./store";

const job = (): ResearchJob => ({
  id: "r-test",
  query: "Halcyon Tech",
  entityId: "usp:halcyon tech",
  scope: "legal-entity",
  createdAt: "2026-08-20T10:00:00.000Z",
  startedAt: 0,
  steps: [],
  state: "running",
});

const stepById = (j: ResearchJob, id: JobStepId) => j.steps.find((s) => s.id === id)!;

describe("research jobs", () => {
  const profile = fixtureProfile();
  const settled = hydrateJob(job(), "settled", profile);

  it("reports a source it cannot search as not-checked, never as zero", () => {
    const step = stepById(settled, "international");
    expect(step.state).toBe("not-checked");
    // A result line here would read as a finding about the register.
    expect(step.resultSummary).toBeUndefined();
    expect(step.detail).not.toMatch(/\b0\b/);
    /*
      NAMES THE REGISTERS AND SAYS THEY WERE NOT SEARCHED — which is the whole
      of what a reader needs. It used to assert the phrase "adapter is
      configured", pinning copy that described prop's own build to somebody
      reading their research; `scripts/operator-detail.test.ts` now forbids
      that, so this asserts the FACT the sentence has to carry instead of the
      words it happened to carry it in.
    */
    expect(step.detail).toMatch(/WIPO/);
    expect(step.detail).toMatch(/not searched/i);
  });

  it("reports trademarks as searched, because they are", () => {
    // This step used to be hard-coded "not checked". Leaving it that way after
    // the index went live would hide real records behind a coverage excuse.
    const step = stepById(settled, "uspto-trademarks");
    expect(step.state).toBe("complete");
    expect(step.resultSummary).toBe(
      `${fixtureTrademarkRecords.length} trademark records retrieved`,
    );
  });

  it("reports the real retrieved counts, not fabricated ones", () => {
    expect(stepById(settled, "uspto-patents").resultSummary).toBe(
      `${fixturePatentRecords.length} patent application records retrieved`,
    );
    expect(stepById(settled, "quantify").resultSummary).toContain(
      `${profile.metrics.identifiableAssets} assets`,
    );
  });

  it("does not count coverage notes as discrepancies", () => {
    // Coverage notes state what was NOT checked; calling them "unresolved
    // discrepancies" would turn an honesty disclosure into an alarm.
    const withCoverage = hydrateJob(job(), "settled", {
      ...profile,
      discrepancies: [
        {
          id: "live-coverage-trademarks",
          kind: "coverage",
          severity: "warning",
          summary: "Trademarks were not searched",
          detail: "",
          assetIds: [],
        },
      ],
    });
    expect(stepById(withCoverage, "reconcile").resultSummary).toBe("No source discrepancies found");
  });

  /*
    THE BUG THIS REPLACED. `stepProgress` counts a `not-checked` step as
    settled — correctly, since the job will never wait on it again — so a
    finished job was 8 of 8 and the panel printed 100%. `international` is
    ALWAYS not-checked, so EVERY completed job in prop claimed 100% having never
    searched a whole family of registers.

    `stepProgress` keeps its meaning; the headline stopped using it.
  */
  it("counts an unchecked step as settled, which is why it cannot be the headline", () => {
    expect(settled.state).toBe("done");
    expect(stepProgress(settled)).toEqual({ settled: 8, total: 8 });
    expect(stepById(settled, "international").state).toBe("not-checked");
  });

  it("splits a finished job into what ran and what was never checked", () => {
    const coverage = jobCoverage(settled);
    expect(coverage.notChecked).toBeGreaterThan(0);
    // The split reconciles exactly, like every other headline number in prop —
    // a reader can count the markers in the list underneath against it.
    expect(coverage.ran + coverage.notChecked + coverage.failed).toBe(coverage.total);
    // Never a bare count: the reason is what makes the gap actionable.
    expect(coverage.notCheckedReasons).toHaveLength(coverage.notChecked);
    expect(coverage.notCheckedReasons.join(" ")).toMatch(/WIPO|EUIPO|UKIPO/);
  });

  it("never counts an unchecked source as one that ran", () => {
    const coverage = jobCoverage(settled);
    const notChecked = settled.steps.filter((s) => s.state === "not-checked").length;
    expect(coverage.ran).toBe(coverage.total - notChecked - coverage.failed);
    expect(coverage.ran).toBeLessThan(coverage.total);
  });

  it("shows retrieval in flight while the request is pending", () => {
    const running = hydrateJob(job(), "running", undefined);
    expect(running.state).toBe("running");
    expect(stepById(running, "uspto-patents").state).toBe("running");
    // An unreachable source is settled from the start — never "pending".
    expect(stepById(running, "international").state).toBe("not-checked");
    expect(stepProgress(running).settled).toBeLessThan(stepProgress(running).total);
  });

  it("states an empty result as an empty result, not as missing data", () => {
    const empty = hydrateJob(job(), "settled", null);
    expect(empty.state).toBe("done");
    expect(stepById(empty, "uspto-patents").resultSummary).toMatch(/No records are registered/);
    // No count may be claimed when there is no profile to read one from.
    expect(stepById(empty, "quantify").resultSummary).toBeUndefined();
  });

  it("surfaces a failed retrieval rather than reporting zero records", () => {
    const failed = hydrateJob(job(), "failed", undefined);
    expect(failed.state).toBe("needs-attention");
    expect(stepById(failed, "uspto-patents").state).toBe("failed");
    expect(stepById(failed, "uspto-patents").resultSummary).not.toMatch(/\b0\b/);
  });

  it("pluralises a single record correctly", () => {
    const one = hydrateJob(job(), "settled", fixtureProfile(fixturePatentRecords.slice(0, 1), []));
    expect(stepById(one, "uspto-patents").resultSummary).toBe(
      "1 patent application record retrieved",
    );
  });
});

/**
 * Opening research twice on one entity.
 *
 * `store.ts` is the localStorage boundary and this is the one behaviour that
 * cannot be checked without crossing it, so the test supplies the smallest
 * `window` that boundary looks for. Everything else in this file stays pure.
 */
describe("createResearchJob", () => {
  beforeAll(() => {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        localStorage: {
          getItem: (key: string) => store.get(key) ?? null,
          setItem: (key: string, value: string) => void store.set(key, value),
        },
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => true,
      },
    });
  });

  it("REUSES the job already open on an entity rather than duplicating it", () => {
    /*
      The defect this exists for. Every call minted a fresh random id and
      `putJob` de-duplicates on that id, so nothing collapsed them: researching
      one company twice left two cards identical in every particular — same
      name, same timestamp, same destination — and clearing one did nothing
      about the other.
    */
    const first = createResearchJob("Pixate", "usp:pixate-inc", "legal-entity", "Pixate, Inc.");
    const again = createResearchJob("Pixate", "usp:pixate-inc", "legal-entity", "Pixate, Inc.");

    expect(again.id).toBe(first.id);
    expect(listJobs().filter((j) => j.entityId === "usp:pixate-inc")).toHaveLength(1);
  });

  it("keeps the original age, because that is the staleness the card reports", () => {
    // Re-searching does not make the task newer. It is the same task, still
    // not done, and "unfinished for 15 hours" is the fact a reader acts on.
    const first = createResearchJob("Veyra", "usp:veyra", "legal-entity", "Veyra Ltd");
    const again = createResearchJob("Veyra", "usp:veyra", "legal-entity", "Veyra Ltd");

    expect(again.createdAt).toBe(first.createdAt);
  });

  it("keeps two DIFFERENT companies apart, even from the same typed word", () => {
    /*
      "Pixate" reaches about twenty companies whose records match the string.
      Collapsing on the query rather than the entity would merge unrelated
      businesses, which § Domain invariant 8 forbids outright.
    */
    const inc = createResearchJob("Pixate", "usp:pixate-a", "legal-entity", "Pixate, Inc.");
    const systems = createResearchJob("Pixate", "usp:pixate-b", "legal-entity", "Pixatel Systems");

    expect(systems.id).not.toBe(inc.id);
    expect(systems.displayName).toBe("Pixatel Systems");
  });

  it("does not reuse a FINISHED job, because that one is history", () => {
    // Having researched an entity last week is no reason to refuse now.
    const done = createResearchJob("Halcyon", "usp:halcyon", "legal-entity", "Halcyon Tech");
    putJob({ ...done, state: "done" });

    const fresh = createResearchJob("Halcyon", "usp:halcyon", "legal-entity", "Halcyon Tech");
    expect(fresh.id).not.toBe(done.id);
  });

  it("records who was reached, not only what was typed", () => {
    const job = createResearchJob("buc-ees.com", "usp:bucees", "legal-entity", "Buc-ee's, Ltd.");
    expect(job.query).toBe("buc-ees.com");
    expect(job.displayName).toBe("Buc-ee's, Ltd.");
  });
});
