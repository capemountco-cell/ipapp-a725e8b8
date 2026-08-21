/**
 * The profile used to show eleven equal-weight metric cards, which made every
 * number look equally important and so made none of them readable. Splitting
 * them into a tier that leads and a tier that expands is a presentational
 * change, but it can misreport a portfolio in two specific ways, and both are
 * pinned here.
 *
 * The first is a number that falls out of both tiers: gone from the screen with
 * nothing saying so, which is the presentational equivalent of reporting an
 * unsearched source as zero.
 *
 * The second is subtler and matters more. `undetermined` exists because a
 * register status prop could not resolve must never be bucketed as dead. If
 * "Active 12" leads while "Status undetermined 41" waits behind a click, the
 * screen has re-created the reading the bucket was invented to prevent — that
 * the other 41 are expired rights.
 */
import { describe, expect, it } from "vitest";
import type { Discrepancy, IpProfile, Metrics } from "@/domain/types";
import { fixtureProfile } from "@/services/live/__fixtures__/profiles";
import {
  PRIMARY_KEYS,
  conflictsOpenByDefault,
  coverageOpenByDefault,
  isInformativeBreakdown,
  metricDefs,
  ownershipOpenByDefault,
  partitionMetrics,
  splitDiscrepancies,
} from "./metrics-view";

/** A profile is only ever read for `metrics` and `uncheckedAssetTypes` here. */
const withMetrics = (patch: Partial<Metrics>): IpProfile => {
  const base = fixtureProfile();
  return { ...base, metrics: { ...base.metrics, ...patch } };
};

describe("metricDefs", () => {
  it("reads every value off profile.metrics, never a hard-coded number", () => {
    const profile = withMetrics({ identifiableAssets: 4242, trademarks: 17, patents: 9 });
    const byKey = new Map(metricDefs(profile).map((d) => [d.key, d.value]));

    expect(byKey.get("assets")).toBe(4242);
    expect(byKey.get("trademarks")).toBe(17);
    expect(byKey.get("patents")).toBe(9);
  });

  it("omits the undetermined card entirely when nothing is undetermined", () => {
    // A permanent "0 undetermined" is clutter; a non-zero one is a fact.
    const defs = metricDefs(withMetrics({ undetermined: 0 }));
    expect(defs.map((d) => d.key)).not.toContain("undetermined");
  });

  it("says 'not checked' rather than zero for an unsearched source", () => {
    const base = withMetrics({ patents: 0 });
    const profile: IpProfile = { ...base, uncheckedAssetTypes: ["patent"] };
    const patents = metricDefs(profile).find((d) => d.key === "patents");

    expect(patents?.notChecked).toBe(true);
    expect(patents?.hint).toMatch(/not a count of zero/i);
  });

  it("does not mark a real zero as unchecked", () => {
    // With a working search, a zero is a real zero and is shown as one.
    const patents = metricDefs(withMetrics({ patents: 0 })).find((d) => d.key === "patents");
    expect(patents?.notChecked).toBeFalsy();
  });
});

describe("partitionMetrics", () => {
  it("places every measure in exactly one tier, losing none", () => {
    for (const undetermined of [0, 41]) {
      const defs = metricDefs(withMetrics({ undetermined }));
      const { primary, secondary } = partitionMetrics(defs);
      const shown = [...primary, ...secondary].map((d) => d.key);

      expect(shown.slice().sort(), `undetermined=${undetermined}`).toEqual(
        defs.map((d) => d.key).sort(),
      );
      expect(new Set(shown).size, "a measure appears in both tiers").toBe(shown.length);
    }
  });

  it("leads with the four headline measures", () => {
    const { primary } = partitionMetrics(metricDefs(withMetrics({ undetermined: 0 })));
    expect(primary.map((d) => d.key)).toEqual([...PRIMARY_KEYS]);
  });

  it("promotes a non-zero undetermined count so it can never trail Active", () => {
    const { primary, secondary } = partitionMetrics(metricDefs(withMetrics({ undetermined: 41 })));

    expect(primary.map((d) => d.key)).toContain("undetermined");
    expect(secondary.map((d) => d.key)).not.toContain("undetermined");
  });

  it("keeps Active and undetermined in the same tier, always", () => {
    // The pairing is the point: whichever tier the reader is looking at, the
    // qualifier is in front of them alongside the number it qualifies.
    for (const undetermined of [0, 1, 41]) {
      const { primary } = partitionMetrics(metricDefs(withMetrics({ undetermined })));
      const keys = primary.map((d) => d.key);

      expect(keys, `undetermined=${undetermined}`).toContain("active");
      if (undetermined > 0) expect(keys).toContain("undetermined");
    }
  });

  it("demotes a component that equals its own total", () => {
    // "Identifiable assets 53" beside "Trademarks 53" is one number drawn
    // twice, and it cost a lead slot on the row a reader looks at first.
    const defs = metricDefs(withMetrics({ identifiableAssets: 53, trademarks: 53, patents: 0 }));
    const { primary, secondary } = partitionMetrics(defs);

    expect(primary.map((d) => d.key)).not.toContain("trademarks");
    expect(secondary.map((d) => d.key)).toContain("trademarks");
    expect(primary.map((d) => d.key)).toContain("assets");
  });

  it("keeps the composition on screen when it folds the card that carried it", () => {
    // Demoting the card must not lose the fact that every asset is one type.
    const assets = metricDefs(withMetrics({ identifiableAssets: 53, trademarks: 53 })).find(
      (d) => d.key === "assets",
    );
    expect(assets?.hint).toMatch(/all trademarks/);
  });

  it("keeps both type cards when the portfolio is actually mixed", () => {
    const defs = metricDefs(withMetrics({ identifiableAssets: 39, trademarks: 24, patents: 15 }));
    const { primary } = partitionMetrics(defs);

    expect(primary.map((d) => d.key)).toEqual([...PRIMARY_KEYS]);
    expect(defs.find((d) => d.key === "assets")?.hint).not.toMatch(/all /);
  });

  it("never demotes an unchecked source, however the numbers line up", () => {
    // With no patent key, patents is `Not checked` and trademarks equals the
    // total — so the redundancy rule fires on trademarks. It must not fire on
    // the card reporting a source that was never searched: an unsearched
    // register is the opposite of a restated number.
    const base = withMetrics({ identifiableAssets: 53, trademarks: 53, patents: 0 });
    const { primary } = partitionMetrics(metricDefs({ ...base, uncheckedAssetTypes: ["patent"] }));

    expect(primary.map((d) => d.key)).toContain("patents");
    expect(primary.find((d) => d.key === "patents")?.notChecked).toBe(true);
  });

  it("leaves an empty portfolio's cards alone", () => {
    // Every count is zero, so every component trivially equals the total.
    // Folding on that would empty the lead row of a profile that has nothing
    // else to say for itself.
    const { primary } = partitionMetrics(
      metricDefs(withMetrics({ identifiableAssets: 0, trademarks: 0, patents: 0 })),
    );
    expect(primary.map((d) => d.key)).toEqual([...PRIMARY_KEYS]);
  });

  it("keeps every drillable measure drillable in either tier", () => {
    // Demoting a card must not quietly drop its filter — the promise is that
    // every headline number opens the records behind it.
    const defs = metricDefs(withMetrics({ undetermined: 3 }));
    const { primary, secondary } = partitionMetrics(defs);
    const filters = new Map([...primary, ...secondary].map((d) => [d.key, d.filter]));

    for (const def of defs) {
      expect(filters.get(def.key)).toEqual(def.filter);
    }
  });
});

describe("conflictsOpenByDefault", () => {
  const d = (severity: "info" | "warning"): Discrepancy => ({
    id: `d-${severity}`,
    kind: severity === "warning" ? "ownership" : "coverage",
    severity,
    summary: "s",
    detail: "d",
    assetIds: [],
  });

  it("opens itself for a real ownership conflict", () => {
    // The one finding this product exists to surface. Folding it away to
    // shorten the page is the presentational version of reporting an
    // unsearched source as zero.
    expect(conflictsOpenByDefault([d("warning")])).toBe(true);
    expect(conflictsOpenByDefault([d("info"), d("warning")])).toBe(true);
  });

  it("stays folded when there are only coverage notes", () => {
    // They matter and are counted on the closed header, but they can wait.
    expect(conflictsOpenByDefault([d("info"), d("info")])).toBe(false);
  });

  it("stays folded when there is nothing at all", () => {
    expect(conflictsOpenByDefault([])).toBe(false);
  });

  it("keys off severity, never off the count", () => {
    // A hundred coverage notes are still not a conflict; one conflict is.
    const many = Array.from({ length: 100 }, () => d("info"));
    expect(conflictsOpenByDefault(many)).toBe(false);
    expect(conflictsOpenByDefault([...many, d("warning")])).toBe(true);
  });
});

describe("splitDiscrepancies", () => {
  const mk = (kind: Discrepancy["kind"]): Discrepancy => ({
    id: `d-${kind}`,
    kind,
    severity: "info",
    summary: "s",
    detail: "d",
    assetIds: [],
  });

  it("separates coverage limits from source conflicts", () => {
    // They are different claims. A coverage note says a number here is a floor;
    // a conflict says two registers contradict each other about the entity.
    const { coverage, conflicts } = splitDiscrepancies([
      mk("coverage"),
      mk("ownership"),
      mk("status"),
      mk("alias"),
    ]);

    expect(coverage.map((d) => d.kind)).toEqual(["coverage"]);
    expect(conflicts.map((d) => d.kind)).toEqual(["ownership", "status", "alias"]);
  });

  it("loses nothing in the split", () => {
    const all = [mk("coverage"), mk("coverage"), mk("ownership")];
    const { coverage, conflicts } = splitDiscrepancies(all);
    expect(coverage.length + conflicts.length).toBe(all.length);
  });
});

describe("coverageOpenByDefault", () => {
  const mk = (severity: "info" | "warning"): Discrepancy => ({
    id: `c-${severity}`,
    kind: "coverage",
    severity,
    summary: "s",
    detail: "d",
    assetIds: [],
  });

  it("opens when a register was not searched or the retrieval was truncated", () => {
    // Those are the `warning` cases, and they mean the totals above describe
    // less than the portfolio — which the numbers themselves cannot say.
    expect(coverageOpenByDefault([mk("warning")])).toBe(true);
    expect(coverageOpenByDefault([mk("info"), mk("warning")])).toBe(true);
  });

  it("stays folded for qualifiers that do not change what was counted", () => {
    expect(coverageOpenByDefault([mk("info"), mk("info")])).toBe(false);
    expect(coverageOpenByDefault([])).toBe(false);
  });
});

describe("ownershipOpenByDefault", () => {
  const withOwners = (count: number, clarityPct: number, relationships = 0): IpProfile => {
    const base = fixtureProfile();
    return {
      ...base,
      owners: Array.from({ length: count }, (_, i) => ({
        ...base.owners[0]!,
        id: `o-${i}`,
        name: `Owner ${i}`,
      })),
      entity: {
        ...base.entity,
        relationships: Array.from({ length: relationships }, () => ({
          relatedName: "Other Co",
          kind: "affiliate" as const,
          note: "n",
          certainty: "inferred" as const,
        })),
      },
      metrics: { ...base.metrics, ownershipClarityPct: clarityPct },
    };
  };

  it("folds when one owner holds everything cleanly", () => {
    // That is the "Recorded owners: 1" metric drawn as a single full-width bar.
    expect(ownershipOpenByDefault(withOwners(1, 100))).toBe(false);
  });

  it("opens as soon as there is more than one party", () => {
    expect(ownershipOpenByDefault(withOwners(2, 100))).toBe(true);
  });

  it("opens when clarity is short of 100%, even with one owner", () => {
    // Sub-100% clarity means at least one asset has an unresolved conflict or
    // no resolved owner — the panel is the place that shows it.
    expect(ownershipOpenByDefault(withOwners(1, 97))).toBe(true);
  });

  it("opens when there are relationship hints to show", () => {
    expect(ownershipOpenByDefault(withOwners(1, 100, 1))).toBe(true);
  });
});

describe("isInformativeBreakdown", () => {
  it("rejects a single-category breakdown", () => {
    // One bar at 100% restates the count above it and says nothing else.
    expect(isInformativeBreakdown([{ count: 39 }])).toBe(false);
    expect(isInformativeBreakdown([])).toBe(false);
  });

  it("accepts a breakdown with something to compare", () => {
    expect(isInformativeBreakdown([{ count: 24 }, { count: 15 }])).toBe(true);
  });
});
