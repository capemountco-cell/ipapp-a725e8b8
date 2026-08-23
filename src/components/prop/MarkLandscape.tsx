/**
 * Every mark reading a term, and the state of each — the "is this name taken?"
 * screen.
 *
 * WHAT IT IS FOR. Somebody weighing up a name wants to see the field at once:
 * how many marks read it, how many are still live, which classes they sit in,
 * who holds them. Resolving the term to a COMPANY answered a question they did
 * not ask, and the eighteen owners it offered for "Pixate" — Pirate Mike's,
 * Captain Sundae, AMPLIFY SNACK BRANDS — were the fuzzy tail of the index's
 * search presented as matches.
 *
 * WHAT IT REFUSES TO BE. Not a clearance opinion and not a risk score. It
 * counts what the register records and shows every row behind every number;
 * whether a live mark actually bars a new one turns on goods, channels and mark
 * strength under a multi-factor legal test, on evidence prop does not hold.
 * § Out of scope governs it and the note at the foot says so plainly.
 */
import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { Panel, SectionHeading } from "./primitives";
import {
  describeLandscape,
  type LandscapeResult,
  type LandscapeMark,
} from "@/services/mark-landscape";
import type { StatusBucket } from "@/domain/types";

/** The four buckets in the order a reader weighs them: living rights first. */
const BUCKETS: { key: StatusBucket; label: string; bar: string; dot: string }[] = [
  { key: "active", label: "Registered", bar: "bg-positive", dot: "bg-positive" },
  { key: "pending", label: "Pending", bar: "bg-warning", dot: "bg-warning" },
  { key: "inactive", label: "Dead", bar: "bg-muted-foreground/40", dot: "bg-muted-foreground" },
  {
    key: "undetermined",
    label: "Undetermined",
    bar: "bg-border-strong",
    dot: "bg-border-strong",
  },
];

const pct = (part: number, whole: number) => (whole === 0 ? 0 : (part / whole) * 100);

export function MarkLandscape({ landscape }: { landscape: LandscapeResult }) {
  const total = landscape.marks.length;
  if (total === 0 && landscape.excluded === 0) return null;

  return (
    <Panel className="min-w-0">
      <SectionHeading
        title={`Marks reading “${landscape.term}”`}
        hint={describeLandscape(landscape)}
      />

      {total > 0 ? (
        <>
          {/*
           * One bar rather than four cards. The question is a proportion — how
           * much of this field is still alive — and a proportion is what a
           * single divided bar shows and four figures do not.
           */}
          <div
            className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted"
            role="img"
            aria-label={BUCKETS.filter((b) => landscape.status[b.key] > 0)
              .map((b) => `${String(landscape.status[b.key])} ${b.label.toLowerCase()}`)
              .join(", ")}
          >
            {BUCKETS.map((bucket) =>
              landscape.status[bucket.key] > 0 ? (
                <span
                  key={bucket.key}
                  className={cn("h-full", bucket.bar)}
                  style={{
                    width: `${String(pct(landscape.status[bucket.key], total))}%`,
                    transition: "width 600ms var(--ease-spring)",
                  }}
                />
              ) : null,
            )}
          </div>

          <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5">
            {BUCKETS.map((bucket) => (
              <div key={bucket.key} className="flex min-w-0 items-center gap-1.5">
                <span aria-hidden className={cn("size-1.5 rounded-full", bucket.dot)} />
                <dt className="text-xs text-muted-foreground">{bucket.label}</dt>
                <dd className="text-xs font-semibold tabular-nums text-foreground">
                  {landscape.status[bucket.key]}
                </dd>
              </div>
            ))}
          </dl>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Breakdown
              title="Classes"
              hint="A mark filed in three classes counts in each, so these need not sum to the mark count."
              rows={landscape.classes.map((c) => ({ label: `Class ${c.code}`, count: c.marks }))}
            />
            <Breakdown
              title="Recorded owners"
              hint="As the register writes the name."
              rows={landscape.owners.map((o) => ({ label: o.name, count: o.marks }))}
            />
          </div>

          <ul className="mt-4 divide-y divide-border border-t border-border">
            {landscape.marks.map((mark) => (
              <MarkRow key={mark.assetId} mark={mark} />
            ))}
          </ul>
        </>
      ) : null}

      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
        Based on available records in a third-party index of the US register, retrieved just now.
        {landscape.truncated
          ? " More marks matched than were retrieved, so this is a floor rather than a total."
          : ""}{" "}
        It shows what is recorded — not whether a name can be registered, and not whether anything
        would be confused with anything else. Those turn on goods, trade channels and mark strength,
        and are a lawyer&rsquo;s call.
      </p>

      {landscape.excludedSample.length > 0 ? (
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          Not counted, because the text does not contain &ldquo;{landscape.term}&rdquo;:{" "}
          <span className="text-foreground">{landscape.excludedSample.join(", ")}</span>
          {landscape.excluded > landscape.excludedSample.length
            ? ` and ${String(landscape.excluded - landscape.excludedSample.length)} more.`
            : "."}
        </p>
      ) : null}
    </Panel>
  );
}

function MarkRow({ mark }: { mark: LandscapeMark }) {
  const bucket = BUCKETS.find((b) => b.key === mark.status);

  return (
    <li className="flex min-w-0 items-baseline gap-3 py-2.5">
      <span aria-hidden className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", bucket?.dot)} />
      <div className="min-w-0 flex-1 basis-48">
        <Link
          to="/asset/$assetId"
          params={{ assetId: mark.assetId }}
          className="text-sm font-medium text-foreground underline-offset-2 hover:underline"
        >
          {mark.text}
        </Link>
        <p className="truncate text-xs text-muted-foreground">
          {mark.owner ?? "owner not recorded"}
          {mark.niceClasses.length > 0 ? ` · class ${mark.niceClasses.join(", ")}` : ""}
          {mark.filingYear ? ` · filed ${String(mark.filingYear)}` : ""}
        </p>
      </div>
      {/*
       * The register's own wording, not just the bucket. "Renewed Post Reg."
       * and "Section 8 and 15 — Accepted" are both live and neither contains a
       * word that says so; showing only "Registered" would hide which.
       */}
      <span className="shrink-0 text-right text-xs text-muted-foreground" title={mark.nativeStatus}>
        {mark.nativeStatus ?? bucket?.label}
      </span>
    </li>
  );
}

/** A compact CSS bar list. Recharts is reserved for the filing time series. */
function Breakdown({
  title,
  hint,
  rows,
}: {
  title: string;
  hint: string;
  rows: { label: string; count: number }[];
}) {
  if (rows.length === 0) return null;
  const top = rows.slice(0, 5);
  const max = Math.max(...top.map((r) => r.count), 1);

  return (
    <div className="min-w-0">
      <h3 className="text-xs font-semibold tracking-tight text-foreground">{title}</h3>
      <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{hint}</p>
      <ul className="mt-2 space-y-1.5">
        {top.map((row) => (
          <li key={row.label} className="min-w-0">
            <div className="flex min-w-0 items-baseline justify-between gap-2">
              <span className="truncate text-xs text-foreground">{row.label}</span>
              <span className="shrink-0 text-xs font-medium tabular-nums text-muted-foreground">
                {row.count}
              </span>
            </div>
            <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-muted">
              <span
                className="block h-full rounded-full bg-accent/60"
                style={{
                  width: `${String(pct(row.count, max))}%`,
                  transition: "width 600ms var(--ease-spring)",
                }}
              />
            </div>
          </li>
        ))}
      </ul>
      {rows.length > top.length ? (
        <p className="mt-1.5 text-[11px] text-muted-foreground">
          and {rows.length - top.length} more
        </p>
      ) : null}
    </div>
  );
}
