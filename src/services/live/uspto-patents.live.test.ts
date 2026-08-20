/**
 * Live smoke test against the real USPTO Open Data Portal.
 *
 * SKIPPED unless `USPTO_ODP_API_KEY` is set, so `bun run test` stays offline,
 * deterministic and free. Run it deliberately when changing the adapter or when
 * USPTO changes their schema:
 *
 *   USPTO_ODP_API_KEY=... bunx vitest run src/services/live/uspto-patents.live.test.ts
 *
 * Assertions are about SHAPE and INVARIANTS, never about specific companies or
 * counts — the register changes daily, and a test that pins live values would
 * fail for reasons that are not defects.
 */
import { describe, expect, it } from "vitest";
import {
  fetchApplicantPortfolio,
  fetchAssignments,
  resolveApplicants,
} from "./uspto-patents.server";
import { canonicalize } from "../canonicalize";
import { computeMetrics } from "../quantify";
import { normalizeOwnerName } from "../normalize";
import { isLiveEntityId, liveEntityId } from "./uspto-patents";

const configured = !!process.env["USPTO_ODP_API_KEY"];
const RETRIEVED = "2026-08-20T10:00:00.000Z";

describe.skipIf(!configured)("USPTO live API", () => {
  it("resolves a query to real applicants", { timeout: 40_000 }, async () => {
    const groups = await resolveApplicants("Halcyon");

    expect(groups.length).toBeGreaterThan(0);
    for (const group of groups) {
      expect(group.key.trim()).not.toBe("");
      expect(group.displayName.trim()).not.toBe("");
      expect(group.applications).toBeGreaterThan(0);
      // The key must be derivable from the display name, or the profile lookup
      // that follows would query for something else entirely.
      expect(group.key).toBe(normalizeOwnerName(group.displayName));
      expect(isLiveEntityId(liveEntityId(group.displayName))).toBe(true);
    }

    // Distinct companies sharing a word must stay distinct.
    expect(new Set(groups.map((g) => g.key)).size).toBe(groups.length);
  });

  it("returns a real portfolio that survives the pipeline", { timeout: 40_000 }, async () => {
    const groups = await resolveApplicants("Halcyon Tech");
    expect(groups.length).toBeGreaterThan(0);

    const portfolio = await fetchApplicantPortfolio(
      liveEntityId(groups[0]!.displayName),
      RETRIEVED,
    );
    expect(portfolio.records.length).toBeGreaterThan(0);
    expect(portfolio.totalAvailable).toBeGreaterThanOrEqual(portfolio.records.length);

    for (const record of portfolio.records) {
      expect(record.isDemo).toBe(false);
      expect(record.assetType).toBe("patent");
      expect(record.applicationNumber).toBeTruthy();
      expect(record.filingDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      // No DEMO- identifier may ever appear on a live record.
      expect(record.applicationNumber).not.toMatch(/^DEMO-/);
    }

    const { assets, deduplicatedRecords } = canonicalize({
      sourceRecords: portfolio.records,
      owners: [],
      assignments: [],
    });

    const metrics = computeMetrics(assets, {
      sourceRecords: portfolio.records.length,
      deduplicatedRecords,
    });

    // The same reconciliation the seeded data must satisfy.
    expect(metrics.trademarks + metrics.patents).toBe(metrics.identifiableAssets);
    expect(metrics.active + metrics.pending + metrics.inactive + metrics.undetermined).toBe(
      metrics.identifiableAssets,
    );
    expect(metrics.identifiableAssets + metrics.deduplicatedRecords).toBe(metrics.sourceRecords);

    // A live status the normalizer does not recognise buckets as inactive and
    // would understate the portfolio, so treat any as a failure.
    const unknown = assets.filter((a) => a.status === "unknown");
    expect(
      unknown.map((a) => a.nativeStatuses.map((s) => s.value)).flat(),
      "unrecognised live status text — extend STATUS_RULES",
    ).toEqual([]);
  });

  it("retrieves recorded assignments for real applications", { timeout: 60_000 }, async () => {
    const groups = await resolveApplicants("Halcyon Tech");
    const portfolio = await fetchApplicantPortfolio(
      liveEntityId(groups[0]!.displayName),
      RETRIEVED,
    );

    const { assignments, checked } = await fetchAssignments(portfolio.records.slice(0, 5));
    expect(checked).toBeGreaterThan(0);

    // Not every application has a recorded conveyance; shape is what matters.
    for (const event of assignments) {
      expect(event.reelFrame).toBeTruthy();
      expect(event.assignorName.trim()).not.toBe("");
      expect(event.assigneeName.trim()).not.toBe("");
      expect(event.appliesToIdentifiers.length).toBeGreaterThan(0);
    }
    expect(new Set(assignments.map((a) => a.id)).size).toBe(assignments.length);
  });

  it("returns nothing for a query that matches no applicant", { timeout: 40_000 }, async () => {
    // Must be an empty result, not an error and not a fabricated candidate.
    expect(await resolveApplicants("zzzznotarealapplicantname")).toEqual([]);
  });
});
