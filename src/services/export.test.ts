/**
 * An export leaves the app. Once it is a CSV on someone's desktop, the only
 * thing telling them whether a row is a real register record is the row itself,
 * so the origin column has to be right per record — not per build.
 */
import { describe, expect, it } from "vitest";
import type { IpAsset, Owner } from "@/domain/types";
import { DEMO_ORIGIN_NOTE, LIVE_ORIGIN_NOTE, assetsToCsv, originNote } from "./export";
import { fixtureProfile } from "./live/__fixtures__/profiles";

const owners: Owner[] = [
  { id: "own-a", name: "Veyra OpCo, LLC", normalizedKey: "veyra", aliases: [] },
];

const asset = (id: string, isDemo: boolean): IpAsset => ({
  id,
  entityId: "e",
  type: "patent",
  title: "A TITLE",
  status: "granted",
  statusBucket: "active",
  nativeStatuses: [],
  jurisdiction: "United States",
  recordedOwnerId: "own-a",
  assertedOwnerIds: ["own-a"],
  originalOwnerId: "own-a",
  authoritativeIdentifier: id,
  filingDate: "2021-05-04",
  filingYear: 2021,
  relatedAssetIds: [],
  confidence: "high",
  lastVerifiedAt: "2026-08-20T10:00:00.000Z",
  sourceRecordIds: ["r1"],
  assignmentIds: [],
  statusEvents: [],
  discrepancyIds: [],
  hasOwnershipConflict: false,
  isDemo,
});

describe("export origin", () => {
  it("labels each row by that row's own provenance", () => {
    expect(originNote(asset("a", true))).toBe(DEMO_ORIGIN_NOTE);
    expect(originNote(asset("b", false))).toBe(LIVE_ORIGIN_NOTE);
  });

  it("does not stamp live rows as demo data", () => {
    const csv = assetsToCsv([asset("live-1", false)], owners);
    expect(csv).toContain(LIVE_ORIGIN_NOTE);
    expect(csv).not.toContain("DEMO DATA");
  });

  it("keeps the demo warning on seeded rows", () => {
    const csv = assetsToCsv([asset("demo-1", true)], owners);
    expect(csv).toContain("DEMO DATA");
  });

  it("gives a mixed export one labelled row each", () => {
    const csv = assetsToCsv([asset("demo-1", true), asset("live-1", false)], owners);
    const rows = csv.trim().split("\n").slice(1);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain("DEMO DATA");
    expect(rows[1]).toContain("LIVE REGISTER DATA");
  });

  it("labels every row of a real profile as live register data", () => {
    const profile = fixtureProfile();
    const csv = assetsToCsv(profile.assets, profile.owners);
    const rows = csv.trim().split("\n").slice(1);

    expect(rows).toHaveLength(profile.assets.length);
    expect(rows.every((r) => r.includes("LIVE REGISTER DATA"))).toBe(true);
    expect(csv).not.toContain("DEMO DATA");
  });

  it("exports exactly the rows it is given, so totals reconcile", () => {
    const profile = fixtureProfile();
    const subset = profile.assets.slice(0, 2);
    expect(assetsToCsv(subset, profile.owners).trim().split("\n")).toHaveLength(subset.length + 1);
  });
});
