import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { AssetStatus, Confidence, StatusBucket } from "@/domain/types";

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("font-semibold tracking-[-0.04em] lowercase text-foreground", className)}>prop</span>
  );
}

export function DemoBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border border-warning/40 bg-warning/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-warning-foreground",
        className,
      )}
    >
      demo data
    </span>
  );
}

const bucketOf = (status: AssetStatus): StatusBucket =>
  status === "registered" || status === "granted" ? "active" : status === "pending" || status === "allowed" ? "pending" : "inactive";

export function StatusPill({ status, className }: { status: AssetStatus; className?: string }) {
  const bucket = bucketOf(status);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium capitalize",
        bucket === "active" && "border-positive/30 bg-positive/10 text-positive",
        bucket === "pending" && "border-warning/35 bg-warning/10 text-warning-foreground",
        bucket === "inactive" && "border-border-strong bg-muted text-muted-foreground",
        className,
      )}
    >
      <span
        className={cn(
          "size-1.5 rounded-full",
          bucket === "active" && "bg-positive",
          bucket === "pending" && "bg-warning",
          bucket === "inactive" && "bg-muted-foreground",
        )}
      />
      {status}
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
      title={`Source confidence: ${level}`}
    >
      {level} confidence
    </span>
  );
}

export function SectionHeading({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      <div>
        <h2 className="text-sm font-semibold tracking-tight text-foreground">{title}</h2>
        {hint ? <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section className={cn("rounded-lg border border-border bg-card p-4 shadow-panel sm:p-5", className)}>{children}</section>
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
    <Link to={to} className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground">
      ← {label}
    </Link>
  );
}
