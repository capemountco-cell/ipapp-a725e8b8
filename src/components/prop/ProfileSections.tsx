import { Link } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { AssetFilters, Discrepancy, DistributionSlice, IpProfile } from "@/domain/types";
import { cn } from "@/lib/utils";
import { StatusBar, statusCountsOf } from "./StatusBar";
import type { MetricDef } from "./metrics-view";
import {
  conflictsOpenByDefault,
  isInformativeBreakdown,
  metricDefs,
  ownershipOpenByDefault,
  partitionMetrics,
  splitDiscrepancies,
} from "./metrics-view";
import { CollapsiblePanel, Panel, SectionHeading } from "./primitives";

function MetricCard({
  metric,
  onDrill,
  size,
}: {
  metric: MetricDef;
  onDrill?: ((filter: Partial<AssetFilters>) => void) | undefined;
  size: "lead" | "compact";
}) {
  // An unchecked source has no records to drill into, and a zero there is not a
  // number the user should be invited to reconcile.
  const clickable = !!metric.filter && !!onDrill && !metric.notChecked;
  const Wrapper = clickable ? "button" : "div";

  return (
    <Wrapper
      {...(clickable ? { type: "button" as const, onClick: () => onDrill?.(metric.filter!) } : {})}
      className={cn(
        // `flex flex-col` is not styling — a <button> centres its content
        // vertically, so cards whose hint wraps to one line instead of two sat
        // 8px lower than their neighbours and the headline numbers did not line
        // up across the row. Flex column anchors content to the top in both the
        // button and div cases.
        /*
          THE CARDS SHARE ONE GRID AND ONE HAIRLINE, RATHER THAN FLOATING.

          Four rounded cards with a gap between them and a shadow under each
          was four objects; the block is ONE object with four cells, which is
          what the reference does and what the 2px radius is for. The dividing
          hairline is the grid's own background showing through a 1px gap, so
          no cell draws a border of its own and none of them can disagree
          about which edges to carry.
        */
        "print-keep spring-snappy group flex flex-col bg-card px-[18px] pb-[18px] pt-5 text-left transition-[background-color,transform]",
        clickable && "hover:bg-accent/40 active:scale-[0.99]",
        metric.notChecked && "bg-surface/60",
        size === "lead" && "sm:px-5 sm:pb-5 sm:pt-6",
      )}
    >
      {/*
        A CARD'S OWN NAME MUST NOT BE FAINTER THAN ITS FOOTNOTE.

        The eyebrow and the hint below took the SAME token, and the card still
        read wrong: 11px uppercase at 0.08em tracking is perceptibly lighter
        than sentence case at one colour, because letterspacing thins the mark
        a glyph makes. So IDENTIFIABLE ASSETS sat BELOW "Canonical rights
        after…" in the ladder — the label of the card losing to its own
        caption. It was worst on the dark ground this block used to sit on.

        The step is taken here rather than in `label-eyebrow`, and that is the
        distinction: a STANDALONE eyebrow has nothing to lose to and should
        stay quiet; one competing with a caption on the same card needs the
        ink.
      */}
      <p className="text-[10.5px] font-semibold uppercase leading-4 tracking-[0.14em] text-foreground">
        {metric.label}
      </p>
      {metric.notChecked ? (
        // Never "0". A source that was not searched has no count.
        <p
          className={cn(
            "mt-1.5 font-semibold text-muted-foreground",
            size === "lead" ? "text-base leading-9 sm:leading-10" : "text-base leading-8",
          )}
        >
          Not checked
        </p>
      ) : (
        /*
          A LEAD METRIC IS A DISPLAY FIGURE; A SECONDARY ONE IS A NUMBER.
          `figure-display` is a hairline weight that takes the 17.8:1 bright
          end body copy may not — at that size the glyph is mostly negative
          space and does not halate. A compact card is 24px, where the same
          weight would simply read as thin.
        */
        <p
          className={cn(
            "num mt-1.5",
            size === "lead"
              ? "figure-display mt-3.5 text-[2.75rem] font-light leading-[0.9] text-foreground"
              : "text-2xl font-semibold text-foreground",
          )}
        >
          {metric.value}
          {metric.suffix ?? ""}
        </p>
      )}
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{metric.hint}</p>
      {clickable ? (
        // Always visible, never hover-revealed: Tailwind gates `hover:` behind
        // `@media (hover: hover)`, so a hover-only affordance is invisible for
        // the whole of touch.
        // Underlined, because the accent is a value and a hue cannot say "link".
        <p className="link print-hidden mt-3 w-fit text-[12.5px]">View records →</p>
      ) : null}
    </Wrapper>
  );
}

/**
 * Headline numbers in two tiers.
 *
 * The secondary tier is rendered but hidden rather than unmounted, so a printed
 * report always carries all eleven measures regardless of what was expanded on
 * screen when Print was pressed.
 */
export function MetricGrid({
  profile,
  onDrill,
}: {
  profile: IpProfile;
  onDrill?: ((filter: Partial<AssetFilters>) => void) | undefined;
}) {
  const [showAll, setShowAll] = useState(false);
  const { primary, secondary } = partitionMetrics(metricDefs(profile));

  return (
    /*
      THE METRIC BLOCK IS ON PAPER, AND COUNTING THE INK IS WHAT SETTLED IT.

      This was on `.instrument`, on the rule that light is where a NUMBER is
      and paper is where a SENTENCE is. The rule is right and this block was
      the wrong side of it: four lead cards carry three numerals and about
      forty words — a caption each, three "View records" links, and one card,
      PATENTS, with no number on it at all, because an unchecked source has no
      count. A surface whose whole justification is that figures are the light
      source, carrying a card with no figure.

      What it cost was measured on a real profile at 430px. The blurred field
      is sized in per cent, so inside a region this small it covers all of it
      and there is no dark end left — the panel flattened to a mid-grey, and
      `muted-foreground` is a value chosen against the VOID, so every caption
      was being read on a cell two lifts brighter than the ground its contrast
      was measured on. "No patent register was searched" — the sentence that
      exists to stop a hole reading as a zero — was the least legible thing on
      the page.

      The figure still leads. It leads through TYPE, which is how the reference
      sets a figure and how the rest of this product already reads: 44px at
      hairline weight, full ink on white.

      The lit surface keeps the case it was written for — the landscape verdict
      is one numeral and two sentences, with nothing to read past them.
    */
    <Panel className="print-keep overflow-hidden p-0">
      {/*
        THE HEADER IS `CollapsiblePanel`'s, DOWN TO THE PADDING.

        Everything below this block on the overview — what is missing, status,
        the breakdowns, ownership — is a panel with a titled header, a meta on
        the right and a hairline under it. The measures were a bare grid, so
        the one block a reader lands on first was the one that did not look
        like the rest of the page.

        It is NOT a `CollapsiblePanel`, and the difference is what folds. A
        disclosure folds its whole body; these four are the answer somebody
        opened the profile for, and a fold may move an answer, never hide one.
        What the control reveals is the SEVEN MORE — so the header carries it,
        in the place the panels beside it put their chevron, and the lead grid
        never moves.
      */}
      <div className="flex items-start justify-between gap-3 p-4 sm:p-5">
        <h2 className="min-w-0 flex-1 basis-1/2 text-sm font-semibold tracking-tight text-foreground">
          Headline measures
        </h2>
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          aria-expanded={showAll}
          aria-controls="all-measures"
          className="print-hidden focus-ring -my-1 flex shrink-0 items-center gap-1.5 rounded-sm py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          {showAll ? "Fewer" : `All ${String(primary.length + secondary.length)}`}
          <ChevronDown
            aria-hidden
            className={cn("spring-snappy size-4 transition-transform", showAll && "rotate-180")}
          />
        </button>
      </div>

      {/*
        The last-child rule is the fix for the orphan: at two columns an odd
        card count leaves a half-width box beside a hole, which reads as a
        missing metric rather than as the end of the row. Widening the final
        card closes it. Scoped to the two-column layout — from `sm` up the row
        is wide enough that a short last row is unremarkable.
      */}
      <div
        className={cn(
          /*
            `gap-px` over the grid's own background IS the hairline — see
            `MetricCard`. It draws its own OUTER edge only on the top, because
            the panel now closes the other three: a border here would sit a
            pixel inside the panel's and read as a double rule, which is the
            same reason `flush` exists.
          */
          "grid gap-px border-t border-border bg-border",
          "[&>*:last-child:nth-child(odd)]:col-span-2",
          "sm:[&>*:last-child:nth-child(odd)]:col-span-1",
          primary.length > 4
            ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
            : "grid-cols-2 sm:grid-cols-4",
        )}
      >
        {primary.map((metric) => (
          <MetricCard key={metric.key} metric={metric} onDrill={onDrill} size="lead" />
        ))}
      </div>

      <div
        id="all-measures"
        className={cn(
          "gap-px border-t border-border bg-border",
          "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4",
          showAll ? "grid" : "hidden print:grid",
        )}
      >
        {secondary.map((metric) => (
          <MetricCard key={metric.key} metric={metric} onDrill={onDrill} size="compact" />
        ))}
      </div>
    </Panel>
  );
}

/** Compact horizontal bars — enough for a ranked breakdown; no chart needed. */
function Bars({
  slices,
  onPick,
  emptyLabel = "No records.",
}: {
  slices: DistributionSlice[];
  onPick?: ((key: string) => void) | undefined;
  emptyLabel?: string;
}) {
  if (slices.length === 0) return <p className="text-sm text-muted-foreground">{emptyLabel}</p>;
  const max = Math.max(1, ...slices.map((s) => s.count));

  return (
    <ul className="space-y-2">
      {slices.map((slice) => {
        const Row = onPick ? "button" : "div";
        return (
          <li key={slice.key}>
            <Row
              {...(onPick ? { type: "button" as const, onClick: () => onPick(slice.key) } : {})}
              className={cn("group block w-full rounded-sm text-left", onPick && "cursor-pointer")}
            >
              <div className="flex items-baseline justify-between gap-3 text-xs">
                <span className="truncate text-foreground">{slice.label}</span>
                <span className="num text-muted-foreground">{slice.count}</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface">
                <div
                  className="spring h-full rounded-full bg-primary/70 transition-[width,background-color] group-hover:bg-primary"
                  style={{ width: `${(slice.count / max) * 100}%` }}
                />
              </div>
            </Row>
          </li>
        );
      })}
    </ul>
  );
}

export function CoveragePanel({ profile }: { profile: IpProfile }) {
  const m = profile.metrics;
  return (
    <CollapsiblePanel
      title="Data coverage"
      hint="What this profile is built from, and how complete those records are."
      meta={`${m.dataCompletenessPct}% complete`}
      defaultOpen={false}
    >
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
        <div>
          <dt className="label-eyebrow">Source records</dt>
          <dd className="num mt-0.5 text-sm font-medium text-foreground">{m.sourceRecords}</dd>
        </div>
        <div>
          <dt className="label-eyebrow">Registers</dt>
          <dd className="num mt-0.5 text-sm font-medium text-foreground">
            {profile.coverage.registers}
          </dd>
        </div>
        <div>
          <dt className="label-eyebrow">Filing years</dt>
          <dd className="num mt-0.5 text-sm font-medium text-foreground">
            {profile.coverage.fromYear || "—"}
            {profile.coverage.toYear ? `–${profile.coverage.toYear}` : ""}
          </dd>
        </div>
        <div>
          <dt className="label-eyebrow">Field completeness</dt>
          <dd className="num mt-0.5 text-sm font-medium text-foreground">
            {m.dataCompletenessPct}%
          </dd>
        </div>
      </dl>
      <p className="mt-3 border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
        Field completeness is the share of six checked fields present across all canonical assets:
        authoritative identifier, filing date, jurisdiction, a known normalized status, a resolved
        recorded owner, and a classification. As of{" "}
        <span className="num">{new Date(profile.lastCheckedAt).toLocaleString()}</span>.
      </p>
    </CollapsiblePanel>
  );
}

export function OwnershipPanel({
  profile,
  onPickOwner,
}: {
  profile: IpProfile;
  onPickOwner?: ((ownerId: string) => void) | undefined;
}) {
  return (
    <CollapsiblePanel
      title="Ownership structure"
      hint="Owner strings as recorded. Recorded ownership is not a determination of title."
      meta={`${profile.owners.length} recorded`}
      defaultOpen={ownershipOpenByDefault(profile)}
    >
      <Bars slices={profile.ownerBreakdown} onPick={onPickOwner} />

      <ul className="mt-4 divide-y divide-border border-t border-border">
        {profile.owners.map((owner) => (
          <li key={owner.id} className="py-2.5">
            <p className="text-sm font-medium text-foreground">{owner.name}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {[owner.legalForm, owner.jurisdictionOfFormation].filter(Boolean).join(" · ") ||
                "Legal form not recorded"}
              {owner.aliases.length ? ` · also seen as ${owner.aliases.join(", ")}` : ""}
            </p>
          </li>
        ))}
      </ul>

      {profile.entity.relationships.length ? (
        <div className="mt-3 border-t border-border pt-3">
          <p className="label-eyebrow">Relationship hints</p>
          <ul className="mt-2 space-y-1.5">
            {profile.entity.relationships.map((r) => (
              <li key={`${r.relatedName}-${r.kind}`} className="text-xs text-muted-foreground">
                <span className="font-medium text-foreground">{r.relatedName}</span> — {r.kind} ·{" "}
                {r.note} <span className="italic">({r.certainty.replace(/-/g, " ")})</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </CollapsiblePanel>
  );
}

/**
 * Recharts earns its place here: filing activity is a real time series where
 * gap years, axis scale and per-year hover detail all matter.
 */
export function TrendPanel({ profile }: { profile: IpProfile }) {
  const data = profile.filingTrend;
  const undated = profile.metrics.undatedAssets;
  return (
    <CollapsiblePanel
      title="Filing activity over time"
      hint="Canonical assets by filing year. Gap years are shown so the timeline is not compressed."
      meta={
        profile.coverage.fromYear
          ? `${profile.coverage.fromYear}–${profile.coverage.toYear}`
          : undefined
      }
      defaultOpen={false}
    >
      {data.length === 0 ? (
        <p className="text-sm text-muted-foreground">No filing dates in the retrieved records.</p>
      ) : (
        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              // No negative left margin. Pulling the plot area left to reclaim
              // whitespace clipped every Y tick against the SVG edge, so a
              // two-digit count rendered as its last digit — "12" read as "2".
              data={data}
              margin={{ top: 4, right: 4, bottom: 0, left: 0 }}
              barCategoryGap="22%"
            >
              <CartesianGrid strokeDasharray="2 3" stroke="var(--color-border)" vertical={false} />
              <XAxis
                dataKey="year"
                tickLine={false}
                axisLine={{ stroke: "var(--color-border)" }}
                tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }}
                interval="preserveStartEnd"
                minTickGap={8}
              />
              <YAxis
                allowDecimals={false}
                tickLine={false}
                axisLine={false}
                width={32}
                tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }}
              />
              <Tooltip
                cursor={{ fill: "var(--color-surface)" }}
                contentStyle={{
                  borderRadius: 8,
                  border: "1px solid var(--color-border)",
                  background: "var(--color-card)",
                  fontSize: 12,
                  boxShadow: "var(--shadow-lift)",
                }}
                labelStyle={{ color: "var(--color-foreground)", fontWeight: 600 }}
              />
              <Legend
                verticalAlign="bottom"
                height={24}
                iconType="square"
                iconSize={8}
                wrapperStyle={{ fontSize: 11, color: "var(--color-muted-foreground)" }}
              />
              <Bar dataKey="trademarks" name="Trademarks" stackId="a" fill="var(--color-chart-1)" />
              <Bar
                dataKey="patents"
                name="Patents"
                stackId="a"
                fill="var(--color-chart-2)"
                radius={[2, 2, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
      {/*
        A series that is structurally empty reads as a finding. The trademark
        index publishes no filing date, so every mark lands in `undatedAssets`
        and the Trademarks bars are flat at zero for every year — which on a
        chart titled "Filing activity" says the company filed no trademarks.
        The coverage panel explains it, but far below; it has to be said here,
        against the chart that would otherwise be read wrong.
      */}
      {undated > 0 ? (
        <p className="mt-3 border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
          <span className="num">{undated}</span> record{undated === 1 ? "" : "s"} published no
          filing date and {undated === 1 ? "is" : "are"} absent from this timeline — a gap in what
          the register exposes, not a year with no filings.
        </p>
      ) : null}
    </CollapsiblePanel>
  );
}

export function DistributionPanel({
  profile,
  onPickType,
  onPickStatus,
  onPickJurisdiction,
}: {
  profile: IpProfile;
  onPickType?: ((key: string) => void) | undefined;
  onPickStatus?: ((key: string) => void) | undefined;
  onPickJurisdiction?: ((key: string) => void) | undefined;
}) {
  /*
   * Only the status split survives as its own panel, and it is deliberately the
   * one that leads.
   *
   * The headline row already carries Active. Pending and inactive appear
   * nowhere else above the fold, so a reader who sees "39 assets, 21 active"
   * cannot tell whether the other 18 are in prosecution or dead — which is the
   * single most consequential thing about a portfolio.
   *
   * Asset type is the exception in the other direction: its two bars are the
   * Trademarks and Patents cards restated, so it folds. A jurisdiction
   * breakdown with one entry is one bar at 100%, which restates the
   * "Jurisdictions" metric and is dropped rather than folded.
   */
  const showJurisdictions = isInformativeBreakdown(profile.jurisdictionFootprint);

  /*
   * The closed header has to carry the split, because this panel is the only
   * place pending and inactive appear at all — the headline row shows Active
   * and nothing else. Folding it without a summary would leave a reader who
   * sees "246 assets, 49 active" unable to tell whether the other 197 are in
   * prosecution or dead, which is the most consequential thing about a
   * portfolio. "154 pending · 41 inactive" on a shut panel answers it.
   */
  const statusMeta = profile.statusDistribution
    .filter((slice) => slice.key !== "active" && slice.count > 0)
    .map((slice) => `${slice.count} ${slice.label.toLowerCase()}`)
    .join(" · ");

  return (
    <>
      {/*
        THE SAME BAR THE LANDSCAPE DRAWS, WHICH THIS PANEL SPENT ITS WHOLE LIFE
        NOT DRAWING. It rendered four separate 6px rails, every one of them
        `bg-primary/70` — the LINK colour, chosen precisely because it carries
        no register meaning — so registered, pending, dead and undetermined
        were one hue here and four on a landscape two hundred pixels away.
        § Design's oldest rule is that a colour encodes a register fact or
        nothing, and the single place a status colour is unambiguously correct
        was the place it was not used. See `StatusBar`.

        AND IT OPENS, because the bar IS the answer. Folded behind a summary it
        was both too small to read a tone off and shut: "a fold may move an
        answer, never hide one", and this one did both at once.
      */}
      <CollapsiblePanel
        title="Status"
        hint="Normalized register status across every canonical asset."
        meta={statusMeta || undefined}
        className="print-keep"
      >
        <StatusBar
          counts={statusCountsOf(profile.statusDistribution)}
          total={profile.metrics.identifiableAssets}
          onPick={onPickStatus}
        />
      </CollapsiblePanel>

      <CollapsiblePanel
        title="Other breakdowns"
        hint={
          showJurisdictions
            ? "Composition by asset type and jurisdiction."
            : "Composition by asset type."
        }
        meta={showJurisdictions ? "type · jurisdiction" : "type"}
        defaultOpen={false}
      >
        <div className={cn("grid gap-6", showJurisdictions && "sm:grid-cols-2")}>
          <div>
            <p className="label-eyebrow pb-2">Asset type</p>
            <Bars slices={profile.typeDistribution} onPick={onPickType} />
          </div>
          {showJurisdictions ? (
            <div>
              <p className="label-eyebrow pb-2">Jurisdiction</p>
              <Bars slices={profile.jurisdictionFootprint} onPick={onPickJurisdiction} />
            </div>
          ) : null}
        </div>
      </CollapsiblePanel>
    </>
  );
}

export function ActivityPanel({ profile }: { profile: IpProfile }) {
  return (
    <CollapsiblePanel
      title="Recent activity"
      hint="Status and assignment events, newest first."
      meta={`${profile.recentActivity.length} events`}
      defaultOpen={false}
    >
      {profile.recentActivity.length === 0 ? (
        <p className="text-sm text-muted-foreground">No dated events in the retrieved records.</p>
      ) : (
        <ol className="divide-y divide-border">
          {profile.recentActivity.map((item) => (
            <li key={item.id} className="flex gap-3 py-2.5">
              <span className="num w-20 shrink-0 text-xs text-muted-foreground">{item.at}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-foreground">
                  {item.assetId ? (
                    <Link
                      to="/asset/$assetId"
                      params={{ assetId: item.assetId }}
                      search={{ from: profile.entity.id }}
                      className="underline-offset-4 hover:underline"
                    >
                      {item.label}
                    </Link>
                  ) : (
                    item.label
                  )}
                </p>
                <p className="text-xs text-muted-foreground">{item.detail}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </CollapsiblePanel>
  );
}

/** Coverage limits and source conflicts render identically; only the framing differs. */
function DiscrepancyList({ items, profile }: { items: Discrepancy[]; profile: IpProfile }) {
  /*
    A KIND LABEL ON EVERY ROW OF A ONE-KIND LIST SAYS NOTHING.

    The eyebrow tells a coverage note from a conflict, which earns its place in
    a mixed list. Under a heading that already says what the whole list is, it
    is the same word repeated down the column — § What a screen says twice, and
    it turned up the moment these notes moved under "What was not reached" and
    every row read COVERAGE.

    Derived rather than passed, so no caller can get it wrong: a list holding
    one kind does not need to name it, and a mixed one always does. The
    `warning` FILL is unaffected — that is severity rather than kind, and a
    note affecting the totals still has to be findable in a list of eight.
  */
  const kinds = new Set(items.map((d) => d.kind));
  const showKind = kinds.size > 1;

  return (
    /*
      A LIST OF NOTES IS ONE LIST, NOT A STACK OF CARDS.

      Each note sat in its own bordered, tinted box with a gap between them, so
      eight coverage notes were eight objectscompeting for the same attention — the
      defect the metric grid just had, one section down. They are rows now,
      separated by the hairline that separates every other row in the product,
      and the last one carries none because the section's own space ends it.
    */
    <ul>
      {items.map((d) => (
        <li key={d.id} className="border-b border-border py-4 last:border-0 last:pb-0 first:pt-0">
          <div className="flex flex-wrap items-center gap-2">
            {/*
              A LABEL IN A FILLED LOZENGE OUTWEIGHED THE HEADING IT LABELS.

              COVERAGE sat in a grey pill two sizes below the summary beside
              it, so the quietest word on the note carried the most ink. Every
              other eyebrow in the product is bare letterspaced caps; this one
              was the exception for no reason.

              The FILL survives on `warning` alone, and there it is doing a
              different job: a note that affects the totals has to be findable
              in a list of eight, and the register's own failure tone is what
              says so. An info note has nothing to announce.
            */}
            {showKind || d.severity === "warning" ? (
              <span
                className={cn(
                  "text-[10px] font-semibold uppercase tracking-[0.14em]",
                  d.severity === "warning"
                    ? "rounded-lg bg-destructive/10 px-1.5 py-0.5 text-destructive"
                    : "text-muted-foreground",
                )}
              >
                {showKind ? d.kind : "affects totals"}
              </span>
            ) : null}
            <p className="text-[15px] font-medium leading-snug text-foreground">{d.summary}</p>
          </div>
          <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">{d.detail}</p>
          {/* Portfolio-level notes carry no asset ids — nothing to link. */}
          <div className={cn("mt-2 flex flex-wrap gap-1.5", !d.assetIds.length && "hidden")}>
            {d.assetIds.map((id) => {
              const asset = profile.assets.find((a) => a.id === id);
              if (!asset) return null;
              return (
                <Link
                  key={id}
                  to="/asset/$assetId"
                  params={{ assetId: id }}
                  search={{ from: profile.entity.id }}
                  className="rounded border border-border bg-card px-1.5 py-0.5 text-[11px] text-foreground hover:border-border-strong hover:bg-muted"
                >
                  {asset.title}
                </Link>
              );
            })}
          </div>
        </li>
      ))}
    </ul>
  );
}

/**
 * Registers contradicting each other — a different claim from a coverage gap,
 * and the only one that is a finding about the entity rather than about prop.
 */
export function ConflictsPanel({
  profile,
  onShowConflicts,
}: {
  profile: IpProfile;
  onShowConflicts?: (() => void) | undefined;
}) {
  const { conflicts } = splitDiscrepancies(profile.discrepancies);

  if (conflicts.length === 0) {
    return (
      <CollapsiblePanel title="Source conflicts" meta="none found" defaultOpen={false}>
        <p className="text-sm text-muted-foreground">
          No register contradicts another across the retrieved records.
        </p>
      </CollapsiblePanel>
    );
  }

  const warnings = conflicts.filter((d) => d.severity === "warning").length;

  return (
    <CollapsiblePanel
      title="Source conflicts"
      hint="Stated as recorded. Bird does not resolve them or score legal risk."
      meta={warnings > 0 ? `${warnings} to review` : `${conflicts.length} noted`}
      defaultOpen={conflictsOpenByDefault(conflicts)}
    >
      <DiscrepancyList items={conflicts} profile={profile} />
      {/*
        Moved out of the header: the header is now the disclosure button, and a
        button cannot be nested inside another button.
      */}
      {onShowConflicts ? (
        <button
          type="button"
          onClick={onShowConflicts}
          className="print-hidden mt-3 text-xs font-medium link"
        >
          Filter records to these →
        </button>
      ) : null}
    </CollapsiblePanel>
  );
}

/**
 * Where the records came from, and what was not reached.
 *
 * Counts are derived per register from the records themselves, so a register
 * that contributed nothing shows nothing rather than a hardcoded label.
 *
 * THE COVERAGE NOTES MOVED IN HERE WHEN "WHAT IS MISSING" CAME OFF THE
 * PROFILE. That was a whole card sitting under the headline numbers, and the
 * facts it carried are not a card's worth of the reader's attention — but they
 * could not simply go, because two of them are the only thing on the screen
 * that says a headline number is a FLOOR. "The index reports 402 marks for
 * this owner; the first 100 were retrieved" is what stops "Trademarks 100"
 * being read as a total, which is what § Quantification asks of every figure
 * here. The excluded-owner note is invariant 8's "and what was excluded is
 * reported", which is a promise rather than a nicety.
 *
 * This panel is where they belong on the merits, not as a place to put them:
 * its whole subject is what was retrieved and from where, it is folded by
 * default, and its own footer already dates the retrieval. A gap is coverage
 * Bird did not reach and never a finding about the entity — so it sits beside
 * the registers rather than beside the counts.
 */
export function SourcesPanel({ profile }: { profile: IpProfile }) {
  const { coverage } = splitDiscrepancies(profile.discrepancies);

  return (
    <CollapsiblePanel
      title="Sources"
      /* "Registers these records were retrieved from" is what the word Sources
         already says, and the meta on the right already counts them. */
      /*
        THE META COUNTS THE REGISTERS AND NOT THE LIMITS. A gap is a fact about
        what Bird reached, and putting "4 limits" on a shut header would put a
        number about Bird's plumbing where every other panel's meta carries a
        number about the entity — § What a reader is never told. The notes are
        inside, under their own heading, where somebody opening "Sources" is
        already asking what was retrieved.
      */
      meta={`${profile.registers.length} registers`}
      defaultOpen={false}
    >
      <ul className="space-y-2">
        {profile.registers.map((register) => {
          const records = profile.sourceRecords.filter((r) => r.register === register.id);

          // The assignment register supplies conveyance events, not source
          // records, so counting records alone would print "0" beside a
          // register that in fact returned the whole chain of title.
          const events = records.length
            ? 0
            : profile.assignments.filter((a) => a.register === register.id).length;

          const label = events
            ? `${events} assignment record${events === 1 ? "" : "s"}`
            : `${records.length} record${records.length === 1 ? "" : "s"}`;

          return (
            <li key={register.id} className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="min-w-0 flex-1">
                <a
                  href={register.searchUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-medium link"
                >
                  {register.label}
                </a>
                <p className="text-xs text-muted-foreground">{register.authority}</p>
              </div>
              <span className="num text-xs text-muted-foreground">{label}</span>
            </li>
          );
        })}
      </ul>
      {coverage.length > 0 ? (
        <div className="mt-3 border-t border-border pt-3">
          <p className="label-eyebrow">What was not reached</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            A gap here is coverage Bird did not reach — not a finding about the entity.
          </p>
          <div className="mt-2">
            <DiscrepancyList items={coverage} profile={profile} />
          </div>
        </div>
      ) : null}

      <p className="mt-3 border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
        Each link opens the register this record was retrieved from, where it can be verified.{" "}
        Retrieved <span className="num">{new Date(profile.lastCheckedAt).toLocaleString()}</span>.
      </p>
    </CollapsiblePanel>
  );
}
