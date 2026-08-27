import { Link } from "@tanstack/react-router";
import { useId, useState } from "react";
import { cn } from "@/lib/utils";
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
import { CONFIDENCE_BASELINE, assetSubtitle, isNotableConfidence } from "./asset-view";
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
  className,
}: {
  label: string;
  value: string;
  onValueChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
  className?: string | undefined;
}) {
  return (
    <label className={cn("block", className)}>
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

/** The cuts that stay on screen. Everything else in `emptyFilters` folds. */
const VISIBLE_FILTER_KEYS = new Set<keyof AssetFilters>(["q", "type", "status"]);

/**
 * How many folded filters are currently in force.
 *
 * Derived from `emptyFilters` rather than a hand-written list, so a filter added
 * later is counted automatically. A filter that is applied but out of sight is
 * the one thing this fold must never produce — the record count above it would
 * be a subset with nothing on screen saying why.
 */
function countFoldedFilters(filters: AssetFilters): number {
  return (Object.keys(emptyFilters) as Array<keyof AssetFilters>).filter(
    (key) => !VISIBLE_FILTER_KEYS.has(key) && filters[key] !== emptyFilters[key],
  ).length;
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
  const moreFiltersId = useId();
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const foldedFilterCount = countFoldedFilters(filters);

  /*
   * A drill-down opens the fold.
   *
   * "Assignment events" and "Unresolved conflict" are metric cards on the
   * profile above, and both apply a filter that lives behind this fold. Landing
   * on a filtered list whose filter is out of sight reads as a wrong count, so
   * the panel reveals itself the moment one is applied — adjusted during render
   * rather than in an effect, so there is no frame showing the closed state.
   * The user can still close it afterwards.
   */
  const [seenFoldedCount, setSeenFoldedCount] = useState(foldedFilterCount);
  if (seenFoldedCount !== foldedFilterCount) {
    setSeenFoldedCount(foldedFilterCount);
    if (foldedFilterCount > 0) setShowMoreFilters(true);
  }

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
          <span className="sr-only">
            Search within this portfolio — marks, titles, numbers, goods, abstracts and classes
          </span>
          {/*
            The field list moved into the label. Spelled out as a placeholder it
            was cut to "Search marks, titles, numbe" on a phone, which told the
            reader less than the short version and looked broken doing it.
          */}
          <Input
            value={filters.q}
            onChange={(e) => onChange({ q: e.target.value })}
            placeholder="Search these records"
            className="h-10 truncate"
            type="search"
          />
        </label>

        {/*
          Three filters, then a fold.

          Ten of them stacked five rows deep on a phone and pushed the records
          themselves — the thing being filtered — entirely off screen. Type and
          status are the two cuts that answer what a reader opens a portfolio
          asking; the other seven are refinements of an answer they do not have
          yet. Nothing is removed, and the button counts what is applied inside
          the fold so a filter can never be silently in force.
        */}
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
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
          {/*
            SORT SPANS THE ROW IT IS ALONE ON. Three controls in a two-column
            grid leaves half a row of white space under Type, so the panel reads
            as two filters and a mistake rather than as a set. It is also a
            different KIND of control — Type and Status narrow the list, Sort
            orders it — so the full width says that as well as squaring the
            grid. The profile's metric grid already completes an odd set for the
            same reason; at `sm:` and up all three fit a row and the span is
            harmless.
          */}
          <FilterSelect
            className="col-span-2 sm:col-span-1"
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

        <button
          type="button"
          onClick={() => setShowMoreFilters((v) => !v)}
          aria-expanded={showMoreFilters}
          aria-controls={moreFiltersId}
          className="mt-3 rounded-sm text-xs font-medium link"
        >
          {showMoreFilters ? "Fewer filters" : "More filters"}
          {foldedFilterCount > 0 ? ` · ${foldedFilterCount} applied` : ""}
        </button>

        <div
          id={moreFiltersId}
          className={cn(
            "gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4",
            showMoreFilters ? "mt-3 grid" : "hidden",
          )}
        >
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
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <p className="num text-xs text-muted-foreground" role="status" aria-live="polite">
            Showing {visible.length} of {assets.length} records
            {activeFilterCount > 0
              ? ` · ${activeFilterCount} filter${activeFilterCount > 1 ? "s" : ""} applied`
              : ""}
          </p>
          {/*
            TWO SIBLINGS, TWO CONTROLS OF THE SAME FOOTPRINT. Export was a
            raised button and Clear was `ghost` — plain text beside it — so one
            of the two things a reader can do to the list looked like an
            afterthought, and on a phone the pair sat at two different weights
            under one hairline. They are the same kind of act: one takes the
            rows away with you, the other puts them back. Export keeps the
            bezel because it produces something; Clear takes an outline of the
            same size rather than nothing at all.

            "Export these 24" rather than "Export 24 as CSV": the format is
            named by the file that arrives, and the COUNT is the part somebody
            checks before pressing it.
          */}
          <div className="flex flex-wrap gap-2">
            {onExport ? (
              <Button variant="outline" size="sm" onClick={onExport}>
                Export these {visible.length}
              </Button>
            ) : null}
            <Button
              variant="outline"
              size="sm"
              onClick={onReset}
              disabled={activeFilterCount === 0}
            >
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
                  className="spring-snappy block rounded-lg border border-border bg-card p-4 shadow-panel transition-[border-color,transform] hover:border-border-strong active:scale-[0.99]"
                >
                  {/*
                    Title on its own row. Given a status chip to compete with it
                    shrank to nothing and broke one word per line — the trap in
                    CLAUDE.md § Design, hit here by a 53-record portfolio whose
                    marks are long.
                  */}
                  <p className="text-sm font-semibold text-foreground">{asset.title}</p>
                  {/*
                    Type, jurisdiction and filing date on one line, and the date
                    only when the register published one. As dl cells they were
                    two of four boxes, and "Filed —" repeated down every card of
                    an index that publishes no filing dates at all.
                  */}
                  <p className="num mt-0.5 text-xs text-muted-foreground">{assetSubtitle(asset)}</p>
                  <dl className="mt-3 grid grid-cols-2 gap-x-3 text-xs">
                    <div className="min-w-0">
                      <dt className="text-muted-foreground">Recorded owner</dt>
                      <dd className="truncate text-foreground">
                        {ownerLabel(owners, asset.recordedOwnerId)}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-muted-foreground">Number</dt>
                      <dd className="num truncate text-foreground">{primaryNumber(asset)}</dd>
                    </div>
                  </dl>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <StatusPill status={asset.status} />
                    {/* Only when it departs from the baseline stated below. */}
                    {isNotableConfidence(asset.confidence) ? (
                      <ConfidencePill level={asset.confidence} />
                    ) : null}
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

          {/*
            Mobile only. The table below has a Confidence column on every row,
            so the baseline needs stating exactly where the chip is conditional.
          */}
          <p className="mt-3 text-xs text-muted-foreground lg:hidden">{CONFIDENCE_BASELINE}</p>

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
                        className="font-medium text-foreground underline-offset-4 hover:underline"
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
