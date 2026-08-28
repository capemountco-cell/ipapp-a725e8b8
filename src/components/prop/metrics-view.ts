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
 *
 * A TYPE IS A FACT; THE TOTAL IS ARITHMETIC. `assets` used to lead and it was
 * the wrong card in the first slot: "Trademarks 2" says both how many rights
 * there are and WHAT KIND, while "Identifiable assets 2" says only how many
 * and is the sum of the two cards beside it. The derived number is the one
 * that can wait, so the total now opens the expanded tier instead of the lead
 * row — which is also what stops the redundancy rule below from having
 * anything left to fix.
 *
 * ORDER HERE IS NOT WHAT THE SCREEN RENDERS. `partitionMetrics` filters
 * `metricDefs` and a filter preserves the SOURCE order, so the run of cards a
 * reader sees is `metricDefs`' own — which is why the defs are written in the
 * order they are meant to appear, and why moving a card means moving its def.
 */
export const PRIMARY_KEYS = ["trademarks", "patents", "active", "pending"] as const;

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
      key: "assets",
      label: "Identifiable assets",
      value: m.identifiableAssets,
      /*
        THE CLAUSE APPEARS ONLY WHEN SOMETHING WAS COLLAPSED. At zero this read
        "Canonical rights after collapsing 0 duplicate source records" — a
        sentence reporting a non-event, on the ordinary case: most profiles
        deduplicate nothing at all.
      */
      hint: `Canonical rights${
        m.deduplicatedRecords > 0
          ? ` after collapsing ${String(m.deduplicatedRecords)} duplicate source record${m.deduplicatedRecords === 1 ? "" : "s"}`
          : ""
      }${sole ? ` · all ${sole}` : ""}`,
      filter: {},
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
 * 3. **Nothing is demoted out of the lead any more.** A rule used to drop
 *    `trademarks` or `patents` whenever one equalled `assets`, which was right
 *    while the total led the row. It is gone with the total — see
 *    `partitionMetrics`' own note for how it aged into the defect it was
 *    written to prevent.
 */
export function partitionMetrics(defs: MetricDef[]): {
  primary: MetricDef[];
  secondary: MetricDef[];
} {
  const keys = new Set<string>(PRIMARY_KEYS);
  if (defs.some((d) => d.key === "undetermined")) keys.add("undetermined");

  /*
    THE REDUNDANCY RULE IS GONE, BECAUSE THE CARD IT PROTECTED NO LONGER LEADS.
    It demoted `trademarks` or `patents` whenever one of them equalled
    `assets` — right while the total led the row, since "Identifiable assets
    53" beside "Trademarks 53" is one number drawn twice.

    It aged into the defect it was written to prevent. With the total moved to
    the expanded tier, the rule was still firing on the COMPONENT: a portfolio
    holding nothing but trademarks had its Trademarks card pulled out of the
    lead, leaving three, and the odd-set promotion below filled the hole with
    Pending — so the one card naming what the entity actually holds was the one
    card missing, on the row a reader looks at first. Measured on a real
    profile: 2 assets, 2 trademarks, and the lead read "Identifiable assets ·
    Patents · Active · Pending".

    Nothing replaces it pointing the other way. The total is already in the
    expanded tier, and the composition still travels on its hint ("all
    trademarks"), so the two never sit side by side to be read as one number
    twice.
  */
  let primary = defs.filter((d) => keys.has(d.key));
  let secondary = defs.filter((d) => !keys.has(d.key));

  /*
    AN ODD PRIMARY SET LEAVES A HOLE IN A TWO-COLUMN GRID, AND THE OLD FIX WAS
    TO STRETCH THE ORPHAN — the third card ran the full width and the row read
    as two sizes of metric rather than one set. The stretch is a patch on the
    symptom; completing the SET is the fix, and the promoted measure is a real
    one the reader would otherwise have to open "All measures" to see.

    The four lead keys are all unconditional, so this fires only when a
    non-zero `undetermined` is promoted alongside them — and what it reaches
    for is the first expanded measure, which is the total.
  */
  const promoted = primary.length % 2 === 1 ? secondary[0] : undefined;
  if (promoted) {
    primary = [...primary, promoted];
    secondary = secondary.filter((d) => d !== promoted);
  }

  return { primary, secondary };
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
export function conflictsOpenByDefault(_discrepancies: readonly Discrepancy[]): boolean {
  /*
   * Everything now opens closed, by product decision.
   *
   * This function used to open the panel for a `warning` discrepancy, on the
   * reasoning that folding away a real ownership conflict hides the one finding
   * this product exists to surface. That reasoning still holds for HIDING — but
   * folding is not hiding here, and the difference is `meta`: the closed header
   * carries "2 to review", so the conflict is announced on a shut panel and the
   * click reveals detail rather than existence.
   *
   * Kept as a function rather than deleted at the call sites. It is the single
   * place this decision is written down, and the next person to argue that a
   * conflict should spring open needs to find this comment.
   */
  return false;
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
export function coverageOpenByDefault(_coverage: readonly Discrepancy[]): boolean {
  // Closed, like everything else. The header counts what is inside —
  // "2 affecting totals" — so a reader still learns that the numbers above are
  // qualified without the panel unfolding itself on arrival.
  return false;
}

/**
 * Whether the ownership panel opens itself. It does not — see
 * `conflictsOpenByDefault` for why every panel now starts closed.
 */
export function ownershipOpenByDefault(_profile: IpProfile): boolean {
  // Closed. "5 recorded" on the header is the fact this used to open to show.
  return false;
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
