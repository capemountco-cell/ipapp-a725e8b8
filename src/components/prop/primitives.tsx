import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import type { AssetStatus, Confidence, SourceMode, SourceProvenance } from "@/domain/types";
import { cn } from "@/lib/utils";
import { bucketForStatus } from "@/services/normalize";

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("font-semibold lowercase tracking-[-0.04em] text-foreground", className)}>
      prop
    </span>
  );
}

export function DemoBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border border-warning/40 bg-warning/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-warning-foreground",
        className,
      )}
      title="Every record shown here is seeded illustrative data, not live register data."
    >
      demo data
    </span>
  );
}

const SOURCE_BADGE: Record<SourceMode, { label: string; className: string; title: string }> = {
  demo: {
    label: "demo data",
    className: "border-warning/40 bg-warning/10 text-warning-foreground",
    title: "Every record shown here is seeded illustrative data, not live register data.",
  },
  live: {
    label: "live records",
    className: "border-positive/30 bg-positive/10 text-positive",
    title: "Every record shown here was retrieved from a live register.",
  },
  mixed: {
    label: "mixed sources",
    className: "border-border-strong bg-secondary text-foreground",
    title:
      "Some records here came from a live register and some are seeded demo data. Check each record's contributing sources.",
  },
};

/**
 * States where the records on screen actually came from.
 *
 * Driven by counted provenance rather than a hard-coded flag, so a profile that
 * mixes a live register with seeded data can never be labelled wholly one or
 * the other. Nothing in prop may claim live data it did not retrieve.
 */
export function SourceBadge({
  provenance,
  className,
}: {
  provenance: SourceProvenance;
  className?: string;
}) {
  const badge = SOURCE_BADGE[provenance.mode];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em]",
        badge.className,
        className,
      )}
      title={
        provenance.mode === "mixed"
          ? `${badge.title} ${provenance.liveRecords} live, ${provenance.demoRecords} demo.`
          : badge.title
      }
    >
      {badge.label}
    </span>
  );
}

/**
 * The standing research disclaimer. Shown on every screen that presents
 * quantified output.
 *
 * The provenance sentence is driven by counted records: pass `provenance` and
 * the wording follows the data. Omit it only where no records are on screen.
 */
export function ResearchDisclaimer({
  provenance,
  className,
}: {
  provenance?: SourceProvenance | undefined;
  className?: string;
}) {
  const origin =
    provenance === undefined
      ? "Records in this build may be seeded demo data — check the badge on each screen."
      : provenance.mode === "demo"
        ? "All records shown are seeded demo data."
        : provenance.mode === "live"
          ? "Records shown were retrieved from live registers and may lag the register itself."
          : `${provenance.liveRecords} of ${provenance.liveRecords + provenance.demoRecords} records shown came from live registers; the rest are seeded demo data.`;

  return (
    <p className={cn("text-xs leading-relaxed text-muted-foreground", className)}>
      General research output based on available records. Not a legal opinion, not a determination
      of ownership or validity, and not a substitute for advice from a qualified attorney. {origin}
    </p>
  );
}

/**
 * Up-front disclosure for screens that show no records of their own and so
 * cannot derive provenance from what is in front of the user.
 */
export function SourceDisclosure({
  status,
  className,
}: {
  status: { mode: SourceMode; notes: string[]; demoData?: boolean };
  className?: string;
}) {
  const isDemo = status.mode === "demo";
  // Live-only is the mode that shows real coverage: nothing seeded fills a gap,
  // so what is missing here is genuinely missing.
  const isLiveOnly = status.demoData === false;

  return (
    <div
      className={cn(
        "rounded-md border p-3 text-xs leading-relaxed",
        isDemo
          ? "border-warning/30 bg-warning/10 text-warning-foreground"
          : "border-border bg-surface text-muted-foreground",
        className,
      )}
    >
      <strong className="font-semibold">
        {isDemo ? "Demo data." : isLiveOnly ? "Live sources only." : "Partial live coverage."}
      </strong>{" "}
      {isDemo
        ? "Every entity, mark, invention and identifier in this build is fictional and seeded for interface evaluation. Identifiers use a DEMO- prefix, no live register search runs, and nothing here is legal advice."
        : isLiveOnly
          ? "Seeded demo data is switched off, so only what a live register returns is shown. Anything missing below is a gap in coverage, not a finding. Nothing here is legal advice."
          : "Some sources are live and some are seeded. Nothing here is legal advice."}
      {status.notes.length ? (
        <ul className="mt-1.5 list-disc space-y-0.5 pl-4">
          {status.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function StatusPill({ status, className }: { status: AssetStatus; className?: string }) {
  const bucket = bucketForStatus(status);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium capitalize",
        bucket === "active" && "border-positive/30 bg-positive/10 text-positive",
        bucket === "pending" && "border-warning/35 bg-warning/10 text-warning-foreground",
        bucket === "inactive" && "border-border-strong bg-muted text-muted-foreground",
        // Dashed, not grey: "we could not tell" must not look like "dead".
        bucket === "undetermined" &&
          "border-dashed border-border-strong bg-surface text-foreground",
        className,
      )}
      title={
        bucket === "undetermined"
          ? `Register status could not be resolved (${status})`
          : `Normalized status: ${status} (${bucket})`
      }
    >
      <span
        aria-hidden
        className={cn(
          "size-1.5 rounded-full",
          bucket === "active" && "bg-positive",
          bucket === "pending" && "bg-warning",
          bucket === "inactive" && "bg-muted-foreground",
          bucket === "undetermined" && "bg-border-strong",
        )}
      />
      {status === "unknown" ? "status undetermined" : status}
    </span>
  );
}

export function ConfidencePill({ level, className }: { level: Confidence; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-medium capitalize",
        level === "high" && "border-border-strong bg-secondary text-foreground",
        level === "medium" && "border-border bg-muted text-muted-foreground",
        level === "low" && "border-destructive/25 bg-destructive/8 text-destructive",
        className,
      )}
      title="Source confidence: how many registers corroborate this record and whether they agree on the owner."
    >
      {level} source confidence
    </span>
  );
}

export function SectionHeading({
  title,
  hint,
  action,
  as: Tag = "h2",
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
  as?: "h2" | "h3";
}) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      <div>
        <Tag className="text-sm font-semibold tracking-tight text-foreground">{title}</Tag>
        {hint ? <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section
      className={cn("rounded-lg border border-border bg-card p-4 shadow-panel sm:p-5", className)}
    >
      {children}
    </section>
  );
}

export function KeyValue({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 py-2">
      <dt className="label-eyebrow">{label}</dt>
      <dd className="mt-1 break-words text-sm text-foreground">{children ?? "—"}</dd>
    </div>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-lg border border-dashed border-border-strong bg-surface/60 px-6 py-12 text-center">
      <p className="text-sm font-medium text-foreground">{title}</p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">{body}</p>
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function BackLink({ to, label }: { to: string; label: string }) {
  return (
    <Link
      to={to}
      className="inline-flex items-center gap-1 rounded-sm text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
    >
      <span aria-hidden>←</span> {label}
    </Link>
  );
}

/** Shared loading treatment: a labelled skeleton, never a bare spinner. */
export function LoadingState({ label }: { label: string }) {
  return (
    <div className="space-y-4" role="status" aria-live="polite">
      <p className="text-sm text-muted-foreground">{label}</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 10 }, (_, i) => (
          <div
            key={i}
            className="h-[86px] animate-pulse rounded-lg border border-border bg-surface"
          />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="h-56 animate-pulse rounded-lg border border-border bg-surface" />
        <div className="h-56 animate-pulse rounded-lg border border-border bg-surface" />
      </div>
    </div>
  );
}
