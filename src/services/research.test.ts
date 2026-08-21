/**
 * The research activity stream is the one screen that describes prop's own
 * behaviour, so a wrong line there is a claim about what was searched — not a
 * cosmetic bug. Two rules hold it in place:
 *
 *   - a step that did not run is never reported as a zero result, and
 *   - every count shown is read off the profile, never invented.
 */
import { describe, expect, it } from "vitest";
import type { JobStepId, ResearchJob } from "@/domain/types";
import {
  fixturePatentRecords,
  fixtureProfile,
  fixtureTrademarkRecords,
} from "./live/__fixtures__/profiles";
import { hydrateJob, progressPct } from "./research";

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
    expect(step.detail).toMatch(/adapter is configured/i);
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

  it("reaches 100% when settled, despite the unchecked step", () => {
    expect(settled.state).toBe("done");
    expect(progressPct(settled)).toBe(100);
  });

  it("shows retrieval in flight while the request is pending", () => {
    const running = hydrateJob(job(), "running", undefined);
    expect(running.state).toBe("running");
    expect(stepById(running, "uspto-patents").state).toBe("running");
    // An unreachable source is settled from the start — never "pending".
    expect(stepById(running, "international").state).toBe("not-checked");
    expect(progressPct(running)).toBeLessThan(100);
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
