/**
 * What the profile screen shows first, and what it folds away.
 *
 * Pure and separate from the component for the same reason the register mappers
 * are separate from the requests: the rules here decide what a reader sees
 * first, and getting one wrong misreports a portfolio without breaking
 * anything. `metrics-view.test.ts` pins them.
 *
 * Nothing here computes a number. Every value is read off `profile.metrics`,
 * which `quantify.ts` derives from the same canonical asset list the asset
 * explorer filters — so a drill-down always reconciles with the card.
 */
import type { AssetFilters, Discrepancy, IpProfile } from "@/domain/types";

export interface MetricDef {
  key: string;
  label: string;
  value: number;
  suffix?: string;
  /** How the number is calculated — shown on the card, not hidden in a tooltip. */
  hint: string;
  filter?: Partial<AssetFilters>;
  /** No source was searched for this. The card shows a state, not a number. */
  notChecked?: boolean;
}

/**
 * The measures that lead.
 *
 * Eleven equal-weight cards made every number look equally important and so
 * made none of them readable. These four answer the two questions a reader
 * actually opens a profile with — what does this entity hold, and how much of
 * it is live — and the rest expand.
 */
export const PRIMARY_KEYS = ["assets", "trademarks", "patents", "active"] as const;

/**
 * The single asset type that accounts for the whole portfolio, if there is one.
 *
 * Common, and not a defect: an entity with only trademarks, or one researched
 * without a patent key, has every canonical asset in one type. Naming it here
 * is what lets the duplicate card fold without losing the composition.
 */
function soleType(profile: IpProfile): "trademarks" | "patents" | undefined {
  const m = profile.metrics;
  if (m.identifiableAssets === 0) return undefined;
  if (m.trademarks === m.identifiableAssets) return "trademarks";
  if (m.patents === m.identifiableAssets) return "patents";
  return undefined;
}

/** Every headline number, with the rule that produced it. */
export function metricDefs(profile: IpProfile): MetricDef[] {
  const m = profile.metrics;
  const unchecked = new Set(profile.uncheckedAssetTypes ?? []);
  const sole = soleType(profile);
  return [
    {
      key: "assets",
      label: "Identifiable assets",
      value: m.identifiableAssets,
      hint: `Canonical rights after collapsing ${m.deduplicatedRecords} duplicate source record${m.deduplicatedRecords === 1 ? "" : "s"}${sole ? ` · all ${sole}` : ""}`,
      filter: {},
    },
    {
      key: "trademarks",
      label: "Trademarks",
      value: m.trademarks,
      hint: unchecked.has("trademark")
        ? "No trademark register was searched — this is not a count of zero"
        : "Canonical trademark rights",
      filter: { type: "trademark" },
      notChecked: unchecked.has("trademark") && m.trademarks === 0,
    },
    {
      key: "patents",
      label: "Patents",
      value: m.patents,
      hint: unchecked.has("patent")
        ? "No patent register was searched — this is not a count of zero"
        : "Granted patents and published applications",
      filter: { type: "patent" },
      notChecked: unchecked.has("patent") && m.patents === 0,
    },
    {
      key: "active",
      label: "Active",
      value: m.active,
      hint: "Normalized status registered or granted",
      filter: { status: "active" },
    },
    {
      key: "pending",
      label: "Pending",
      value: m.pending,
      hint: "Under examination or allowed",
      filter: { status: "pending" },
    },
    {
      key: "inactive",
      label: "Inactive",
      value: m.inactive,
      hint: "Abandoned, cancelled or expired",
      filter: { status: "inactive" },
    },
    // Shown only when it happens. A permanent "0 undetermined" card would be
    // clutter; a non-zero one is a fact the reader needs.
    ...(m.undetermined > 0
      ? [
          {
            key: "undetermined",
            label: "Status undetermined",
            value: m.undetermined,
            hint: "Register status could not be resolved — not counted as inactive",
            filter: { status: "undetermined" as const },
          },
        ]
      : []),
    {
      key: "jurisdictions",
      label: "Jurisdictions",
      value: m.jurisdictions,
      hint: "Distinct normalized jurisdictions",
    },
    {
      key: "owners",
      label: "Recorded owners",
      value: m.recordedOwnerEntities,
      hint: "Distinct normalized current recorded owners",
    },
    {
      key: "assignments",
      label: "Assignment events",
      value: m.assignmentEvents,
      hint: "Distinct recorded conveyances",
      filter: { assignmentHistory: "with" },
    },
    {
      key: "clarity",
      label: "Ownership clarity",
      value: m.ownershipClarityPct,
      suffix: "%",
      hint: "Assets with one resolved recorded owner and no unresolved conflict",
    },
  ];
}

/**
 * Splits the measures into the tier that leads and the tier that expands.
 *
 * Two rules, both load-bearing:
 *
 * 1. **Every def lands in exactly one tier.** A number that falls out of both
 *    is gone from the screen with nothing saying so — the presentational
 *    equivalent of reporting an unsearched source as zero.
 * 2. **A non-zero `undetermined` is promoted.** A caveat has to travel with the
 *    number it qualifies. Showing "Active 12" above the fold while "Status
 *    undetermined 41" sits behind a click invites exactly the reading the
 *    status rules exist to prevent — that the other 41 are dead rights.
 *
 * 3. **A component equal to its own total is demoted.** "Identifiable assets
 *    53" beside "Trademarks 53" is one number drawn twice, and it cost a lead
 *    slot on the row a reader looks at first. The composition is not lost: the
 *    total's own hint says "all trademarks", and the card is still in the
 *    expanded tier. A card reading "Not checked" is never demoted this way —
 *    an unsearched source is the opposite of redundant.
 */
export function partitionMetrics(defs: MetricDef[]): {
  primary: MetricDef[];
  secondary: MetricDef[];
} {
  const keys = new Set<string>(PRIMARY_KEYS);
  if (defs.some((d) => d.key === "undetermined")) keys.add("undetermined");

  const total = defs.find((d) => d.key === "assets")?.value ?? 0;
  for (const key of ["trademarks", "patents"] as const) {
    const def = defs.find((d) => d.key === key);
    if (def && !def.notChecked && total > 0 && def.value === total) keys.delete(key);
  }

  return {
    primary: defs.filter((d) => keys.has(d.key)),
    secondary: defs.filter((d) => !keys.has(d.key)),
  };
}

/**
 * Whether the conflicts panel opens itself.
 *
 * Collapsing panels is what makes the profile readable on a phone, but it is
 * only safe while folding defers rather than hides. A `warning` discrepancy is
 * a real conflict — two registers asserting different owners for one right —
 * and it is the single finding this product exists to surface. Folding one away
 * to shorten the page would be the presentational version of reporting an
 * unsearched source as zero.
 *
 * Everything else in that panel is a coverage note: it matters, it is counted
 * on the closed header, and it can wait behind a click.
 */
export function conflictsOpenByDefault(discrepancies: readonly Discrepancy[]): boolean {
  return discrepancies.some((d) => d.severity === "warning");
}

/**
 * Coverage limits and source conflicts are different claims, and the domain
 * already models them as different `kind`s. Rendering them in one list under a
 * heading that says "conflicts" buries the more consequential half: a coverage
 * note does not say two registers disagree, it says a number on this screen is
 * a floor rather than a total.
 */
export function splitDiscrepancies(discrepancies: readonly Discrepancy[]): {
  coverage: Discrepancy[];
  conflicts: Discrepancy[];
} {
  return {
    coverage: discrepancies.filter((d) => d.kind === "coverage"),
    conflicts: discrepancies.filter((d) => d.kind !== "coverage"),
  };
}

/**
 * Whether the coverage panel opens itself.
 *
 * A `warning` here means a register was not searched at all, or the retrieval
 * was truncated — the totals above it describe less than the portfolio and the
 * reader cannot know that from the numbers. An `info` note qualifies a count
 * without changing what it counts, so it can sit folded behind its own count.
 */
export function coverageOpenByDefault(coverage: readonly Discrepancy[]): boolean {
  return coverage.some((d) => d.severity === "warning");
}

/**
 * Whether the ownership panel opens itself.
 *
 * "Ownership structure" is only a structure when there is more than one party
 * to it. One owner holding everything with no unresolved conflict and no
 * relationship hints is the "Recorded owners: 1" metric drawn as a single
 * full-width bar — it restates a number the reader already passed. Anything
 * else is the panel doing its job, and opens.
 */
export function ownershipOpenByDefault(profile: IpProfile): boolean {
  return (
    profile.owners.length > 1 ||
    profile.metrics.ownershipClarityPct < 100 ||
    profile.entity.relationships.length > 0
  );
}

/**
 * A ranked breakdown of one category is not a breakdown.
 *
 * A single-jurisdiction portfolio renders one bar at 100%, which carries no
 * information the "Jurisdictions" metric did not already give. The same holds
 * for any distribution reduced to one slice.
 */
export function isInformativeBreakdown(slices: readonly { count: number }[]): boolean {
  return slices.length > 1;
}
