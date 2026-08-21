import { Link } from "@tanstack/react-router";
import { User } from "lucide-react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSourceStatus } from "@/hooks/use-ip-data";
import { Wordmark } from "./primitives";

const nav = [
  { to: "/", label: "Search" },
  { to: "/saved", label: "Saved" },
  { to: "/register", label: "Register" },
] as const;

/**
 * The landing page's only chrome.
 *
 * It carries the same routes as the header nav rather than a shorter list:
 * `/register` is linked from nowhere else in the app, so dropping it here would
 * leave prop's second flow unreachable from the page most people arrive on.
 */
function AccountMenu() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Account and navigation"
          className="rounded-full transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <Avatar className="size-9 border border-border">
            <AvatarFallback className="bg-card text-muted-foreground">
              <User className="size-4" aria-hidden />
            </AvatarFallback>
          </Avatar>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        {nav.map((item) => (
          <DropdownMenuItem key={item.to} asChild>
            <Link to={item.to}>{item.label}</Link>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        {/*
          There is no account to sign in to — prop has no server-side store and
          no auth. The item stays, because that is genuinely useful to know
          before someone saves work they expect to find on another device, but
          it says so rather than opening a form that cannot do anything.
        */}
        <DropdownMenuItem
          onSelect={() =>
            toast("Accounts are not built yet", {
              description:
                "Saved profiles and share links live in this browser only — nothing is stored on a server, so there is nothing to sign in to.",
            })
          }
        >
          Log in or sign up
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function AppShell({
  children,
  chrome = "full",
}: {
  children: ReactNode;
  /**
   * `minimal` drops the header bar and the footer, leaving the account menu as
   * the only chrome. Used by the landing page, which states its own coverage
   * and would otherwise open behind two bands of text explaining the product.
   */
  chrome?: "full" | "minimal";
}) {
  // Patents need a key; trademarks do not. The footer states which of the two
  // is actually running rather than claiming coverage the app may not have.
  const { data: status } = useSourceStatus();
  const patentsLive = status?.usptoPatents ?? false;
  const minimal = chrome === "minimal";

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:text-primary-foreground"
      >
        Skip to content
      </a>

      {minimal ? (
        // In normal flow rather than absolutely positioned: an overlaid control
        // collides with the content at 320px, and this page has to work there.
        <div className="print-hidden mx-auto flex w-full max-w-6xl justify-end px-4 pt-4 sm:px-6">
          <AccountMenu />
        </div>
      ) : (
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
      )}

      <main
        id="main"
        className={
          minimal
            ? "mx-auto w-full max-w-6xl flex-1 px-4 pb-16 sm:px-6"
            : "mx-auto w-full max-w-6xl flex-1 px-4 pb-16 pt-5 sm:px-6 sm:pt-8"
        }
      >
        {children}
      </main>

      {minimal ? null : (
        <footer className="border-t border-border bg-surface/50">
          <div className="mx-auto w-full max-w-6xl px-4 py-5 text-xs leading-relaxed text-muted-foreground sm:px-6">
            <Wordmark className="text-xs" /> ·{" "}
            {patentsLive
              ? "Every record comes from a live register — US trademarks through a third-party index of the USPTO register, US patents and their recorded assignments from the USPTO Open Data Portal. Non-US registers are not searched, so their absence is a coverage gap rather than a finding. Register data may lag the register itself, and nothing here is legal advice."
              : "Every record comes from a live register. US trademarks are searched; US patents are not, because no USPTO patent key is configured — so a patent count of zero means not checked. Non-US registers are not searched either. Nothing here is legal advice."}
          </div>
        </footer>
      )}
    </div>
  );
}
