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

/** Every headline number, with the rule that produced it. */
export function metricDefs(profile: IpProfile): MetricDef[] {
  const m = profile.metrics;
  const unchecked = new Set(profile.uncheckedAssetTypes ?? []);
  return [
    {
      key: "assets",
      label: "Identifiable assets",
      value: m.identifiableAssets,
      hint: `Canonical rights after collapsing ${m.deduplicatedRecords} duplicate source record${m.deduplicatedRecords === 1 ? "" : "s"}`,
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
 */
export function partitionMetrics(defs: MetricDef[]): {
  primary: MetricDef[];
  secondary: MetricDef[];
} {
  const keys = new Set<string>(PRIMARY_KEYS);
  if (defs.some((d) => d.key === "undetermined")) keys.add("undetermined");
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
