/**
 * The research activity stream is the one screen that describes prop's own
 * behaviour, so a wrong line there is a claim about what was searched — not a
 * cosmetic bug. These tests hold it to two rules:
 *
 *   - a step that did not run is never reported as a zero result, and
 *   - every count shown is read off the profile, never invented.
 */
import { describe, expect, it } from "vitest";
import type { IpProfile, JobStepId, ResearchJob } from "@/domain/types";
import { canonicalize } from "./canonicalize";
import { demoSource } from "./demo-source";
import searchFixture from "./live/__fixtures__/uspto-patent-search.json";
import type { OdpSearchResponse } from "./live/uspto-patents";
import { toSourceRecords } from "./live/uspto-patents";
import { normalizeOwnerName } from "./normalize";
import {
  computeMetrics,
  coverage,
  filingTrend,
  jurisdictionFootprint,
  ownerBreakdown,
  recentActivity,
  statusDistribution,
  typeDistribution,
} from "./quantify";
import {
  estimatedTotalMs,
  hydrateJob,
  hydrateLiveJob,
  progressPct,
  stepSummaries,
} from "./research";

const ENTITY = "usp:halcyon tech";
const RETRIEVED = "2026-08-20T10:00:00.000Z";

const job = (entityId: string): ResearchJob => ({
  id: "r-test",
  query: "Halcyon Tech",
  entityId,
  scope: "legal-entity",
  createdAt: RETRIEVED,
  startedAt: 0,
  steps: [],
  state: "running",
});

/**
 * A live profile assembled from the recorded USPTO fixture through the same
 * pure pipeline the server uses, so the summaries under test are checked
 * against real register data rather than a hand-written stand-in.
 */
function liveProfile(): IpProfile {
  const { records } = toSourceRecords(searchFixture as OdpSearchResponse, ENTITY, RETRIEVED);
  const owners = [...new Set(records.map((r) => normalizeOwnerName(r.nativeOwnerName)))].map(
    (key) => ({ id: `own-${key}`, name: key, normalizedKey: key, aliases: [] }),
  );
  const canonical = canonicalize({ sourceRecords: records, owners, assignments: [] });
  const assets = canonical.assets;

  return {
    entity: {
      id: ENTITY,
      displayName: "Halcyon Tech, Inc.",
      canonicalName: "Halcyon Tech, Inc.",
      entityType: "company",
      jurisdictionOfFormation: "United States",
      aliases: [],
      relationships: [],
      summary: "",
      ownerIds: owners.map((o) => o.id),
      memberEntityIds: [],
    },
    owners,
    assets,
    sourceRecords: records,
    assignments: [],
    families: [],
    registers: [],
    discrepancies: canonical.derivedDiscrepancies,
    metrics: computeMetrics(assets, {
      sourceRecords: records.length,
      deduplicatedRecords: canonical.deduplicatedRecords,
    }),
    filingTrend: filingTrend(assets),
    typeDistribution: typeDistribution(assets),
    statusDistribution: statusDistribution(assets),
    jurisdictionFootprint: jurisdictionFootprint(assets),
    ownerBreakdown: ownerBreakdown(assets, owners),
    recentActivity: recentActivity(assets, []),
    coverage: coverage(assets, []),
    lastCheckedAt: RETRIEVED,
    provenance: { demoRecords: 0, liveRecords: records.length, mode: "live" },
    isDemo: false,
  };
}

const stepById = (j: ResearchJob, id: JobStepId) => j.steps.find((s) => s.id === id)!;

describe("live research jobs", () => {
  const profile = liveProfile();
  const settled = hydrateLiveJob(job(ENTITY), "settled", profile);

  it("reports sources it cannot search as not-checked, never as zero", () => {
    for (const id of ["uspto-trademarks", "international"] as const) {
      const step = stepById(settled, id);
      expect(step.state).toBe("not-checked");
      // A result line here would read as a finding about the register.
      expect(step.resultSummary).toBeUndefined();
      expect(step.detail).not.toMatch(/\b0\b/);
    }
  });

  it("says why each unchecked source was not searched", () => {
    expect(stepById(settled, "uspto-trademarks").detail).toMatch(/no API/i);
    expect(stepById(settled, "international").detail).toMatch(/No live .*adapter is configured/i);
  });

  it("reports the real retrieved count, not a fabricated one", () => {
    expect(stepById(settled, "uspto-patents").resultSummary).toBe(
      `${profile.sourceRecords.length} patent application records retrieved`,
    );
    expect(stepById(settled, "quantify").resultSummary).toContain(
      `${profile.metrics.identifiableAssets} assets`,
    );
  });

  it("does not count coverage notes as discrepancies", () => {
    // Coverage notes state what was NOT checked; calling them "unresolved
    // discrepancies" would turn an honesty disclosure into an alarm.
    const withCoverage = hydrateLiveJob(job(ENTITY), "settled", {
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

  it("reaches 100% when settled, despite the unchecked steps", () => {
    expect(settled.state).toBe("done");
    expect(progressPct(settled)).toBe(100);
  });

  it("shows retrieval in flight while the request is pending", () => {
    const running = hydrateLiveJob(job(ENTITY), "running", undefined);
    expect(running.state).toBe("running");
    expect(stepById(running, "uspto-patents").state).toBe("running");
    // An unchecked source is settled from the start — it is never "pending".
    expect(stepById(running, "international").state).toBe("not-checked");
    expect(progressPct(running)).toBeLessThan(100);
  });

  it("states an empty result as an empty result, not as missing data", () => {
    const empty = hydrateLiveJob(job(ENTITY), "settled", null);
    expect(empty.state).toBe("done");
    expect(stepById(empty, "uspto-patents").resultSummary).toMatch(/No patent applications/);
    // No count may be claimed when there is no profile to read one from.
    expect(stepById(empty, "quantify").resultSummary).toBeUndefined();
  });

  it("surfaces a failed retrieval rather than reporting zero records", () => {
    const failed = hydrateLiveJob(job(ENTITY), "failed", undefined);
    expect(failed.state).toBe("needs-attention");
    expect(stepById(failed, "uspto-patents").state).toBe("failed");
    expect(stepById(failed, "uspto-patents").resultSummary).not.toMatch(/\b0\b/);
  });
});

describe("demo research jobs", () => {
  it("still runs the seeded timeline unchanged", async () => {
    const profile = (await demoSource.profile("veyra-opco"))!;
    const done = hydrateJob(
      { ...job("veyra-opco"), skippedInternational: true },
      estimatedTotalMs + 1,
      stepSummaries(profile),
    );

    expect(done.state).toBe("done");
    expect(progressPct(done)).toBe(100);
    expect(done.steps.some((s) => s.state === "not-checked")).toBe(false);
    // The seeded pipeline does search both, so a count is the honest line there.
    expect(stepById(done, "uspto-trademarks").resultSummary).toMatch(/trademark source records/);
  });
});
