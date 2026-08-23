/**
 * Guards on the focus indicator.
 *
 * A missing focus style does not look missing, which is the whole reason this
 * is tested rather than trusted: the browser draws its OWN outline when a
 * control declares none, so the control still lights up when it is tabbed to.
 * It lights up in near-black, about 2px, on the UA's terms — a second
 * indicator sitting beside prop's, not an absent one. The landing page ended up
 * showing three treatments to one press of Tab: the accent ring on the search
 * field and the account button, Chromium's black outline on the advanced-search
 * toggle and the four example chips.
 *
 * The second half is shape. A ring is a box-shadow, so it takes the radius of
 * the element it is drawn on and knows nothing about what that element wraps.
 * The account button was `rounded-lg` around a `rounded-full` avatar and had no
 * padding to put between them, so its box WAS the avatar and its ring drew a
 * rounded square around a circle — outside the avatar's own pale border, three
 * concentric edges on one 36px control with no two the same shape.
 *
 * These are string assertions and cannot prove focus is visible; they prove the
 * specific defences that fixed it are still in place. Measuring a real ring
 * needs a browser, and Playwright is deliberately not a dependency here.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");

describe("focus guards", () => {
  it("defines focus-ring as one treatment, in the ring token", () => {
    const styles = read("src/styles.css");
    const at = styles.indexOf("@utility focus-ring");

    expect(at, "@utility focus-ring is not defined — see this file's header").toBeGreaterThan(-1);

    const body = styles.slice(at, styles.indexOf("}", at) + 1);
    // `outline-none` is the half that removes the UA's own indicator. Without
    // it the ring is added TO the black outline rather than replacing it, which
    // is the same inconsistency wearing a ring.
    expect(body, "focus-ring must replace the UA outline, not sit beside it").toContain(
      "focus-visible:outline-none",
    );
    expect(body).toContain("focus-visible:ring-ring");
  });

  it("gives the masthead account button the avatar's own radius", () => {
    // The sidebar variant is a padded row with a label and stays rounded-lg.
    // The masthead variant has no padding and no label, so its box is exactly
    // the 36px avatar and the ring has to be the avatar's shape.
    const source = read("src/components/prop/AppShell.tsx");
    const trigger = source.slice(
      source.indexOf("function AccountMenu("),
      source.indexOf("</DropdownMenuTrigger>"),
    );

    expect(trigger, "the account trigger must use the shared focus treatment").toContain(
      "focus-ring",
    );
    expect(
      trigger,
      "the masthead account button wraps a rounded-full avatar with no padding, so a rounded-lg ring draws a square around a circle",
    ).toContain("rounded-full");
    // A ring-offset here put 4px of chrome around a 36px control and read as a
    // heavy bezel rather than as an indicator.
    expect(trigger).not.toContain("focus-visible:ring-offset-background");
  });

  it("keeps a focus treatment on every hand-written control on the landing page", () => {
    // The vendored primitives in components/ui carry their own; these are the
    // buttons written by hand, which is where the omission keeps landing.
    const chips = read("src/routes/index.tsx");
    const examples = chips.slice(chips.indexOf("{EXAMPLES.map("));
    expect(examples.slice(0, examples.indexOf("</button>"))).toContain("focus-ring");

    const advanced = read("src/components/prop/AdvancedSearch.tsx");
    // The toggle and the two mode chips.
    expect(advanced.match(/focus-ring/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
  });

  it("offsets the ring only where the control has no padding to clear it with", () => {
    // The advanced-search toggle is inline text, so the element's edge IS the
    // glyphs and an un-offset ring runs through the "A" and the "h". The chips
    // clear their own ring on px-3 py-1 and must not take an offset, or the
    // ring detaches from a pill it is meant to hug.
    const advanced = read("src/components/prop/AdvancedSearch.tsx");
    const toggle = advanced.slice(
      advanced.indexOf('aria-controls="advanced-search"'),
      advanced.indexOf("Advanced search"),
    );
    expect(toggle, "an inline text link needs the ring held off its glyphs").toContain(
      "focus-visible:ring-offset-2",
    );
    // An offset with no colour draws white, which is not this page's ground.
    expect(toggle).toContain("focus-visible:ring-offset-background");
  });
});
