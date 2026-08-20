import { Link } from "@tanstack/react-router";
import type { AssetFilters, DistributionSlice, IpProfile } from "@/domain/types";
import { cn } from "@/lib/utils";
import { Panel, SectionHeading } from "./primitives";

export interface MetricDef {
  key: string;
  label: string;
  value: number;
  suffix?: string;
  hint: string;
  filter?: Partial<AssetFilters>;
}

export function metricDefs(profile: IpProfile): MetricDef[] {
  const m = profile.metrics;
  return [
    { key: "assets", label: "Identifiable assets", value: m.identifiableAssets, hint: "Distinct records retrieved", filter: {} },
    { key: "trademarks", label: "Trademarks", value: m.trademarks, hint: "Brand records", filter: { type: "trademark" } },
    { key: "patents", label: "Patents", value: m.patents, hint: "Granted & published", filter: { type: "patent" } },
    { key: "active", label: "Active", value: m.active, hint: "Registered or granted", filter: { status: "active" } },
    { key: "pending", label: "Pending", value: m.pending, hint: "Under examination", filter: { status: "pending" } },
    { key: "inactive", label: "Inactive", value: m.inactive, hint: "Abandoned, cancelled, expired", filter: { status: "inactive" } },
    { key: "jurisdictions", label: "Jurisdictions", value: m.jurisdictions, hint: "Distinct registers" },
    { key: "owners", label: "Recorded owner entities", value: m.recordedOwnerEntities, hint: "Owner strings on record" },
    { key: "assignments", label: "Assignment events", value: m.assignmentEvents, hint: "Recorded transfers", filter: { assignmentHistory: "with" } },
    {
      key: "clarity",
      label: "Ownership clarity",
      value: m.ownershipClarityPct,
      suffix: "%",
      hint: "Records with no unresolved discrepancy",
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
        const clickable = !!metric.filter && !!onDrill;
        return (
          <button
            key={metric.key}
            type="button"
            disabled={!clickable}
            onClick={() => metric.filter && onDrill?.(metric.filter)}
            className={cn(
              "rounded-lg border border-border bg-card p-3 text-left shadow-panel transition-colors",
              clickable ? "hover:border-primary/40 hover:bg-accent/40" : "cursor-default",
            )}
          >
            <p className="label-eyebrow leading-4">{metric.label}</p>
            <p className="num mt-1.5 text-2xl font-semibold text-foreground">
              {metric.value}
              {metric.suffix ?? ""}
            </p>
            <p className="mt-1 text-[11px] leading-4 text-muted-foreground">
              {clickable ? "View records →" : metric.hint}
            </p>
          </button>
        );
      })}
    </div>
  );
}

function Bars({ slices, onPick }: { slices: DistributionSlice[]; onPick?: ((key: string) => void) | undefined }) {
  const max = Math.max(1, ...slices.map((s) => s.count));
  return (
    <ul className="space-y-2">
      {slices.map((s) => (
        <li key={s.key}>
          <button
            type="button"
            disabled={!onPick}
            onClick={() => onPick?.(s.key)}
            className={cn("group block w-full text-left", onPick && "cursor-pointer")}
          >
            <div className="flex items-baseline justify-between gap-3 text-xs">
              <span className="truncate text-foreground">{s.label}</span>
              <span className="num text-muted-foreground">{s.count}</span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface">
              <div
                className="h-full rounded-full bg-primary/70 transition-all group-hover:bg-primary"
                style={{ width: `${(s.count / max) * 100}%` }}
              />
            </div>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function OwnershipPanel({ profile }: { profile: IpProfile }) {
  return (
    <Panel>
      <SectionHeading title="Ownership structure" hint="Owner strings as recorded, with relationship hints." />
      <ul className="divide-y divide-border">
        {profile.owners.map((o) => (
          <li key={o.id} className="py-2.5">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-sm font-medium text-foreground">{o.name}</p>
              <span className="num text-xs text-muted-foreground">
                {profile.assets.filter((a) => a.recordedOwnerId === o.id).length} records
              </span>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {[o.legalForm, o.jurisdictionOfFormation].filter(Boolean).join(" · ") || "Form not recorded"}
              {o.aliases.length ? ` · also seen as ${o.aliases.join(", ")}` : ""}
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
                <span className="font-medium text-foreground">{r.relatedName}</span> — {r.kind} · {r.note}{" "}
                <span className="italic">({r.certainty.replace(/-/g, " ")})</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Panel>
  );
}

export function TrendPanel({ profile }: { profile: IpProfile }) {
  const max = Math.max(1, ...profile.filingTrend.map((p) => p.trademarks + p.patents));
  return (
    <Panel>
      <SectionHeading title="Filing trend" hint="Records by filing year (trademarks vs patents)." />
      <div className="flex h-36 items-end gap-1.5 overflow-x-auto pb-1">
        {profile.filingTrend.map((p) => {
          const total = p.trademarks + p.patents;
          return (
            <div key={p.year} className="flex min-w-6 flex-1 flex-col items-center gap-1" title={`${p.year}: ${p.trademarks} TM · ${p.patents} PT`}>
              <div className="flex h-28 w-full flex-col justify-end overflow-hidden rounded-sm bg-surface">
                <div className="w-full bg-chart-2" style={{ height: `${(p.patents / max) * 100}%` }} />
                <div className="w-full bg-primary" style={{ height: `${(p.trademarks / max) * 100}%` }} />
              </div>
              <span className="num text-[10px] text-muted-foreground">{String(p.year).slice(2)}</span>
              <span className="num text-[10px] font-medium text-foreground">{total}</span>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex gap-4 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-sm bg-primary" /> Trademarks
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-sm bg-chart-2" /> Patents
        </span>
      </div>
    </Panel>
  );
}

export function DistributionPanel({
  profile,
  onPickType,
  onPickJurisdiction,
}: {
  profile: IpProfile;
  onPickType?: ((key: string) => void) | undefined;
  onPickJurisdiction?: ((key: string) => void) | undefined;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Panel>
        <SectionHeading title="Asset distribution" hint="Share of records by type." />
        <Bars slices={profile.typeDistribution} onPick={onPickType} />
      </Panel>
      <Panel>
        <SectionHeading title="Geographic footprint" hint="Records by register jurisdiction." />
        <Bars slices={profile.jurisdictionFootprint} onPick={onPickJurisdiction} />
      </Panel>
    </div>
  );
}

export function ActivityPanel({ profile }: { profile: IpProfile }) {
  return (
    <Panel>
      <SectionHeading title="Recent activity" hint="Status and assignment events, newest first." />
      <ol className="divide-y divide-border">
        {profile.recentActivity.map((a) => (
          <li key={a.id} className="flex gap-3 py-2.5">
            <span className="num w-20 shrink-0 text-xs text-muted-foreground">{a.at}</span>
            <div className="min-w-0">
              <p className="truncate text-sm text-foreground">
                {a.assetId ? (
                  <Link to="/asset/$assetId" params={{ assetId: a.assetId }} className="underline-offset-4 hover:text-primary hover:underline">
                    {a.label}
                  </Link>
                ) : (
                  a.label
                )}
              </p>
              <p className="text-xs text-muted-foreground">{a.detail}</p>
            </div>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

export function ConflictsPanel({ profile }: { profile: IpProfile }) {
  if (profile.findings.length === 0 && profile.discrepancies.length === 0) {
    return (
      <Panel>
        <SectionHeading title="Unresolved ownership conflicts" />
        <p className="text-sm text-muted-foreground">No unresolved conflicts found in the retrieved record set.</p>
      </Panel>
    );
  }
  return (
    <Panel>
      <SectionHeading
        title="Unresolved ownership conflicts"
        hint="Findings are descriptive. prop does not score risk or draw legal conclusions."
      />
      <ul className="space-y-3">
        {profile.findings.map((f) => (
          <li key={f.id} className="rounded-md border border-border bg-surface/60 p-3">
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em]",
                  f.kind === "conflict" && "bg-destructive/10 text-destructive",
                  f.kind === "gap" && "bg-warning/15 text-warning-foreground",
                  f.kind === "note" && "bg-secondary text-muted-foreground",
                )}
              >
                {f.kind}
              </span>
              <p className="text-sm font-medium text-foreground">{f.title}</p>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{f.detail}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {f.assetIds.map((id) => {
                const asset = profile.assets.find((a) => a.id === id);
                if (!asset) return null;
                return (
                  <Link
                    key={id}
                    to="/asset/$assetId"
                    params={{ assetId: id }}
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
