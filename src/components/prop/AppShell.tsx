import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useSourceStatus } from "@/hooks/use-ip-data";
import { demoDataEnabled } from "@/services/data-mode";
import { Wordmark } from "./primitives";

const nav = [
  { to: "/", label: "Search" },
  { to: "/saved", label: "Saved" },
  { to: "/register", label: "Register" },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  // Defaults to "demo" whenever the status check has not resolved, so the
  // footer never claims live coverage the app does not have.
  const { data: status } = useSourceStatus();
  const mode = status?.mode ?? "demo";

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:text-primary-foreground"
      >
        Skip to content
      </a>

      <header className="print-hidden sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2 rounded-sm">
            <Wordmark className="text-lg" />
            <span className="hidden text-[11px] text-muted-foreground sm:inline">
              IP research &amp; quantification
            </span>
          </Link>
          <nav className="flex items-center gap-0.5" aria-label="Main">
            {nav.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                activeOptions={{ exact: item.to === "/" }}
                className="rounded-md px-2.5 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                activeProps={{ className: "bg-secondary text-foreground font-medium" }}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>

      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 pt-5 sm:px-6 sm:pt-8">
        {children}
      </main>

      <footer className="border-t border-border bg-surface/50">
        <div className="mx-auto w-full max-w-6xl px-4 py-5 text-xs leading-relaxed text-muted-foreground sm:px-6">
          <Wordmark className="text-xs" /> ·{" "}
          {!demoDataEnabled
            ? "Records come from live registers only — US patents, their recorded assignments, and US trademarks through a third-party index of the USPTO register. Non-US registers are not searched at all, so their absence is a coverage gap rather than a finding. Register data may lag the register itself, and nothing here is legal advice."
            : mode === "demo"
              ? "Every entity, mark, invention and identifier in this build is fictional demo data seeded for interface evaluation. It is not live USPTO, EUIPO, UKIPO or WIPO data, and nothing here is legal advice."
              : "Some records in this build come from live registers and some are seeded demo data — each screen states which. Register data may lag the register itself, and nothing here is legal advice."}
        </div>
      </footer>
    </div>
  );
}
