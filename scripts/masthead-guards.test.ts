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

  it("gives a page that IS home a handler instead of a link", () => {
    const source = read("src/components/prop/AppShell.tsx");
    expect(source).toContain("onHome");
    // Both branches must exist: /account still wants an ordinary link home.
    expect(source).toMatch(/onHome \? \(/);
    expect(source).toMatch(/<Link to="\/"/);
  });
});

describe("the landing page's wordmark", () => {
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
