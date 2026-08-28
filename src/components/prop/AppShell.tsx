import { Link } from "@tanstack/react-router";
import { Bell, Bookmark, FilePlus2, Search, User, type LucideIcon } from "lucide-react";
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
import { useAccount } from "@/hooks/use-account";
import { useSiteSettings, useSourceStatus } from "@/hooks/use-ip-data";
import { cn } from "@/lib/utils";
import { CoverageNote, ResearchDisclaimer, BirdGlyph, Wordmark } from "./primitives";

/**
 * Grouped rather than flat: prop does two different jobs, and a three-item row
 * gave no hint which of them "Register" belongs to.
 *
 * `to` is a union of literals rather than `string` so the typed Link keeps
 * checking these paths against the generated route tree.
 */
type NavItem = {
  to: "/" | "/saved" | "/watching" | "/register";
  label: string;
  icon: LucideIcon;
  /**
   * Present but not yet reachable from the nav.
   *
   * The ROUTE stays — `/register` still builds, still renders, and is still
   * linked from the flows that hand off to it. Only the way in from the menu is
   * closed, which is what makes this a deliberate hold rather than a removal:
   * deleting the entry would lose the fact that the flow exists at all, and
   * nothing in the app would say it is coming.
   *
   * A disabled row with no explanation reads as broken instead of as
   * forthcoming, so the label carries "Soon" wherever it renders.
   */
  soon?: boolean;
};

const navGroups: ReadonlyArray<{ label: string; items: readonly NavItem[] }> = [
  {
    label: "Research",
    items: [
      { to: "/", label: "Search", icon: Search },
      { to: "/saved", label: "Saved", icon: Bookmark },
      /*
        WATCHING SHIPPED WITHOUT A WAY IN, WHICH IS THE BELL'S OWN LESSON
        ARRIVING ONE LEVEL UP. The control went onto the record surfaces and
        the route was built to list what a browser watches — and nothing in the
        nav pointed at it, so the only way back to your own watches was to
        remember the address. A feature that is live, correct and unreachable
        is indistinguishable from one that was never built.

        It sits directly after Saved because the two answer the same question
        from different directions: what did I keep, and what am I being told
        about.
      */
      { to: "/watching", label: "Watching", icon: Bell },
    ],
  },
  {
    label: "Prepare",
    /*
      "Protect your brand" rather than "Register a mark": the flow prepares an
      application a human reviews and files, and § Product keeps that secondary
      to research. Naming the OUTCOME rather than the filing step also stops the
      label promising an action prop does not perform — it never files anything.
    */
    items: [{ to: "/register", label: "Protect your brand", icon: FilePlus2, soon: true }],
  },
];

const nav = navGroups.flatMap((group) => group.items);

/**
 * The account row in the menu.
 *
 * FOUR STATES, AND ONLY ONE OF THEM IS "NO". Signed in, signed out, no account
 * service attached, and — the one that was missing — prop has not established
 * which of those is true yet, or asked and could not find out.
 *
 * The refusal used to be synchronous, from a build-time flag that cannot see a
 * host's runtime configuration, so a working deployment toasted "this
 * deployment has no account service attached" every time somebody reached for
 * the login. While the answer is outstanding this now links to `/account` and
 * says nothing, because the row has to do something and a link that resolves
 * into a real answer is better than a sentence that might be false.
 */
function AccountItem() {
  const { account, loading, configured } = useAccount();

  if (configured === "absent") {
    return (
      <DropdownMenuItem
        onSelect={() =>
          toast("Accounts are unavailable just now", {
            description:
              "Accounts are unavailable just now, so saved research stays in this browser. Search, research and profiles are unaffected \u2014 try again later.",
          })
        }
      >
        Log in or sign up
      </DropdownMenuItem>
    );
  }

  return (
    <DropdownMenuItem asChild>
      <Link to="/account">
        {loading || configured === "checking"
          ? "Account"
          : account
            ? `Signed in as ${account.username}`
            : "Log in or sign up"}
      </Link>
    </DropdownMenuItem>
  );
}

/**
 * The landing page's only chrome.
 *
 * It carries the same routes as the header nav rather than a shorter list:
 * `/register` is linked from nowhere else in the app, so dropping it here would
 * leave prop's second flow unreachable from the page most people arrive on.
 */
function AccountMenu({ onDark = false }: { onDark?: boolean }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Account and navigation"
          /*
            THE RADIUS BELONGS TO THE VARIANT, BECAUSE THE TWO VARIANTS ARE NOT
            THE SAME SHAPE — and a ring follows the radius of whatever it is
            drawn on, not the radius of what that thing contains.

            On the sidebar this button is a padded ROW with a text label beside
            the avatar, so `rounded-lg` describes it exactly. On the masthead
            there is no padding and no label: the button's box IS the avatar,
            36px square, and `rounded-lg` therefore drew a rounded SQUARE ring
            around a circle, outside the avatar's own pale border. Three
            concentric edges, no two the same shape, on the one control that
            sits alone at the top of the landing page.

            The ring also drops to the `ring-1` with no offset that every
            vendored control here uses. At `ring-2 ring-offset-2` it read as a
            heavy dark bezel rather than as an indicator — 4px of chrome around
            a 36px control, which is what made the mismatch impossible to miss
            once it was there and easy to mistake for a border.
          */
          className={cn(
            "focus-ring flex w-full items-center gap-2.5 transition-colors",
            onDark
              ? "rounded-lg px-2 py-1.5 text-sm text-sidebar-muted hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:ring-sidebar-muted"
              : "w-auto rounded-full hover:opacity-80",
          )}
        >
          <Avatar className={cn("size-9 shrink-0", onDark ? "" : "border border-border")}>
            <AvatarFallback
              className={
                onDark ? "bg-sidebar-accent text-sidebar-muted" : "bg-card text-muted-foreground"
              }
            >
              <User className="size-4" aria-hidden />
            </AvatarFallback>
          </Avatar>
          {onDark ? <span>Account</span> : null}
        </button>
      </DropdownMenuTrigger>
      {/*
        `sideOffset` and an explicit width: with neither, the panel opened
        upward across the masthead and covered the wordmark, and stretched to
        whatever width the viewport allowed rather than its own content.
      */}
      <DropdownMenuContent align="end" side="bottom" sideOffset={8} className="w-56">
        {nav.map((item) =>
          item.soon ? (
            /*
              `disabled` rather than a Link that goes nowhere: Radix stops the
              selection, sets `aria-disabled` and removes it from the keyboard
              order, so the row is inert to a pointer and to a screen reader
              alike. A styled-but-clickable item would still navigate.
            */
            <DropdownMenuItem key={item.to} disabled className="justify-between">
              {item.label}
              <span className="text-[11px] text-muted-foreground">Soon</span>
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem key={item.to} asChild>
              <Link to={item.to}>{item.label}</Link>
            </DropdownMenuItem>
          ),
        )}
        <DropdownMenuSeparator />
        <AccountItem />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function AppShell({
  children,
  chrome = "full",
  home = "link",
  surface = "page",
}: {
  children: ReactNode;
  /**
   * `minimal` drops the header bar and the footer, leaving the account menu as
   * the only chrome. Used by the landing page, which states its own coverage
   * and would otherwise open behind two bands of text explaining the product.
   */
  chrome?: "full" | "minimal";
  /**
   * What the masthead wordmark IS on this page. Three states, because there are
   * three genuinely different answers:
   *
   * - `"link"` (the default) — an ordinary link home. Right everywhere.
   * - a FUNCTION — a button that resets the page it is on. The landing route
   *   does not remount when it navigates to itself, so a link would leave the
   *   search on screen after pressing the one control that means "start
   *   again"; and the tap has a second job, focusing the box, which must happen
   *   SYNCHRONOUSLY inside the handler or iOS declines to raise the keyboard,
   *   exactly as `usePullToSearch` documents.
   * - `"none"` — nothing at all, for a page ALREADY showing the wordmark. The
   *   landing page's empty state prints it at 60px in the middle of the screen,
   *   and a second one 8px above it is the same fact twice — the profile
   *   header's "Media Temple, Inc. (legal) · MEDIA TEMPLE, INC. (legal)"
   *   arriving in the masthead. It appears the moment results push that hero
   *   away, which is the moment a way home starts being worth having.
   */
  home?: (() => void) | "link" | "none";
  /**
   * WHICH GROUND THIS PAGE IS ON, AND THE RULE IS ONE LINE: light is where a
   * NUMBER is, paper is where a SENTENCE is.
   *
   * `"page"` is silver with white panels — every screen a reader reads on.
   * `"instrument"` is the void with a drifting field behind it, for a screen
   * whose subject is a FIGURE rather than a document. The landing page is the
   * one whole page that qualifies: it holds no register prose at all, only the
   * input and what has been searched.
   *
   * It is a TOKEN REBIND rather than a second component set — see THE
   * INSTRUMENT SURFACE in `styles.css`. Every panel, chip and control inside is
   * the same component rendering against a dark ground, which is what keeps
   * this from becoming two of everything.
   */
  surface?: "page" | "instrument";
}) {
  // Patents need a key; trademarks do not. The footer states which of the two
  // is actually running rather than claiming coverage the app may not have.
  const { data: status } = useSourceStatus();
  const patentsLive = status?.usptoPatents ?? false;
  const settings = useSiteSettings();
  const minimal = chrome === "minimal";
  const instrument = surface === "instrument";

  return (
    <div
      className={cn(
        "flex min-h-screen flex-col bg-background",
        instrument && "instrument overflow-hidden",
      )}
    >
      {/*
        THE FIELD IS THREE BLURRED RADIALS AND NOTHING ELSE, and that is a
        decision rather than a shortcut: a WebGL context, a shader and the
        library that draws them buy nothing a 46px blur does not already do,
        and they cost a GPU on every phone that opens the page. `aria-hidden`
        because it is a ground, and it sits on a negative z-index so nothing
        inside has to be lifted above it.
      */}
      {instrument ? (
        <>
          <div className="instrument-field" aria-hidden>
            <i />
            <i />
            <i />
          </div>
          <div className="instrument-grain" aria-hidden />
        </>
      ) : null}
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:text-primary-foreground"
      >
        Skip to content
      </a>

      {minimal ? (
        /*
          In normal flow rather than absolutely positioned: an overlaid control
          collides with the content at 320px, and this page has to work there.

          `pb-5` is the separation, and it is not decoration. With only `pt-4`
          the row was exactly as tall as the avatar, so the avatar's bottom edge
          and the search field's top edge landed on the same pixel — two
          circular controls touching at the same right margin, which reads as
          one overlapping the other rather than as a masthead above a search
          box.
        */
        <div className="print-hidden mx-auto flex w-full max-w-6xl items-center justify-between px-6 pb-6 pt-5 sm:px-8">
          {/*
            THE WORDMARK WAS MISSING FROM THIS ROW ENTIRELY, and the row was
            `justify-end` to hide it. Every other screen carries one — the
            sidebar on desktop, the header bar below `lg` — so the landing page
            was the one place with no way back to an empty search, and the top
            left of a page is the first place anybody looks for it.
          */}
          {/*
            An empty `<span>` rather than nothing when the wordmark is hidden:
            `justify-between` with one child pushes the account menu to the
            LEFT, so removing the element would move the only control on the
            screen rather than just the one being hidden.
          */}
          {typeof home === "function" ? (
            <button type="button" onClick={home} className="focus-ring rounded-sm">
              <span className="flex items-center gap-1.5">
                <BirdGlyph className="size-[18px]" />
                <Wordmark className="text-xl" />
              </span>
              <span className="sr-only">Start a new search</span>
            </button>
          ) : home === "link" ? (
            <Link to="/" className="focus-ring rounded-sm">
              <span className="flex items-center gap-1.5">
                <BirdGlyph className="size-[18px]" />
                <Wordmark className="text-xl" />
              </span>
            </Link>
          ) : (
            <span />
          )}
          <AccountMenu />
        </div>
      ) : null}

      {minimal ? (
        <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-6 pb-24 sm:px-8">
          {children}
        </main>
      ) : (
        <div className="flex flex-1 flex-col lg:flex-row">
          {/*
            The sidebar is desktop-only. Below `lg` it becomes a slim bar with
            the same destinations inside the account menu — a drawer would be
            more chrome to open before reaching a screen that is mostly one
            scrolling column anyway.
          */}
          {/*
            `self-start` + a fixed height are both required: a flex child
            stretches to the row's full height by default, and a sticky element
            as tall as its scroll container has nowhere to stick — the nav would
            scroll away on every long profile.
          */}
          <aside
            className="print-hidden sticky top-0 hidden h-svh w-60 shrink-0 flex-col self-start overflow-y-auto bg-sidebar px-3 py-4 text-sidebar-foreground lg:flex"
            aria-label="Main"
          >
            <Link to="/" className="mb-7 flex items-center gap-2 rounded-sm px-2">
              <span className="flex items-center gap-1.5">
                <BirdGlyph className="size-[18px] text-sidebar-foreground" />
                <Wordmark className="text-xl text-sidebar-foreground" />
              </span>
            </Link>

            <nav className="flex flex-1 flex-col gap-6">
              {navGroups.map((group) => (
                <div key={group.label}>
                  <p className="label-eyebrow px-2 pb-1.5 text-sidebar-muted">{group.label}</p>
                  <ul className="space-y-0.5">
                    {group.items.map((item) => (
                      <li key={item.to}>
                        {item.soon ? (
                          /*
                            Not a Link at all. Disabling a link's appearance
                            leaves it navigable by keyboard and by a middle
                            click; a span is inert by construction, and
                            `aria-disabled` says so rather than leaving the row
                            silently unexplained.
                          */
                          <span
                            aria-disabled="true"
                            className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm text-sidebar-muted opacity-55"
                          >
                            <item.icon className="size-4 shrink-0" aria-hidden />
                            <span className="min-w-0 truncate">{item.label}</span>
                            <span className="ml-auto shrink-0 text-[11px]">Soon</span>
                          </span>
                        ) : (
                          <Link
                            to={item.to}
                            activeOptions={{ exact: item.to === "/" }}
                            className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm text-sidebar-muted transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
                            activeProps={{
                              className: "bg-sidebar-accent text-sidebar-foreground font-medium",
                            }}
                          >
                            <item.icon className="size-4 shrink-0" aria-hidden />
                            {item.label}
                          </Link>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </nav>

            <div className="mt-4 border-t border-sidebar-border pt-3">
              <AccountMenu onDark />
            </div>
          </aside>

          <header // Opaque, not translucent: `backdrop-blur` over a scrolling page smeared
            // the content behind it into a grey band that read as a rendering fault.
            className="print-hidden sticky top-0 z-40 flex h-14 items-center justify-between gap-4 border-b border-border bg-background px-4 sm:px-6 lg:hidden"
          >
            <Link to="/" className="flex items-center gap-2 rounded-sm">
              <span className="flex items-center gap-1.5">
                <BirdGlyph className="size-4" />
                <Wordmark className="text-lg" />
              </span>
            </Link>
            <AccountMenu />
          </header>

          <div className="flex min-w-0 flex-1 flex-col">
            <main
              id="main"
              className="mx-auto w-full max-w-5xl flex-1 px-6 pb-24 pt-7 sm:px-8 sm:pt-10"
            >
              {children}
            </main>

            <footer className="border-t border-border">
              <div className="mx-auto w-full max-w-5xl px-4 py-5 sm:px-6">
                {/*
                  One line, with the specifics one tap away. The full paragraph
                  ran to six lines on a phone and repeated on every interior
                  screen, so it was scrolled past rather than read — which is
                  the opposite of what a standing disclosure is for.
                */}
                <details className="group text-xs leading-relaxed text-muted-foreground">
                  <summary className="cursor-pointer list-none transition-colors hover:text-foreground">
                    <Wordmark className="text-xs" />{" "}
                    {patentsLive
                      ? "· US trademarks and patents, live from USPTO. Nothing here is legal advice."
                      : "· US trademarks live from USPTO; patents unavailable just now. Nothing here is legal advice."}{" "}
                    <span className="underline decoration-border underline-offset-4 group-open:hidden">
                      What is covered
                    </span>
                    <span className="hidden underline decoration-border underline-offset-4 group-open:inline">
                      Show less
                    </span>
                  </summary>
                  <p className="mt-2 max-w-3xl">
                    {patentsLive
                      ? "Every record comes from a live register — US trademarks through a third-party index of the USPTO register, US patents and their recorded assignments from the USPTO Open Data Portal. Non-US registers are not searched, so their absence is a coverage gap rather than a finding. Register data may lag the register itself."
                      : "Every record comes from a live register. US trademarks are searched; the US patent register could not be reached just now, so a patent count of zero there means not checked rather than none. Non-US registers are not searched either."}
                  </p>

                  {/*
                    The standing legal disclosure, in full.

                    The summary line above compresses it to "Nothing here is
                    legal advice", which is the part that has to be readable
                    without opening anything. The full sentence names the three
                    specific things prop is not — a legal opinion, a
                    determination of ownership, a determination of validity —
                    and those distinctions are the ones that matter to a reader
                    acting on a profile. They belong on every screen, including
                    the ones that show no records of their own and so cannot
                    carry the per-page disclaimer.
                    No `provenance` prop: the footer has no records in front of
                    it to derive one from, and asserting an origin it did not
                    count is the thing this component exists to prevent.
                  */}
                  <ResearchDisclaimer className="mt-2 max-w-3xl" />
                </details>

                {/*
                  THE DETAILED COVERAGE NOTE, WHEN THE OPERATOR TURNS IT ON.

                  It used to render inline on the landing and again on /saved,
                  saying almost exactly what the line above already says. Hiding
                  it loses no disclosure: the summary here states the coverage
                  and the legal-advice caveat on every screen, and this is the
                  long form rather than the only form. Off by default, and
                  `/aaravos` is where it goes back on.
                */}
                {settings.coverage_note_in_footer && status ? (
                  <CoverageNote status={status} className="mt-4 text-left" />
                ) : null}
              </div>
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}
