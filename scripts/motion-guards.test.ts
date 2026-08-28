/**
 * Guards on the motion system.
 *
 * Both of these fail silently, which is why they are tested rather than trusted.
 *
 * A `linear()` easing whose final stop is not exactly 1 leaves every element it
 * animates parked short of its target — a progress bar that stops at 99.8% of
 * its width, a panel that never quite finishes opening. Nothing errors and the
 * shortfall is too small to notice one element at a time.
 *
 * And the global reduced-motion rule collapses an infinite animation to a
 * single 0.001ms pass rather than removing it, which parks it on its FINAL
 * frame: the travelling band ends up off the right edge of a track that then
 * reads as empty, and the shimmer leaves its text transparent because the
 * gradient it was clipped from never moved. A reader who asked for less motion
 * gets a blank screen instead of a still one.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const styles = readFileSync(path.join(root, "src/styles.css"), "utf8");

/** The `linear(...)` body of one custom property, whitespace collapsed. */
function easingBody(token: string): string {
  const at = styles.indexOf(`--${token}:`);
  expect(at, `--${token} is not defined`).toBeGreaterThan(-1);
  const open = styles.indexOf("linear(", at);
  expect(open, `--${token} is not a linear() curve`).toBeGreaterThan(-1);
  const close = styles.indexOf(")", open);
  return styles
    .slice(open + "linear(".length, close)
    .replace(/\s+/g, " ")
    .trim();
}

describe("spring easing curves", () => {
  for (const token of ["ease-spring", "ease-spring-snappy"]) {
    it(`--${token} lands exactly on its target`, () => {
      const stops = easingBody(token).split(",");
      const last = stops.at(-1)!.trim();

      expect(last, `--${token} last stop`).toMatch(/^1 100%$/);
    });

    it(`--${token} starts at zero and rises`, () => {
      const stops = easingBody(token).split(",");
      expect(stops[0]!.trim()).toMatch(/^0 0%$/);
      // More than a handful of samples, or it is a polyline pretending to be a
      // spring — the overshoot needs resolution to read as one.
      expect(stops.length).toBeGreaterThan(12);
    });

    it(`--${token} overshoots, but not enough to read as a toy`, () => {
      const peak = Math.max(
        ...easingBody(token)
          .split(",")
          .map((stop) => Number(stop.trim().split(" ")[0])),
      );
      // A curve that never passes 1 is an ease-out, not a spring. Past ~1.1 it
      // stops reading as weight and starts reading as bounce, which is the
      // wrong register for a research terminal.
      expect(peak).toBeGreaterThan(1);
      expect(peak).toBeLessThan(1.1);
    });
  }
});

describe("reduced motion", () => {
  const reduced = styles.slice(styles.indexOf("@media (prefers-reduced-motion: reduce)"));

  it("still collapses transitions and animations globally", () => {
    expect(reduced).toMatch(/animation-duration:\s*0\.001ms\s*!important/);
    expect(reduced).toMatch(/transition-duration:\s*0\.001ms\s*!important/);
  });

  /*
   * THE LIST IS DERIVED, NOT HELD — and that is a correction. It used to be
   * two names written here by hand, so the drifting instrument field became a
   * third infinite animation with nothing requiring it to rest anywhere. A
   * lexicon always misses one; this reads every `animation:` shorthand that
   * says `infinite` and demands each one name a selector inside the
   * reduced-motion block.
   */
  const infinite = [
    ...styles.matchAll(
      /(?:@utility\s+([\w-]+)|([.#][\w-][^{;}]*))\s*\{[^}]*animation:[^;}]*\binfinite\b/g,
    ),
  ].map((match) => (match[1] ? `.${match[1]}` : (match[2] ?? "")).trim());

  it("finds the infinite animations to check", () => {
    /*
      A regex that silently matches nothing would make every assertion below
      vacuous, which is this codebase's oldest failure wearing a test's hat.

      NON-EMPTY IS THE INVARIANT; THE COUNT IS NOT. This floor was 3, the
      number that happened to exist when it was written — so removing the
      instrument field's drift, a legitimate deletion, failed a guard about
      reduced motion. A test may assert the fact it defends. It may not pin a
      tally that any correct change moves.
    */
    expect(infinite.length).toBeGreaterThanOrEqual(1);
  });

  for (const selector of infinite) {
    it(`gives ${selector} a resting state instead of its last frame`, () => {
      // The global rule alone leaves an infinite animation parked wherever its
      // one 0.001ms pass ended, which for all of these is invisible or wrong.
      const base = selector.replace(/\s*>.*$/, "").split(/[\s,:]/)[0] ?? selector;
      expect(reduced, `${selector} has no reduced-motion override`).toContain(base);
    });
  }

  it("stops the travelling band from resting off-screen", () => {
    const band = reduced.slice(reduced.indexOf(".indeterminate-band"));
    expect(band).toMatch(/animation:\s*none\s*!important/);
    expect(band).toMatch(/transform:\s*none\s*!important/);
  });

  it("restores a visible colour to text that was clipped to a gradient", () => {
    /*
     * ASSERTS THE FACT, NOT THE SPELLING. This named `--color-muted-foreground`
     * and broke when every hand-written rule moved off the theme aliases —
     * which was a correction, because an alias is frozen to `:root` and does
     * not follow a token rebind. A test that names the variable is a test that
     * has to be edited to allow a fix.
     */
    const shimmer = reduced.slice(reduced.indexOf(".shimmer-text"));
    expect(shimmer).toMatch(/background-image:\s*none\s*!important/);
    // Some real colour comes back, whatever it is called.
    expect(shimmer).toMatch(/color:\s*var\(--[\w-]+\)/);
  });
});
