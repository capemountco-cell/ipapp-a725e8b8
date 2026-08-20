import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Wordmark } from "./primitives";

const nav = [
  { to: "/", label: "Search" },
  { to: "/saved", label: "Saved" },
  { to: "/register", label: "Register" },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2">
            <Wordmark className="text-lg" />
            <span className="hidden text-[11px] text-muted-foreground sm:inline">IP research &amp; quantification</span>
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

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 pt-5 sm:px-6 sm:pt-8">{children}</main>

      <footer className="border-t border-border bg-surface/50">
        <div className="mx-auto w-full max-w-6xl px-4 py-5 text-xs leading-relaxed text-muted-foreground sm:px-6">
          <Wordmark className="text-xs" /> · All records in this build are seeded demo data for interface evaluation. They are
          not live official register data and are not legal advice.
        </div>
      </footer>
    </div>
  );
}
