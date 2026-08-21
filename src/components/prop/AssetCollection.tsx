import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { AssetFilters, AssetSortKey, IpAsset, Owner } from "@/domain/types";
import { emptyFilters } from "@/domain/types";
import { ConfidencePill, EmptyState, StatusPill } from "./primitives";

interface Props {
  /** The entity's full canonical collection — the denominator for the count. */
  assets: IpAsset[];
  /** Filtered and sorted rows currently shown. */
  visible: IpAsset[];
  filters: AssetFilters;
  sort: AssetSortKey;
  owners: Owner[];
  onChange: (patch: Partial<AssetFilters>) => void;
  onSort: (key: AssetSortKey) => void;
  onReset: () => void;
  onExport?: (() => void) | undefined;
  /** Owning entity, carried on record links so a live asset can be found again. */
  fromEntityId: string;
}

const ownerLabel = (owners: Owner[], id: string | undefined) =>
  id ? (owners.find((o) => o.id === id)?.name ?? id) : "Unresolved";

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
        {/* The value ellipsises rather than hard-clipping in the narrow
            two-column filter grid at 320px. */}
        <SelectTrigger
          className="mt-1 h-9 w-full text-sm [&>span]:min-w-0 [&>span]:truncate"
          aria-label={label}
        >
          <SelectValue placeholder={label} />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  );
}

const primaryNumber = (a: IpAsset) =>
  a.registrationNumber ?? a.publicationNumber ?? a.applicationNumber ?? "—";

const classesOf = (a: IpAsset) => [...(a.niceClasses ?? []), ...(a.cpcClasses ?? [])];

export function AssetCollection({
  assets,
  visible,
  filters,
  sort,
  owners,
  onChange,
  onSort,
  onReset,
  onExport,
  fromEntityId,
}: Props) {
  const jurisdictions = [...new Set(assets.map((a) => a.jurisdiction))].sort();
  const years = [
    ...new Set(assets.map((a) => a.filingYear).filter((y): y is number => y !== undefined)),
  ].sort((a, b) => b - a);
  const classifications = [...new Set(assets.flatMap(classesOf))].sort();
  const hasUnresolved = assets.some((a) => !a.recordedOwnerId);

  const activeFilterCount = Object.entries(filters).filter(
    ([key, value]) => value !== emptyFilters[key as keyof AssetFilters],
  ).length;

  return (
    <div className="space-y-4">
      <div className="print-hidden rounded-lg border border-border bg-card p-4 shadow-panel">
        <label className="block">
          <span className="sr-only">Search within this portfolio</span>
          <Input
            value={filters.q}
            onChange={(e) => onChange({ q: e.target.value })}
            placeholder="Search marks, titles, numbers, goods, abstracts or classes"
            className="h-10"
            type="search"
          />
        </label>

        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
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
              // Offered only when some asset actually has it, so the filter
              // never promises rows it cannot return.
              ...(assets.some((a) => a.statusBucket === "undetermined")
                ? [{ value: "undetermined", label: "Status undetermined" }]
                : []),
            ]}
          />
          <FilterSelect
            label="Recorded owner"
            value={filters.ownerId}
            onValueChange={(v) => onChange({ ownerId: v })}
            options={[
              { value: "all", label: "All owners" },
              ...owners.map((o) => ({ value: o.id, label: o.name })),
              ...(hasUnresolved ? [{ value: "unresolved", label: "Unresolved — disputed" }] : []),
            ]}
          />
          <FilterSelect
            label="Jurisdiction"
            value={filters.jurisdiction}
            onValueChange={(v) => onChange({ jurisdiction: v })}
            options={[
              { value: "all", label: "All jurisdictions" },
              ...jurisdictions.map((j) => ({ value: j, label: j })),
            ]}
          />
          <FilterSelect
            label="Filing year"
            value={filters.filingYear}
            onValueChange={(v) => onChange({ filingYear: v })}
            options={[
              { value: "all", label: "Any year" },
              ...years.map((y) => ({ value: String(y), label: String(y) })),
            ]}
          />
          <FilterSelect
            label="Class"
            value={filters.classification}
            onValueChange={(v) => onChange({ classification: v })}
            options={[
              { value: "all", label: "Any class" },
              ...classifications.map((c) => ({ value: c, label: c })),
            ]}
          />
          <FilterSelect
            label="Assignments"
            value={filters.assignmentHistory}
            onValueChange={(v) =>
              onChange({ assignmentHistory: v as AssetFilters["assignmentHistory"] })
            }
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
          <FilterSelect
            label="Conflicts"
            value={filters.conflicts}
            onValueChange={(v) => onChange({ conflicts: v as AssetFilters["conflicts"] })}
            options={[
              { value: "all", label: "Any record" },
              { value: "unresolved", label: "Unresolved conflict only" },
            ]}
          />
          <FilterSelect
            label="Sort"
            value={sort}
            onValueChange={(v) => onSort(v as AssetSortKey)}
            options={[
              { value: "filed-desc", label: "Newest filing" },
              { value: "filed-asc", label: "Oldest filing" },
              { value: "title-asc", label: "Title A–Z" },
              { value: "status", label: "Status" },
              { value: "type", label: "Type" },
            ]}
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <p className="num text-xs text-muted-foreground" role="status" aria-live="polite">
            Showing {visible.length} of {assets.length} records
            {activeFilterCount > 0
              ? ` · ${activeFilterCount} filter${activeFilterCount > 1 ? "s" : ""} applied`
              : ""}
          </p>
          <div className="flex flex-wrap gap-2">
            {onExport ? (
              <Button variant="outline" size="sm" onClick={onExport}>
                Export {visible.length} as CSV
              </Button>
            ) : null}
            <Button variant="ghost" size="sm" onClick={onReset} disabled={activeFilterCount === 0}>
              Clear filters
            </Button>
          </div>
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          title="No records match these filters"
          body="Widen the filter set or clear it to see the full record collection for this entity."
          action={
            <Button variant="outline" size="sm" onClick={onReset}>
              Clear filters
            </Button>
          }
        />
      ) : (
        <>
          {/* Mobile: one card per record. */}
          <ul className="space-y-3 lg:hidden">
            {visible.map((asset) => (
              <li key={asset.id}>
                <Link
                  to="/asset/$assetId"
                  params={{ assetId: asset.id }}
                  search={{ from: fromEntityId }}
                  className="block rounded-lg border border-border bg-card p-4 shadow-panel transition-colors hover:border-border-strong"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="label-eyebrow">{asset.type}</p>
                      <p className="mt-0.5 text-sm font-semibold text-foreground">{asset.title}</p>
                    </div>
                    <StatusPill status={asset.status} />
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                    <div className="min-w-0">
                      <dt className="text-muted-foreground">Recorded owner</dt>
                      <dd className="truncate text-foreground">
                        {ownerLabel(owners, asset.recordedOwnerId)}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-muted-foreground">Jurisdiction</dt>
                      <dd className="truncate text-foreground">{asset.jurisdiction}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-muted-foreground">Number</dt>
                      <dd className="num truncate text-foreground">{primaryNumber(asset)}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-muted-foreground">Filed</dt>
                      <dd className="num text-foreground">{asset.filingDate ?? "—"}</dd>
                    </div>
                  </dl>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <ConfidencePill level={asset.confidence} />
                    {classesOf(asset).length ? (
                      <span className="num text-[11px] text-muted-foreground">
                        {classesOf(asset).join(", ")}
                      </span>
                    ) : null}
                    {asset.hasOwnershipConflict ? (
                      <span className="rounded border border-destructive/25 bg-destructive/8 px-1.5 py-0.5 text-[11px] font-medium text-destructive">
                        Owner conflict
                      </span>
                    ) : null}
                  </div>
                </Link>
              </li>
            ))}
          </ul>

          {/* Desktop: dense table. */}
          <div className="hidden overflow-x-auto rounded-lg border border-border bg-card shadow-panel lg:block">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">
                Canonical IP records for this entity, {visible.length} of {assets.length} shown
              </caption>
              <thead className="border-b border-border bg-surface/70">
                <tr className="[&>th]:px-3 [&>th]:py-2.5 [&>th]:text-[11px] [&>th]:font-medium [&>th]:uppercase [&>th]:tracking-[0.06em] [&>th]:text-muted-foreground">
                  <th scope="col">Type</th>
                  <th scope="col">Title / mark</th>
                  <th scope="col">Status</th>
                  <th scope="col">Recorded owner</th>
                  <th scope="col">Jurisdiction</th>
                  <th scope="col">Number</th>
                  <th scope="col">Filed</th>
                  <th scope="col">Class / family</th>
                  <th scope="col">Confidence</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((asset) => (
                  <tr
                    key={asset.id}
                    className="border-b border-border transition-colors last:border-0 hover:bg-surface/60"
                  >
                    <td className="px-3 py-2.5 capitalize text-muted-foreground">{asset.type}</td>
                    <td className="px-3 py-2.5">
                      <Link
                        to="/asset/$assetId"
                        params={{ assetId: asset.id }}
                        search={{ from: fromEntityId }}
                        className="font-medium text-foreground underline-offset-4 hover:text-primary hover:underline"
                      >
                        {asset.title}
                      </Link>
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusPill status={asset.status} />
                    </td>
                    <td className="px-3 py-2.5 text-muted-foreground">
                      {asset.hasOwnershipConflict ? (
                        <span className="text-destructive">Unresolved — sources disagree</span>
                      ) : (
                        ownerLabel(owners, asset.recordedOwnerId)
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-muted-foreground">{asset.jurisdiction}</td>
                    <td className="num px-3 py-2.5 text-xs text-muted-foreground">
                      {primaryNumber(asset)}
                    </td>
                    <td className="num px-3 py-2.5 text-muted-foreground">
                      {asset.filingDate ?? "—"}
                    </td>
                    <td className="num px-3 py-2.5 text-xs text-muted-foreground">
                      {classesOf(asset).length
                        ? classesOf(asset).join(", ")
                        : asset.familyId
                          ? "family"
                          : "—"}
                    </td>
                    <td className="px-3 py-2.5">
                      <ConfidencePill level={asset.confidence} />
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
