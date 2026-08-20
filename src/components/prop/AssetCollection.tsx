import { Link } from "@tanstack/react-router";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import type { AssetFilters, IpAsset, Owner } from "@/domain/types";
import { emptyFilters } from "@/domain/types";
import { ConfidencePill, EmptyState, StatusPill } from "./primitives";

interface Props {
  assets: IpAsset[];
  filtered: IpAsset[];
  filters: AssetFilters;
  owners: Owner[];
  onChange: (patch: Partial<AssetFilters>) => void;
  onReset: () => void;
}

const ownerName = (owners: Owner[], id: string) => owners.find((o) => o.id === id)?.name ?? id;

function FilterSelect({
  label,
  value,
  onValueChange,
  options,
}: {
  label: string;
  value: string;
  onValueChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <label className="block">
      <span className="label-eyebrow">{label}</span>
      <Select value={value} onValueChange={onValueChange}>
        <SelectTrigger className="mt-1 h-9 w-full text-sm">
          <SelectValue placeholder={label} />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  );
}

export function AssetCollection({ assets, filtered, filters, owners, onChange, onReset }: Props) {
  const jurisdictions = [...new Set(assets.map((a) => a.jurisdiction))].sort();
  const years = [...new Set(assets.map((a) => a.filingYear))].sort((a, b) => b - a);
  const classes = [...new Set(assets.flatMap((a) => a.niceClasses ?? []))].sort();
  const activeFilterCount = Object.entries(filters).filter(
    ([k, v]) => v !== emptyFilters[k as keyof AssetFilters],
  ).length;

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-border bg-card p-4 shadow-panel">
        <Input
          value={filters.q}
          onChange={(e) => onChange({ q: e.target.value })}
          placeholder="Search marks, titles, serial, registration or application numbers"
          className="h-10"
          aria-label="Search records"
        />
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <FilterSelect
            label="Type"
            value={filters.type}
            onValueChange={(v) => onChange({ type: v as AssetFilters["type"] })}
            options={[
              { value: "all", label: "All types" },
              { value: "trademark", label: "Trademarks" },
              { value: "patent", label: "Patents" },
            ]}
          />
          <FilterSelect
            label="Status"
            value={filters.status}
            onValueChange={(v) => onChange({ status: v as AssetFilters["status"] })}
            options={[
              { value: "all", label: "All statuses" },
              { value: "active", label: "Active" },
              { value: "pending", label: "Pending" },
              { value: "inactive", label: "Inactive" },
            ]}
          />
          <FilterSelect
            label="Recorded owner"
            value={filters.ownerId}
            onValueChange={(v) => onChange({ ownerId: v })}
            options={[{ value: "all", label: "All owners" }, ...owners.map((o) => ({ value: o.id, label: o.name }))]}
          />
          <FilterSelect
            label="Jurisdiction"
            value={filters.jurisdiction}
            onValueChange={(v) => onChange({ jurisdiction: v })}
            options={[{ value: "all", label: "All jurisdictions" }, ...jurisdictions.map((j) => ({ value: j, label: j }))]}
          />
          <FilterSelect
            label="Filing year"
            value={filters.filingYear}
            onValueChange={(v) => onChange({ filingYear: v })}
            options={[{ value: "all", label: "Any year" }, ...years.map((y) => ({ value: String(y), label: String(y) }))]}
          />
          <FilterSelect
            label="Class"
            value={filters.niceClass}
            onValueChange={(v) => onChange({ niceClass: v })}
            options={[{ value: "all", label: "Any class" }, ...classes.map((c) => ({ value: c, label: `Class ${c}` }))]}
          />
          <FilterSelect
            label="Assignments"
            value={filters.assignmentHistory}
            onValueChange={(v) => onChange({ assignmentHistory: v as AssetFilters["assignmentHistory"] })}
            options={[
              { value: "all", label: "Any history" },
              { value: "with", label: "With assignments" },
              { value: "without", label: "No assignments" },
            ]}
          />
          <FilterSelect
            label="Confidence"
            value={filters.confidence}
            onValueChange={(v) => onChange({ confidence: v as AssetFilters["confidence"] })}
            options={[
              { value: "all", label: "Any confidence" },
              { value: "high", label: "High" },
              { value: "medium", label: "Medium" },
              { value: "low", label: "Low" },
            ]}
          />
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <p className="num text-xs text-muted-foreground">
            {filtered.length} of {assets.length} records
            {activeFilterCount > 0 ? ` · ${activeFilterCount} filter${activeFilterCount > 1 ? "s" : ""} applied` : ""}
          </p>
          <Button variant="ghost" size="sm" onClick={onReset} disabled={activeFilterCount === 0}>
            Clear filters
          </Button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No records match these filters"
          body="Widen the filter set or clear it to see the full demo record collection for this entity."
          action={
            <Button variant="outline" size="sm" onClick={onReset}>
              Clear filters
            </Button>
          }
        />
      ) : (
        <>
          {/* Mobile cards */}
          <ul className="space-y-3 lg:hidden">
            {filtered.map((a) => (
              <li key={a.id}>
                <Link
                  to="/asset/$assetId"
                  params={{ assetId: a.id }}
                  className="block rounded-lg border border-border bg-card p-4 shadow-panel transition-colors hover:border-border-strong"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="label-eyebrow">{a.type}</p>
                      <p className="mt-0.5 truncate text-sm font-semibold text-foreground">{a.title}</p>
                    </div>
                    <StatusPill status={a.status} />
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                    <div>
                      <dt className="text-muted-foreground">Recorded owner</dt>
                      <dd className="truncate text-foreground">{ownerName(owners, a.recordedOwnerId)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Jurisdiction</dt>
                      <dd className="truncate text-foreground">{a.jurisdiction}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Number</dt>
                      <dd className="num truncate text-foreground">
                        {a.registrationNumber ?? a.publicationNumber ?? a.serialNumber ?? a.applicationNumber ?? "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Filed</dt>
                      <dd className="num text-foreground">{a.filingDate}</dd>
                    </div>
                  </dl>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <ConfidencePill level={a.confidence} />
                    {a.niceClasses?.length ? (
                      <span className="num text-[11px] text-muted-foreground">Class {a.niceClasses.join(", ")}</span>
                    ) : a.familyId ? (
                      <span className="text-[11px] text-muted-foreground">Family</span>
                    ) : null}
                  </div>
                </Link>
              </li>
            ))}
          </ul>

          {/* Desktop table */}
          <div className="hidden overflow-hidden rounded-lg border border-border bg-card shadow-panel lg:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface/70">
                <tr className="[&>th]:px-3 [&>th]:py-2.5 [&>th]:text-[11px] [&>th]:font-medium [&>th]:uppercase [&>th]:tracking-[0.06em] [&>th]:text-muted-foreground">
                  <th>Type</th>
                  <th>Title / mark</th>
                  <th>Status</th>
                  <th>Recorded owner</th>
                  <th>Jurisdiction</th>
                  <th>Numbers</th>
                  <th>Filed</th>
                  <th>Class / family</th>
                  <th>Confidence</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((a) => (
                  <tr key={a.id} className="border-b border-border last:border-0 transition-colors hover:bg-surface/60">
                    <td className="px-3 py-2.5 capitalize text-muted-foreground">{a.type}</td>
                    <td className="px-3 py-2.5">
                      <Link
                        to="/asset/$assetId"
                        params={{ assetId: a.id }}
                        className="font-medium text-foreground underline-offset-4 hover:text-primary hover:underline"
                      >
                        {a.title}
                      </Link>
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusPill status={a.status} />
                    </td>
                    <td className="px-3 py-2.5 text-muted-foreground">{ownerName(owners, a.recordedOwnerId)}</td>
                    <td className="px-3 py-2.5 text-muted-foreground">{a.jurisdiction}</td>
                    <td className="num px-3 py-2.5 text-xs text-muted-foreground">
                      {[a.serialNumber, a.registrationNumber, a.applicationNumber, a.publicationNumber]
                        .filter(Boolean)
                        .slice(0, 2)
                        .join(" · ") || "—"}
                    </td>
                    <td className="num px-3 py-2.5 text-muted-foreground">{a.filingDate}</td>
                    <td className="num px-3 py-2.5 text-xs text-muted-foreground">
                      {a.niceClasses?.length ? a.niceClasses.join(", ") : a.familyId ? "family" : "—"}
                    </td>
                    <td className="px-3 py-2.5">
                      <ConfidencePill level={a.confidence} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
