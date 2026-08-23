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
 * THE ANSWER LEADS, and that is the whole layout. The first version stacked
 * five sections at identical weight and pushed the figure a reader acts on off
 * the bottom of a phone. Here one sentence carries it, the proportion follows,
 * and every other panel is subordinate.
 *
 * WHAT IT REFUSES TO BE. Not a clearance opinion and not a risk score. It
 * counts what the register records and shows every row behind every number;
 * whether a live mark actually bars a new one turns on goods, channels and mark
 * strength under a multi-factor legal test, on evidence prop does not hold.
 * § Out of scope governs it and the note at the foot says so plainly.
 */
import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { Panel } from "./primitives";
import {
  describeLandscape,
  verdictLines,
  type LandscapeResult,
  type LandscapeMark,
} from "@/services/mark-landscape";
import type { StatusBucket } from "@/domain/types";

/** The buckets in the order a reader weighs them: living rights first. */
const BUCKETS: { key: StatusBucket; label: string; bar: string; dot: string }[] = [
  { key: "active", label: "Registered", bar: "bg-positive", dot: "bg-positive" },
  { key: "pending", label: "Pending", bar: "bg-warning", dot: "bg-warning" },
  { key: "inactive", label: "Dead", bar: "bg-border-strong", dot: "bg-muted-foreground" },
  {
    key: "undetermined",
    label: "Undetermined",
    bar: "bg-muted-foreground/40",
    dot: "bg-border-strong",
  },
];

const pct = (part: number, whole: number) => (whole === 0 ? 0 : (part / whole) * 100);

/** Every class filter is "all" plus one code. `undefined` is all. */
type ClassFilter = string | undefined;

export function MarkLandscape({ landscape }: { landscape: LandscapeResult }) {
  const [classFilter, setClassFilter] = useState<ClassFilter>(undefined);

  const total = landscape.marks.length;
  const verdict = verdictLines(landscape);

  /*
   * The filter narrows the LIST, never the verdict. "Is this name taken" is a
   * question about the whole register; "how crowded is my class" is the next
   * one down, and answering the second in the headline would overstate how
   * clear the name is.
   */
  const shown = useMemo(
    () =>
      classFilter
        ? landscape.marks.filter((mark) => mark.niceClasses.includes(classFilter))
        : landscape.marks,
    [landscape.marks, classFilter],
  );
  const shownLive = shown.filter((m) => m.status === "active" || m.status === "pending").length;

  if (total === 0 && landscape.excluded === 0) return null;

  return (
    <div className="space-y-4">
      {/* ---------- the answer ---------- */}
      <Panel>
        <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
          Marks reading “{landscape.term}”
        </p>

        <p className="mt-2.5 text-pretty text-2xl font-semibold leading-[1.22] tracking-tight text-foreground">
          <span className="tabular-nums">{verdict.count}</span>
          <br />
          <span className={cn(landscape.live === 0 ? "text-muted-foreground" : "text-foreground")}>
            <span className="tabular-nums">{verdict.live}</span>
          </span>
        </p>

        {total > 0 ? (
          <>
            {/*
             * One divided bar rather than four cards. The question is a
             * proportion — how much of this field is still alive — and that is
             * what a single bar shows and four separate figures do not.
             */}
            <div
              className="mt-4 flex h-2.5 w-full overflow-hidden rounded-full bg-muted"
              role="img"
              aria-label={BUCKETS.filter((b) => landscape.status[b.key] > 0)
                .map((b) => `${String(landscape.status[b.key])} ${b.label.toLowerCase()}`)
                .join(", ")}
            >
              {BUCKETS.map((bucket) =>
                landscape.status[bucket.key] > 0 ? (
                  <span
                    key={bucket.key}
                    className={cn("spring h-full transition-[width]", bucket.bar)}
                    style={{ width: `${String(pct(landscape.status[bucket.key], total))}%` }}
                  />
                ) : null,
              )}
            </div>

            <dl className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
              {BUCKETS.filter((b) => landscape.status[b.key] > 0 || b.key !== "undetermined").map(
                (bucket) => (
                  <div key={bucket.key} className="flex min-w-0 items-center gap-1.5">
                    <span aria-hidden className={cn("size-1.5 rounded-full", bucket.dot)} />
                    <dt className="text-xs text-muted-foreground">{bucket.label}</dt>
                    <dd className="text-xs font-semibold tabular-nums text-foreground">
                      {landscape.status[bucket.key]}
                    </dd>
                  </div>
                ),
              )}
            </dl>
          </>
        ) : null}

        <p className="mt-3.5 text-pretty text-xs leading-relaxed text-muted-foreground">
          {describeLandscape(landscape)}
        </p>
      </Panel>

      {/* ---------- class filter ---------- */}
      {landscape.classes.length > 1 ? (
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          <ClassChip
            label="All classes"
            count={total}
            selected={classFilter === undefined}
            onSelect={() => setClassFilter(undefined)}
          />
          {landscape.classes.map((entry) => (
            <ClassChip
              key={entry.code}
              label={entry.code}
              count={entry.marks}
              selected={classFilter === entry.code}
              onSelect={() => setClassFilter(classFilter === entry.code ? undefined : entry.code)}
            />
          ))}
        </div>
      ) : null}

      {/* ---------- the rows behind the number ---------- */}
      {total > 0 ? (
        <div>
          {classFilter ? (
            <p className="mb-2 text-xs text-muted-foreground">
              Showing <span className="tabular-nums">{shown.length}</span> in class {classFilter} —{" "}
              <span className="font-medium text-foreground">
                <span className="tabular-nums">{shownLive}</span> live
              </span>
              .
            </p>
          ) : null}

          <Panel className="p-0">
            <ul className="divide-y divide-border">
              {shown.map((mark) => (
                <MarkRow key={mark.assetId} mark={mark} />
              ))}
            </ul>
          </Panel>
        </div>
      ) : null}

      {/* ---------- near misses ---------- */}
      {landscape.nearMisses.length > 0 ? (
        <Panel>
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-sm font-semibold text-foreground">Similar, not counted</h3>
            <span className="text-xs tabular-nums text-muted-foreground">{landscape.excluded}</span>
          </div>
          <p className="mt-1 text-pretty text-xs leading-relaxed text-muted-foreground">
            The index searches loosely, so it also returned these. Their text does not contain “
            {landscape.term}”, so prop does not count them — whether they are close enough to matter
            is a judgement it will not make for you.
          </p>

          <ul className="mt-3 space-y-2">
            {landscape.nearMisses.map((mark) => (
              <li key={mark.assetId} className="flex min-w-0 items-center gap-2.5">
                <span
                  aria-hidden
                  className={cn(
                    "size-1.5 shrink-0 rounded-full",
                    BUCKETS.find((b) => b.key === mark.status)?.dot,
                  )}
                />
                <Link
                  to="/asset/$assetId"
                  params={{ assetId: mark.assetId }}
                  className="min-w-0 flex-1 basis-32 truncate text-sm text-foreground underline-offset-2 hover:underline"
                >
                  {mark.text}
                </Link>
                <span className="shrink-0 text-[11px] text-muted-foreground">
                  {mark.nativeStatus ?? BUCKETS.find((b) => b.key === mark.status)?.label}
                </span>
              </li>
            ))}
          </ul>

          {landscape.excluded > landscape.nearMisses.length ? (
            <p className="mt-3 text-xs text-muted-foreground">
              and{" "}
              <span className="tabular-nums">
                {landscape.excluded - landscape.nearMisses.length}
              </span>{" "}
              more.
            </p>
          ) : null}
        </Panel>
      ) : null}

      <p className="text-pretty text-[11px] leading-relaxed text-muted-foreground">
        US register records from a third-party index, retrieved just now.
        {landscape.truncated
          ? " More marks matched than were retrieved, so this is a floor rather than a total."
          : ""}{" "}
        Shows what is recorded — not whether a name can be registered, and not whether anything
        would be confused with anything else.
      </p>
    </div>
  );
}

function ClassChip({
  label,
  count,
  selected,
  onSelect,
}: {
  label: string;
  count: number;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        "spring-snappy flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] transition-[color,background-color,border-color,transform] active:scale-95",
        selected
          ? "border-primary bg-accent font-medium text-accent-foreground"
          : "border-border bg-card text-foreground hover:border-border-strong",
      )}
    >
      {label}
      <span
        className={cn(
          "tabular-nums",
          selected ? "text-accent-foreground" : "text-muted-foreground",
        )}
      >
        {count}
      </span>
    </button>
  );
}

function MarkRow({ mark }: { mark: LandscapeMark }) {
  const bucket = BUCKETS.find((b) => b.key === mark.status);

  return (
    <li className="flex min-w-0 gap-2.5 px-4 py-3.5">
      <span aria-hidden className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", bucket?.dot)} />
      <div className="min-w-0 flex-1 basis-40">
        <Link
          to="/asset/$assetId"
          params={{ assetId: mark.assetId }}
          className="text-[15px] font-medium text-foreground underline-offset-2 hover:underline"
        >
          {mark.text}
        </Link>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">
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
      <span
        className="max-w-[92px] shrink-0 self-center text-right text-[11px] text-muted-foreground"
        title={mark.nativeStatus}
      >
        {mark.nativeStatus ?? bucket?.label}
      </span>
    </li>
  );
}
