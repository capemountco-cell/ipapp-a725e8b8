import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * THE TWO RULES THAT OUTLIVED THE DARK SURFACE.
 *
 * Bird had a third ground for a while — `.instrument`, a dark FIELD a region
 * opted into because it held a figure — and `instrument-guards.test.ts` pinned
 * it. The surface is gone: the profile's metrics and the landscape verdict are
 * both on paper, and a black rectangle dropped into a warm near-white page read
 * as a different object rather than as emphasis.
 *
 * Two of that file's rules are NOT about the dark ground and would have been
 * deleted with it, which is how a live rule loses its only guard:
 *
 *   - a hand-written rule that reads `var(--color-*)` is pinned to `:root`
 *     forever, so it does not follow `.dark`;
 *   - `figure-display` describes the SHAPE of a display figure and must name no
 *     ground of its own.
 *
 * Both are measured off `styles.css` rather than asserted about it.
 */
const styles = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");

describe("token aliases", () => {
  /*
   * `@theme` declares `--color-primary: var(--primary)` once, at `:root`, and
   * CSS resolves a `var()` inside a custom property AT THE POINT OF
   * DECLARATION — so the alias is computed against ROOT's value and never
   * moves again. A subtree that rebinds `--primary` (`.dark`) changes nothing
   * for anything reading it.
   *
   * Tailwind's own utilities are unaffected, because `@theme inline` makes
   * `text-primary` emit `var(--primary)` directly. It was only the rules
   * written by hand in this file that reached for the alias, and every one was
   * pinned to the light theme wherever it appeared — which is why "View
   * records" rendered a light graphite on a dark ground for months with
   * nothing to say so.
   */
  it("never reads a --color-* alias below the block that declares them", () => {
    const themeEnd = styles.indexOf("\n}", styles.indexOf("@theme"));
    expect(themeEnd, "styles.css has no @theme block").toBeGreaterThan(-1);

    const offenders = [...styles.slice(themeEnd).matchAll(/var\(--color-[\w-]+\)/g)].map(
      (m) => m[0],
    );
    expect(offenders, "a hand-written rule reads a frozen alias").toEqual([]);
  });
});

describe("the display figure", () => {
  /*
   * It used to carry a near-white ink AND a 70px white glow in the utility
   * itself, because it was written for a dark ground. A caller on paper sets
   * its own colour and wins — so the glow was the half that survived silently,
   * a white halo behind a near-black numeral, spilling past its cell's
   * hairline onto the next one.
   *
   * The utility may describe the shape of the figure and nothing about the
   * ground it is on.
   */
  it("keeps the ground out of the figure utility", () => {
    const utility = /@utility figure-display \{([^}]*)\}/.exec(styles);
    expect(utility, "figure-display is declared").not.toBeNull();
    expect(utility![1]).not.toMatch(/\bcolor:/);
    expect(utility![1]).not.toMatch(/text-shadow:/);
  });

  /*
   * The shape IS what makes it the light source now: nothing else on a Bird
   * page is set at this weight.
   */
  it("stays a hairline weight with tabular figures", () => {
    const utility = /@utility figure-display \{([^}]*)\}/.exec(styles)![1]!;
    expect(Number(/font-weight:\s*(\d+)/.exec(utility)![1])).toBeLessThanOrEqual(300);
    expect(utility).toMatch(/font-variant-numeric:\s*tabular-nums/);
  });
});
