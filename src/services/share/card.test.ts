/**
 * What the share picture is allowed to say.
 *
 * Two rules carry the weight and both are testable without a canvas: every
 * figure on the card is one already on the panel, and the card states the DATE
 * it was taken. The second is what makes a stored copy honest — see the module
 * header — so it is asserted rather than trusted.
 */
import { describe, expect, it } from "vitest";
import { encode } from "uqr";
import { buildShareCard, CARD, layoutShareCard, RHYTHM, takenOn, wrapLines } from "./card";
import type { LandscapeResult } from "@/services/mark-landscape";

const NOW = new Date("2026-08-24T21:05:00Z");

const landscape = (over: Partial<LandscapeResult> = {}): LandscapeResult =>
  ({
    term: "Spots",
    marks: Array.from({ length: 120 }, (_, i) => ({ assetId: `a${String(i)}` })),
    live: 46,
    status: { active: 29, pending: 17, inactive: 74, undetermined: 0 },
    classes: [],
    nearMisses: [],
    excluded: 0,
    retrieved: 120,
    truncated: false,
    ...over,
  }) as unknown as LandscapeResult;

describe("buildShareCard", () => {
  it("says what the panel says, in the panel's own words", () => {
    const card = buildShareCard(landscape(), "ip.kazaa.cc/s/fyqmqp", NOW);
    expect(card.verdict[0]).toBe("120 US marks have this name.");
    expect(card.verdict[1]).toBe("46 are live.");
    expect(card.eyebrow).toBe("Marks reading “Spots”");
  });

  /*
   * THE DATE IS NOT DECORATION. A picture cannot re-run against the register
   * the way a `?q=` link does, so without the day it was taken it is a count
   * presented as a fact about today. § Sharing a result is the rule this
   * satisfies.
   */
  it("carries the day it was taken and where the records stay live", () => {
    const card = buildShareCard(landscape(), "https://ip.kazaa.cc/s/fyqmqp", NOW);
    expect(card.taken).toBe("US register · 24 Aug 2026");
    expect(card.address).toBe("ip.kazaa.cc/s/fyqmqp");
  });

  /*
   * THE TEXT AND THE CODE ARE READ BY DIFFERENT THINGS. The address drops the
   * scheme nobody needs to look at; the QR keeps it, because a camera handed a
   * bare string has nothing to open.
   */
  it("shows the address without a scheme and encodes it with one", () => {
    const card = buildShareCard(landscape(), "https://ip.kazaa.cc/s/fyqmqp", NOW);
    expect(card.address).not.toMatch(/^https?:/);
    expect(card.qrValue).toBe("https://ip.kazaa.cc/s/fyqmqp");
  });

  it("invents no figure the panel does not show", () => {
    const card = buildShareCard(landscape(), "x", NOW);
    const counts = card.segments.map((s) => s.count);
    expect(counts).toEqual([29, 17, 74]);
    // The buckets sum to the mark count exactly, like every other headline
    // number in prop.
    expect(counts.reduce((a, b) => a + b, 0)).toBe(120);
  });

  it("drops the undetermined bucket when it holds nothing, as the panel does", () => {
    expect(buildShareCard(landscape(), "x", NOW).segments.map((s) => s.bucket)).not.toContain(
      "undetermined",
    );
    const withSome = landscape({ status: { active: 1, pending: 0, inactive: 0, undetermined: 2 } });
    expect(buildShareCard(withSome, "x", NOW).segments.map((s) => s.bucket)).toContain(
      "undetermined",
    );
  });

  it("has no segment to draw when nothing matched, and still says so", () => {
    const empty = landscape({
      marks: [],
      live: 0,
      status: { active: 0, pending: 0, inactive: 0, undetermined: 0 },
    });
    const card = buildShareCard(empty, "x", NOW);
    expect(card.segments.every((s) => s.fraction === 0)).toBe(true);
    expect(card.verdict[0]).toBe("No US mark has this name.");
    expect(card.caveat).toMatch(/not a finding that the name is free/);
  });
});

describe("takenOn", () => {
  it("is a day, because a snapshot is only ever accurate to one", () => {
    expect(takenOn(new Date("2026-01-05T00:00:00Z"))).toMatch(/^\d{1,2} \w{3} 2026$/);
  });
});

describe("wrapLines", () => {
  // One character per unit, so the arithmetic is checkable by eye.
  const measure = (line: string) => line.length;

  it("breaks between words and never inside one", () => {
    expect(wrapLines("120 US marks have this name.", 12, measure)).toEqual([
      "120 US marks",
      "have this",
      "name.",
    ]);
  });

  it("keeps a word longer than the line rather than splitting it", () => {
    expect(wrapLines("SUPERCALIFRAGILISTIC", 5, measure)).toEqual(["SUPERCALIFRAGILISTIC"]);
  });

  it("stops at the line cap rather than overflowing the card", () => {
    expect(wrapLines("one two three four five six", 4, measure, 2)).toEqual(["one", "two"]);
  });
});

describe("layoutShareCard", () => {
  // A stub measurer: width is proportional to length and to size, so the
  // arithmetic is checkable without a canvas.
  const measure = (text: string, size: number) => text.length * size * 0.5;
  const card = (over: Partial<LandscapeResult> = {}) =>
    buildShareCard(landscape(over), "ip.kazaa.cc/s/x", NOW);

  /*
   * ONE LINE IS THE PREFERRED SHAPE. "120 US marks have this name. 46 are
   * live." reads as one sentence-pair and a fixed 84px could not hold even the
   * first half of it, so the headline used to wrap to three lines with "name."
   * stranded alone.
   */
  it("puts the whole verdict on one line when it can, and sizes to fit", () => {
    const layout = layoutShareCard(card(), measure);
    expect(layout.verdict).toHaveLength(1);
    expect(layout.verdict[0]).toBe("120 US marks have this name. 46 are live.");
    expect(measure(layout.verdict[0]!, layout.verdictSize)).toBeLessThanOrEqual(1200 - 144);
  });

  /*
   * BUT NOT AT ANY SIZE. Fitting the whole verdict on one line is worth giving
   * up some size for and not unboundedly — past the floor the two sentences
   * take a line each, which reads better than a headline nobody can see in a
   * thread thumbnail.
   */
  it("falls back to a line each rather than shrinking without limit", () => {
    const verbose = card({ excluded: 42, marks: [], live: 0 });
    const layout = layoutShareCard(verbose, measure);
    expect(layout.verdict.length).toBeGreaterThan(1);
    expect(layout.verdictSize).toBeGreaterThanOrEqual(48);
  });

  /*
   * The verdict is short by construction — `verdictLines` never includes the
   * term — so the floor is reached only by an absurd one. Asserted on a card
   * built by hand, because the point is what happens AT the floor: it wraps,
   * it does not clip.
   */
  it("stops shrinking at the floor and wraps rather than clipping", () => {
    const synthetic = {
      ...card(),
      verdict: ["word ".repeat(40).trim(), "and another line entirely"] as [string, string],
    };
    const layout = layoutShareCard(synthetic, measure);
    expect(layout.verdictSize).toBe(56);
    expect(layout.verdict.length).toBeGreaterThan(2);
    // Nothing is cut off the front of it.
    expect(layout.verdict[0]).toMatch(/^word/);
  });

  /*
   * A FIXED HEIGHT LEFT 240px OF NOTHING above the footer on a one-line
   * caveat, and the caveat is the part that varies most — it gains a whole
   * sentence whenever the index returned near-misses.
   */
  it("grows with the caveat rather than leaving a hole or clipping it", () => {
    const short = layoutShareCard(card(), measure);
    const withNearMisses = layoutShareCard(card({ excluded: 42 }), measure);
    expect(withNearMisses.caveat.length).toBeGreaterThan(short.caveat.length);
    expect(withNearMisses.height).toBeGreaterThan(short.height);
  });

  it("never goes below the minimum, so a terse verdict is still a card", () => {
    const empty = landscape({
      marks: [],
      live: 0,
      status: { active: 0, pending: 0, inactive: 0, undetermined: 0 },
    });
    expect(layoutShareCard(buildShareCard(empty, "x", NOW), measure).height).toBeGreaterThanOrEqual(
      660,
    );
  });
});

/**
 * THE CODE IS SIZED BY ITS MODULES, AND THAT IS WHAT THIS PINS.
 *
 * A QR shrinks well until it does not: below roughly four pixels a module, a
 * 1200px card downscaled to the ~400px a message thread shows stops decoding —
 * measured, not assumed, and measured on the size this shipped at first. The
 * failure is silent and lands exactly where the code was put to help: a
 * picture forwarded, screenshotted, or photographed off somebody's screen,
 * where the typed address is the first thing to become unusable.
 *
 * So the rule is about the MODULE rather than the box, and a later tidy that
 * shrinks the corner to reclaim card height has to fail here first.
 */
describe("the QR is sized by its modules", () => {
  /* A short code on a short host, and a longer host — the two ends of what a
     deployment mints. Both encode to more modules than the address has
     characters, which is why eyeballing the box is the wrong measure. */
  const urls = ["https://ip.kazaa.cc/s/fyqmqp", "https://prop.example.com/s/abcdef"];

  it("keeps a WHOLE module at three pixels or more, which is the decode floor", () => {
    for (const url of urls) {
      const modules = encode(url, { border: 1, ecc: "M" }).size;
      /*
        Floored, because the painter draws whole pixels per module — a box that
        only reaches three on average still draws two, and two scans nowhere.
        Three is where the code stops being an address and becomes decoration,
        which is the one thing the footer's own rule forbids it to be.
      */
      expect(Math.floor(RHYTHM.qr / modules)).toBeGreaterThanOrEqual(3);
    }
  });

  it("sits inside the footer band, which is what the band is tall for", () => {
    expect(RHYTHM.footer).toBeGreaterThan(RHYTHM.qr);
    /* Snug, not floating: the band is the whitespace around the wordmark and
       the address, so padding it out is padding them apart. */
    expect(RHYTHM.footer - RHYTHM.qr).toBeLessThanOrEqual(48);
  });

  it("leaves the address room beside it rather than crowding the margin", () => {
    expect(CARD.width - CARD.pad * 2 - RHYTHM.qr).toBeGreaterThan(600);
  });
});
