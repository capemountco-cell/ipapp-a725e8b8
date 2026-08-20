import { Link } from "@tanstack/react-router";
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
import type { AssetFilters, DistributionSlice, IpProfile } from "@/domain/types";
import { cn } from "@/lib/utils";
import { Panel, SectionHeading } from "./primitives";

interface MetricDef {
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
 * Every headline number, with the rule that produced it. All of them read off
 * `profile.metrics`, which is computed from the same canonical asset list the
 * asset explorer filters — so a drill-down always reconciles.
 */
function metricDefs(profile: IpProfile): MetricDef[] {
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

export function MetricGrid({
  profile,
  onDrill,
}: {
  profile: IpProfile;
  onDrill?: ((filter: Partial<AssetFilters>) => void) | undefined;
}) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
      {metricDefs(profile).map((metric) => {
        // An unchecked source has no records to drill into, and a zero there is
        // not a number the user should be invited to reconcile.
        const clickable = !!metric.filter && !!onDrill && !metric.notChecked;
        const Wrapper = clickable ? "button" : "div";
        return (
          <Wrapper
            key={metric.key}
            {...(clickable
              ? { type: "button" as const, onClick: () => onDrill?.(metric.filter!) }
              : {})}
            className={cn(
              "print-keep rounded-lg border border-border bg-card p-3 text-left shadow-panel transition-colors",
              clickable && "hover:border-primary/40 hover:bg-accent/40",
              metric.notChecked && "border-dashed bg-surface/60",
            )}
          >
            <p className="label-eyebrow leading-4">{metric.label}</p>
            {metric.notChecked ? (
              // Never "0". A source that was not searched has no count.
              <p className="mt-1.5 text-base font-semibold leading-8 text-muted-foreground">
                Not checked
              </p>
            ) : (
              <p className="num mt-1.5 text-2xl font-semibold text-foreground">
                {metric.value}
                {metric.suffix ?? ""}
              </p>
            )}
            <p className="mt-1 text-[11px] leading-4 text-muted-foreground">{metric.hint}</p>
            {clickable ? (
              <p className="print-hidden mt-1 text-[11px] font-medium text-primary">
                View records →
              </p>
            ) : null}
          </Wrapper>
        );
      })}
    </div>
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
                  className="h-full rounded-full bg-primary/70 transition-all group-hover:bg-primary"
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
    <Panel className="print-keep">
      <SectionHeading
        title="Data coverage"
        hint="What this profile is built from, and how complete those records are."
      />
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
    </Panel>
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
    <Panel className="print-keep">
      <SectionHeading
        title="Ownership structure"
        hint="Owner strings as recorded. Recorded ownership is not a determination of title."
      />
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
    </Panel>
  );
}

/**
 * Recharts earns its place here: filing activity is a real time series where
 * gap years, axis scale and per-year hover detail all matter.
 */
export function TrendPanel({ profile }: { profile: IpProfile }) {
  const data = profile.filingTrend;
  return (
    <Panel className="print-keep">
      <SectionHeading
        title="Filing activity over time"
        hint="Canonical assets by filing year. Gap years are shown so the timeline is not compressed."
      />
      {data.length === 0 ? (
        <p className="text-sm text-muted-foreground">No filing dates in the retrieved records.</p>
      ) : (
        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              margin={{ top: 4, right: 4, bottom: 0, left: -24 }}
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
                width={36}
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
    </Panel>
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
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <Panel className="print-keep">
        <SectionHeading title="Asset type" hint="Share of canonical assets by type." />
        <Bars slices={profile.typeDistribution} onPick={onPickType} />
      </Panel>
      <Panel className="print-keep">
        <SectionHeading title="Status" hint="Normalized register status." />
        <Bars slices={profile.statusDistribution} onPick={onPickStatus} />
      </Panel>
      <Panel className="print-keep sm:col-span-2 lg:col-span-1">
        <SectionHeading
          title="Jurisdictional footprint"
          hint="Records by normalized jurisdiction."
        />
        <Bars slices={profile.jurisdictionFootprint} onPick={onPickJurisdiction} />
      </Panel>
    </div>
  );
}

export function ActivityPanel({ profile }: { profile: IpProfile }) {
  return (
    <Panel className="print-keep">
      <SectionHeading title="Recent activity" hint="Status and assignment events, newest first." />
      {profile.recentActivity.length === 0 ? (
        <p className="text-sm text-muted-foreground">No dated events in the retrieved records.</p>
      ) : (
        <ol className="divide-y divide-border">
          {profile.recentActivity.map((item) => (
            <li key={item.id} className="flex gap-3 py-2.5">
              <span className="num w-20 shrink-0 text-xs text-muted-foreground">{item.at}</span>
              <div className="min-w-0">
                <p className="truncate text-sm text-foreground">
                  {item.assetId ? (
                    <Link
                      to="/asset/$assetId"
                      params={{ assetId: item.assetId }}
                      search={{ from: profile.entity.id }}
                      className="underline-offset-4 hover:text-primary hover:underline"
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
    </Panel>
  );
}

export function ConflictsPanel({
  profile,
  onShowConflicts,
}: {
  profile: IpProfile;
  onShowConflicts?: (() => void) | undefined;
}) {
  if (profile.discrepancies.length === 0) {
    return (
      <Panel className="print-keep">
        <SectionHeading title="Unresolved ownership and source conflicts" />
        <p className="text-sm text-muted-foreground">
          No source discrepancies found across the retrieved records.
        </p>
      </Panel>
    );
  }

  return (
    <Panel className="print-keep">
      <SectionHeading
        title="Unresolved ownership and source conflicts"
        hint="Stated as recorded. prop does not resolve them or score legal risk."
        action={
          onShowConflicts ? (
            <button
              type="button"
              onClick={onShowConflicts}
              className="print-hidden text-xs font-medium text-primary hover:underline"
            >
              Filter records
            </button>
          ) : undefined
        }
      />
      <ul className="space-y-3">
        {profile.discrepancies.map((d) => (
          <li key={d.id} className="rounded-md border border-border bg-surface/60 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  "rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em]",
                  d.severity === "warning"
                    ? "bg-destructive/10 text-destructive"
                    : "bg-secondary text-muted-foreground",
                )}
              >
                {d.kind}
              </span>
              <p className="text-sm font-medium text-foreground">{d.summary}</p>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{d.detail}</p>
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
                    className="rounded border border-border bg-card px-1.5 py-0.5 text-[11px] text-foreground hover:border-primary/40 hover:text-primary"
                  >
                    {asset.title}
                  </Link>
                );
              })}
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/**
 * Where the records came from.
 *
 * Every label here is derived from the records themselves, per register, because
 * a profile can be seeded, live, or a mix. Calling a live record "demo" is as
 * damaging as the reverse: it tells the user that an application they could open
 * in Patent Center right now is fictional.
 */
export function SourcesPanel({ profile }: { profile: IpProfile }) {
  const { mode } = profile.provenance;

  return (
    <Panel className="print-keep">
      <SectionHeading
        title="Sources"
        hint={
          mode === "live"
            ? "Registers these records were retrieved from."
            : mode === "mixed"
              ? "Registers these records came from. Demo records are modelled on them, not filed in them."
              : "Registers these records were modelled on. Demo records are not filed in them."
        }
      />
      <ul className="space-y-2">
        {profile.registers.map((register) => {
          const records = profile.sourceRecords.filter((r) => r.register === register.id);
          const demo = records.filter((r) => r.isDemo).length;
          const live = records.length - demo;

          // The assignment register supplies conveyance events, not source
          // records, so counting records alone would print "0" beside a
          // register that in fact returned the whole chain of title.
          const events = records.length
            ? 0
            : profile.assignments.filter((a) => a.register === register.id).length;

          const label = events
            ? `${events} assignment record${events === 1 ? "" : "s"}`
            : demo && live
              ? `${live} live · ${demo} demo`
              : demo
                ? `${demo} demo record${demo === 1 ? "" : "s"}`
                : `${live} record${live === 1 ? "" : "s"}`;

          return (
            <li key={register.id} className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="min-w-0">
                <a
                  href={register.searchUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-medium text-primary hover:underline"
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
      <p className="mt-3 border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
        {mode === "live"
          ? "Links open each register’s real search page, where these records can be verified."
          : mode === "mixed"
            ? "Links open each register’s real search page. Live records can be verified there; the demo records in this build are fictional and are not present."
            : "Links open each register’s real search page. The records in this build are fictional and are not present there."}{" "}
        Retrieved <span className="num">{new Date(profile.lastCheckedAt).toLocaleString()}</span>.
      </p>
    </Panel>
  );
}
