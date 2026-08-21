import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useSourceStatus } from "@/hooks/use-ip-data";
import { Wordmark } from "./primitives";

const nav = [
  { to: "/", label: "Search" },
  { to: "/saved", label: "Saved" },
  { to: "/register", label: "Register" },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  // Patents need a key; trademarks do not. The footer states which of the two
  // is actually running rather than claiming coverage the app may not have.
  const { data: status } = useSourceStatus();
  const patentsLive = status?.usptoPatents ?? false;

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
          {patentsLive
            ? "Every record comes from a live register — US trademarks through a third-party index of the USPTO register, US patents and their recorded assignments from the USPTO Open Data Portal. Non-US registers are not searched, so their absence is a coverage gap rather than a finding. Register data may lag the register itself, and nothing here is legal advice."
            : "Every record comes from a live register. US trademarks are searched; US patents are not, because no USPTO patent key is configured — so a patent count of zero means not checked. Non-US registers are not searched either. Nothing here is legal advice."}
        </div>
      </footer>
    </div>
  );
}
