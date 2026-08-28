import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * THE INSTRUMENT SURFACE, PINNED.
 *
 * `.instrument` is a TOKEN REBIND rather than a second component set: a `Panel`
 * or a `StatusBar` inside it is the same component resolving `--card` and
 * `--positive` to dark-ground values. That is what keeps the product from
 * growing a dark copy of every component — and it is also what makes a MISSING
 * token silent. A rebind that forgets `--dead` leaves the biggest bucket of a
 * landscape painted the light theme's near-black ON the void: invisible, with
 * nothing in the type system, the linter or a screenshot to say so.
 *
 * Everything here is measured off `styles.css` rather than asserted about it.
 */
const styles = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");

const block = (selector: string) => {
  const start = styles.indexOf(`${selector} {`);
  expect(start, `styles.css has no ${selector} block`).toBeGreaterThan(-1);
  // Colour blocks are flat declaration lists, so the first closing brace at the
  // start of a line ends them.
  const end = styles.indexOf("\n}", start);
  return styles.slice(start, end);
};

const tokensIn = (selector: string) =>
  new Set([...block(selector).matchAll(/^\s{2}--([\w-]+):/gm)].map((m) => m[1]!));

const valueIn = (selector: string, name: string) => {
  const match = new RegExp(`--${name}:\\s*([^;]+);`).exec(block(selector));
  expect(match, `${selector} does not define --${name}`).not.toBeNull();
  return match![1]!.trim();
};

/* ---- colour maths, so every claim below is measured ---- */

/**
 * oklch -> **sRGB**, not linear-light rgb, and the difference is the whole
 * reason the field's numbers are trustworthy.
 *
 * A browser composites a translucent layer in sRGB (gamma) space. Blending in
 * LINEAR space instead makes a bright source lift a near-black ground far
 * harder than it really does — measured, it reported the shipped field at
 * 1.24:1 to 1.32:1 when the browser draws 1.06:1 to 1.09:1. That is a guard
 * measuring a surface nobody sees, and it would have refused a correct value
 * or passed a wrong one depending on which way the error fell.
 */
function oklchToRgb(value: string): [number, number, number] {
  const body = value.slice(value.indexOf("(") + 1, value.lastIndexOf(")"));
  const [L, C, H] = body.split("/")[0]!.trim().split(/\s+/).map(Number) as [number, number, number];
  const h = (H * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((v) =>
    Math.max(0, Math.min(1, v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)),
  ) as [number, number, number];
}

/** The alpha of an `oklch(... / N%)`, or 1 when it carries none. */
const alphaOf = (value: string) => {
  const match = /\/\s*([\d.]+)%/.exec(value);
  return match ? Number(match[1]) / 100 : 1;
};

const partsOf = (value: string) =>
  value
    .slice(value.indexOf("(") + 1, value.lastIndexOf(")"))
    .split("/")[0]!
    .trim()
    .split(/\s+/)
    .map(Number);
const chromaOf = (value: string) => partsOf(value)[1]!;
const hueOf = (value: string) => partsOf(value)[2]!;

/** Relative luminance, linearising the sRGB `oklchToRgb` returns. */
const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const luminance = ([r, g, b]: [number, number, number]) =>
  0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
const contrast = (a: [number, number, number], b: [number, number, number]) => {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
const over = (
  fg: [number, number, number],
  alpha: number,
  bg: [number, number, number],
): [number, number, number] => [
  fg[0] * alpha + bg[0] * (1 - alpha),
  fg[1] * alpha + bg[1] * (1 - alpha),
  fg[2] * alpha + bg[2] * (1 - alpha),
];

const VOID = oklchToRgb(valueIn(".instrument", "background"));

describe("the instrument rebinds every token it inherits", () => {
  /*
   * THE LIST IS DERIVED FROM `.dark`, NOT WRITTEN HERE. `.dark` is the proven
   * complete dark set, so anything it has to restate is something a dark ground
   * changes — and `.instrument` is the same ground at a smaller scope. Holding
   * a hand-written list would be the third copy of one fact in a file whose
   * whole subject is not keeping second copies.
   *
   * Sidebar and chart tokens are excluded because they name surfaces that do
   * not appear inside an instrument region: the sidebar is the app's fixed edge
   * and is already dark in both themes, and no chart is drawn on this surface.
   */
  const scoped = [...tokensIn(".dark")].filter(
    (name) => !name.startsWith("sidebar") && !name.startsWith("chart"),
  );
  const rebound = tokensIn(".instrument");

  it("has tokens to check", () => {
    expect(scoped.length).toBeGreaterThan(20);
  });

  for (const name of scoped) {
    it(`rebinds --${name}`, () => {
      expect(
        rebound.has(name),
        `.instrument inherits the light --${name}; on the void that is silently wrong`,
      ).toBe(true);
    });
  }
});

describe("hand-written rules read the semantic token, not the theme alias", () => {
  /*
   * `@theme` declares `--color-primary: var(--primary)` once, at `:root`. CSS
   * resolves a `var()` inside a custom property AT THE POINT OF DECLARATION, so
   * `--color-primary` is computed against ROOT's `--primary` and never moves.
   * A subtree that rebinds `--primary` — `.instrument`, `.dark` — changes
   * nothing for anything reading the alias.
   *
   * Tailwind's own utilities are unaffected (`@theme inline` makes
   * `text-primary` emit `var(--primary)` directly). It was only the rules
   * hand-written in this file, and every one was pinned to the light theme
   * wherever it appeared: measured on a profile's metric block, `--primary`
   * resolved to `oklch(95.5% .003 85)` while `.link` rendered
   * `oklch(44.32% .0153 86.9)` — the light graphite, on the void.
   *
   * The whole point of the instrument being a token REBIND is that everything
   * inside it follows. A rule that reads the frozen alias opts out silently.
   */
  it("never reads a --color-* alias outside the @theme block that declares them", () => {
    const themeEnd = styles.indexOf("\n}", styles.indexOf("@theme inline {"));
    const afterTheme = styles.slice(themeEnd);
    const offenders = [...afterTheme.matchAll(/var\(--color-[\w-]+\)/g)].map((m) => m[0]);
    expect(offenders, offenders.join(", ")).toEqual([]);
  });
});

describe("the ink ladder", () => {
  it("keeps body copy at 13:1, not the 18-to-21:1 that blooms", () => {
    /*
     * White-on-black halates worst between 18:1 and 21:1, and worst of all in
     * the low light this surface is for. The bright end is reserved for
     * `figure-display`, where the glyph is mostly negative space.
     */
    const ratio = contrast(oklchToRgb(valueIn(".instrument", "foreground")), VOID);
    expect(ratio).toBeGreaterThan(12);
    expect(ratio).toBeLessThan(15);
  });

  it("gives the display figure the bright end body copy may not have", () => {
    const figure = /\.instrument \.figure-display \{[^}]*color:\s*(oklch\([^)]*\))/.exec(styles);
    expect(figure, ".instrument .figure-display names no colour").not.toBeNull();
    expect(contrast(oklchToRgb(figure![1]!), VOID)).toBeGreaterThan(15);
  });

  /*
    THE FIGURE'S LIGHT BELONGS TO THE GROUND, NOT TO THE SHAPE.

    `figure-display` used to carry the near-white ink AND a 70px white glow in
    the utility itself. A caller on paper sets `text-foreground` and wins the
    colour — so the glow was the half that survived silently, a white halo
    behind a near-black numeral, spilling past its cell's hairline onto the
    next one. The utility may describe the SHAPE of the figure and nothing
    about the ground it is on.
  */
  it("keeps the ground out of the figure utility", () => {
    const utility = /@utility figure-display \{([^}]*)\}/.exec(styles);
    expect(utility, "figure-display is declared").not.toBeNull();
    expect(utility![1]).not.toMatch(/\bcolor:/);
    expect(utility![1]).not.toMatch(/text-shadow:/);
  });

  it("keeps muted text above the 4.5:1 floor", () => {
    expect(contrast(oklchToRgb(valueIn(".instrument", "muted-foreground")), VOID)).toBeGreaterThan(
      4.5,
    );
  });

  it("keeps the link accent a VALUE rather than a hue", () => {
    /*
     * Green is REGISTERED, amber is PENDING, bone is DEAD, hatched grey is
     * UNDETERMINED and terracotta is a failure. An accent that carries a sixth
     * hue asks a reader to learn that this one means nothing — so it carries
     * none, and `.link` draws the underline that says "link" instead.
     */
    const primary = valueIn(".instrument", "primary");
    expect(
      chromaOf(primary),
      `the accent carries chroma ${String(chromaOf(primary))}`,
    ).toBeLessThan(0.02);
    // ABOVE body ink, not below: on a dark ground the step that reads is
    // toward the light, and the display figure still outranks it on size.
    const accent = contrast(oklchToRgb(primary), VOID);
    const body = contrast(oklchToRgb(valueIn(".instrument", "foreground")), VOID);
    expect(accent).toBeGreaterThan(body);
  });

  it("inverts dead to a bone, because dead is a settled fact", () => {
    // On silver it is a near-black; on the void a near-black IS the ground.
    expect(contrast(oklchToRgb(valueIn(".instrument", "dead")), VOID)).toBeGreaterThan(12);
  });
});

describe("the field", () => {
  const all = [
    ...styles.matchAll(
      /\.instrument-field > i:nth-child\(\d\)\s*\{[^}]*background:\s*(oklch\([^)]*\))/g,
    ),
  ].map((m) => m[1]!);

  it("finds the tints to check", () => {
    expect(all.length).toBe(3);
  });

  for (const tint of all) {
    it(`${tint} lifts the ground by no more than 1.9:1`, () => {
      /*
       * THE FIELD IS BOUNDED BY WHAT TEXT HAS TO SURVIVE ON IT. This is the
       * measurement the whole surface rests on: with the lift bounded, body ink
       * never falls below the floor asserted next, so no panel needs a scrim
       * and no sentence needs the gradient moved out of its way.
       *
       * The bound is 1.9 rather than the 1.4 the coloured field was held to,
       * and that is not a relaxation — a NEUTRAL tint lifts a near-black ground
       * far harder than a dark violet at the same alpha, which is exactly why
       * the old field read as a cast over the page rather than as light.
       */
      const lifted = over(oklchToRgb(tint), alphaOf(tint), VOID);
      expect(contrast(lifted, VOID)).toBeLessThan(1.9);
    });

    it(`${tint} leaves body ink above 7:1`, () => {
      const lifted = over(oklchToRgb(tint), alphaOf(tint), VOID);
      const ink = oklchToRgb(valueIn(".instrument", "foreground"));
      expect(contrast(ink, lifted)).toBeGreaterThan(7);
    });

    it(`${tint} carries no hue at all`, () => {
      /*
       * A SILVER GRADIENT ON BLACK. Every hue on these screens has a job —
       * green is REGISTERED, amber is PENDING, bone is DEAD, hatched grey is
       * UNDETERMINED, terracotta is a failure — and a ground that carries a
       * sixth teaches a reader that colour here is unreliable, which costs the
       * five that mean something. The field was violet, cyan and blue, kept
       * carefully out of the register's bands, and it was still a screenful of
       * colour that meant nothing.
       */
      expect(
        chromaOf(tint),
        `a field tint carries chroma ${String(chromaOf(tint))}; the field is silver`,
      ).toBeLessThan(0.02);
    });
  }
});
