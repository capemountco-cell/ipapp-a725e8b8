/**
 * Guards the landing page's way back to an empty search.
 *
 * The minimal masthead had NO wordmark at all — the row was `justify-end` with
 * only the account menu in it — so the landing page was the one screen in prop
 * with nothing in the top left, which is the first place anybody looks for a
 * way home. Every other screen carries one: the sidebar on desktop, the header
 * bar below `lg`.
 *
 * Two things about the fix are easy to undo by accident, so both are pinned.
 *
 * A `<Link to="/">` cannot do this job on the landing page. That route does not
 * remount when it navigates to itself, so the search on screen survives the one
 * control that means "start again" — and a link has no synchronous moment in
 * which to focus the box.
 *
 * And the focus must be SYNCHRONOUS. iOS refuses to focus an input and raise
 * the keyboard outside a user gesture, and the activation window closes the
 * moment the handler yields; `usePullToSearch` documents the same constraint
 * and calls `focus()` inside its own touch handler for the same reason.
 *
 * String assertions, so they prove the defences are in place rather than that
 * the page behaves — the browser is where that was checked.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");

describe("the minimal masthead", () => {
  it("carries a wordmark, and does not push it off the row", () => {
    const source = read("src/components/prop/AppShell.tsx");
    const row = source.slice(source.indexOf("{minimal ? ("), source.indexOf('<main id="main"'));

    expect(row).toContain("<Wordmark");
    // `justify-end` is how the wordmark was absent: with one child the row had
    // nothing to space, and adding one back without this would stack them.
    expect(row, "the masthead row must space the wordmark against the menu").toContain(
      "justify-between",
    );
  });

  it("has all three states: a reset handler, a link, and nothing", () => {
    const source = read("src/components/prop/AppShell.tsx");
    // A function on the page that IS home; a link on every other minimal page;
    // and nothing on a page already printing the wordmark itself.
    expect(source).toMatch(/typeof home === "function"/);
    expect(source).toMatch(/home === "link"/);
    expect(source).toMatch(/<Link to="\/"/);
  });

  it("keeps a placeholder child when the wordmark is hidden", () => {
    // `justify-between` with one child pushes the account menu to the LEFT.
    // Removing the element rather than emptying it would move the only control
    // on the screen instead of just the one being hidden.
    const source = read("src/components/prop/AppShell.tsx");
    const row = source.slice(source.indexOf("{minimal ? ("), source.indexOf('<main id="main"'));
    expect(row).toContain("<span />");
  });
});

describe("the landing page's wordmark", () => {
  it("appears exactly when the hero stops showing one", () => {
    // The hero renders on `searching ? null : <hero>`, so the masthead takes
    // the inverse. Two wordmarks on one screen is the same fact twice; none is
    // a screen with no way home. `searching` is the one flag that separates
    // them, so both must read it rather than approximating each other.
    const source = read("src/routes/index.tsx");
    expect(source).toContain('home={searching ? goHome : "none"}');
    expect(source, "the hero is still the other half of this pair").toContain(
      "{searching ? null : (",
    );
  });

  it("focuses the box before it changes any state", () => {
    // Order is the whole fix. A `focus()` after a setState — or in an effect —
    // is outside the gesture's activation window and iOS silently declines.
    const source = read("src/routes/index.tsx");
    const handler = source.slice(source.indexOf("function goHome()"));
    const body = handler.slice(0, handler.indexOf("\n  }"));

    expect(body).toContain("searchRef.current?.focus()");
    expect(
      body.indexOf("searchRef.current?.focus()"),
      "focus must come before the first state change",
    ).toBeLessThan(body.indexOf("setQuery"));
  });

  it("clears the query out of the URL as well as the state", () => {
    // Clearing the state while `?q=` stays in the address bar leaves a link
    // that reopens the search somebody just dismissed — and `?q=` is what
    // makes a search shareable, so a stale one is a wrong answer to anybody it
    // is sent to.
    const source = read("src/routes/index.tsx");
    const handler = source.slice(source.indexOf("function goHome()"));
    expect(handler.slice(0, handler.indexOf("\n  }"))).toContain("search: {}");
  });
});

/**
 * ONE WORDMARK ON SCREEN AT A TIME, on an interior route too.
 *
 * `AppShell chrome="minimal"` prints the wordmark in its masthead, so a route
 * that ALSO prints one in its own column shows the same fact twice, eight
 * pixels apart. `/account` did it on all four of its states — the landing
 * page's duplicate-wordmark bug arriving somewhere new.
 *
 * The masthead is also the way back from an interior route, so it is the copy
 * that stays and the page-level one that goes. `home="none"` is only for a page
 * whose HERO is the wordmark, which is the landing page and nothing else.
 */
describe("interior routes under the minimal masthead", () => {
  const minimalRoutes = ["src/routes/account.tsx"];

  it.each(minimalRoutes)("%s does not print a second wordmark", (rel) => {
    const source = read(rel);
    expect(source).toContain('chrome="minimal"');
    expect(source, "the masthead already carries it — see this file's note").not.toContain(
      "<Wordmark",
    );
  });

  it("every state of /account names itself with a heading", () => {
    const source = read("src/routes/account.tsx");
    // One h1 per branch: checking, unreachable, absent, reading the session,
    // signed in, and the login/sign-up form itself.
    const headings = source.match(/<h1/g) ?? [];
    expect(headings.length).toBeGreaterThanOrEqual(6);
  });
});
