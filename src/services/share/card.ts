/**
 * The landscape verdict, composed as a picture somebody can send.
 *
 * WHY A PICTURE AND NOT A LINK. "Is Spots taken?" is answered by two lines. A
 * URL puts a tap between the question and the answer, and in a group thread
 * most people never take it — so the finding prop worked out arrives as a grey
 * rectangle nobody opens. The image puts the answer IN the thread; the link
 * still travels with it for anyone who wants the records behind the number.
 *
 * AN IMAGE IS A STORED COPY, AND THIS PRODUCT HAS A RULE ABOUT THOSE.
 * § Sharing a result: a shared search RE-RUNS against the register, because
 * prop holds no stored copy of what a search returned and a link claiming to be
 * one would go stale silently. A picture cannot re-run. So it carries the DATE
 * it was taken and the address that does, which is what makes it a snapshot
 * rather than a claim about today — the same reason a screenshot of a share
 * price is honest and the number retyped into a sentence is not.
 *
 * Without that footer this card must not ship.
 *
 * PURE. This module decides WHAT the card says and where each line sits; the
 * painting is a thin pass in `card-canvas.ts`. That split is what makes the
 * composition testable without a browser — and the composition is the part with
 * rules attached to it.
 */
import type { LandscapeResult } from "@/services/mark-landscape";
import { describeLandscape, verdictLines } from "@/services/mark-landscape";
import type { StatusBucket } from "@/domain/types";

/**
 * Fixed WIDTH, measured HEIGHT.
 *
 * A fixed 1200×900 left about 240px of nothing above the footer on a
 * single-line caveat, and the caveat is the part that varies most — it grows by
 * a whole sentence whenever the index returned near-misses. A card sized to its
 * own content is tight in both cases; the alternative is picking a height that
 * is loose for the short one or clips the long one.
 */
export const CARD = { width: 1200, pad: 72, minHeight: 660 } as const;

/**
 * The four buckets, in the order the panel draws them and in its colours.
 *
 * Resolved sRGB rather than the `oklch()` tokens: a canvas gradient takes a
 * colour string, and `var(--positive)` means nothing to it. They are the same
 * values `styles.css` resolves to — re-resolve rather than eyeball if those
 * move, which is the rule `brand-assets.ts` already follows.
 *
 * A SECOND COPY OF A PALETTE GOES STALE SILENTLY, AND THIS ONE DID. These
 * stayed on the retired greyscale-and-neon values through the rebrand, so a
 * shared verdict card carried a palette the app had stopped using — and
 * nothing said so, because a card is drawn once, sent, and never seen beside
 * the screen it came from. `card.test.ts` pins them against the tokens now.
 */
export const BUCKET_FILL: Record<StatusBucket, string> = {
  active: "#068a44",
  pending: "#ffab00",
  inactive: "#212121",
  undetermined: "#9a9a95",
};

/**
 * THE HAIRLINE ROUND EACH SEGMENT, AND IT IS NOT DECORATION.
 *
 * `pending` is a real amber, which measures 1.8:1 against this card on its own
 * — below the 3:1 a graphical object needs. The contrast is carried by the
 * segment's BOUNDARY instead, exactly as `.swatch` does in the app, and that
 * is what lets the fill be the hue rather than a darker olive of it.
 *
 * IT IS THE BUCKET'S OWN HUE, WHERE IT WAS ONE INK AT 55%. A black stroke
 * round a green bar and an amber one is a foreign object on a surface where a
 * colour is supposed to mean a register fact — and it drew that stroke round
 * the near-black `dead` segment too, which is the widest one on most cards.
 * Each value is the LIGHTEST of its own hue still holding 3:1 against the
 * track, solved rather than chosen; the app's `--ring-*` tokens are the same
 * four values and `card.test.ts` pins them together, because a card that
 * disagrees with the screen about what a bucket looks like is this module's
 * documented defect.
 */
export const SEGMENT_EDGE: Record<StatusBucket, string> = {
  active: "#00702c",
  pending: "#c97900",
  inactive: "#8c8c8c",
  undetermined: "#7f7f7a",
};

export const INK = {
  foreground: "#212121",
  muted: "#636261",
  /*
    THE WORDMARK IS A VALUE MARK, AND ON THIS CARD THAT MEANS THE INK.

    The mark is a TILE and a BIRD at the widest value separation a surface can
    hold, and which end is which follows the ground. This card is bone paper,
    so the wordmark is the ink; on the void it is white. It is still named
    separately so a later ink change cannot quietly take the brand with it.
  */
  brand: "#212121",
  border: "#e4dfd4",
  track: "#f5f2ec",
  /*
    THE CARD'S OWN PAPER IS THE GROUND, NOT A PANEL.

    In the app a card is WHITE so it stands off the bone it sits on. This is
    not a card on anything: it is a picture that arrives alone in a message,
    so the surface it wants is Bird's paper — the warm near-white — than the white
    a panel uses to separate itself from that paper. Following `--card` here
    would turn the one branded artifact Bird sends into a white rectangle.
  */
  card: "#fcfbf9",
  /*
    THE GROUND, AND IT IS ON THIS CARD ONLY TO SEPARATE THE BAR'S SEGMENTS.

    Measured on the shipped tokens, every segment clears the 3:1 a graphical
    object needs against the TRACK it sits in (3.2:1 to 10.1:1) and no adjacent
    PAIR does — active against pending is 1.12:1, pending against undetermined
    1.10:1. On the old palette the four tones were far enough apart in value to
    abut; on this ground they are not, and a bar without separation reads as one
    block whose proportions cannot be seen.

    The painter used to overlap the segments by a pixel on purpose, so rounding
    could never leave a seam of track showing through. That was right then and
    is exactly backwards now: the seam is what makes the bar readable.

    It is the same value as `card` above, and that is by construction rather
    than by accident: the separator IS the card's own paper showing through.
  */
  ground: "#fcfbf9",
} as const;

export interface CardSegment {
  bucket: StatusBucket;
  label: string;
  count: number;
  /** Share of the total, 0–1. Segments sum to 1 exactly when there are marks. */
  fraction: number;
}

export interface ShareCard {
  /** "Marks reading “Spots”" — the panel's own eyebrow. */
  eyebrow: string;
  /** "US register · 24 Aug 2026". The half that makes a snapshot honest. */
  taken: string;
  /** The two verdict lines, verbatim from `verdictLines`. */
  verdict: [string, string];
  segments: CardSegment[];
  caveat: string;
  /** Where the live records are, as text: `ip.kazaa.cc/s/fyqmqp`. */
  address: string;
  /**
   * The same address the QR encodes, with its scheme.
   *
   * Separate from `address` because they are read by different things: the text
   * is for a person, so it drops the `https://` nobody needs to see, and the
   * code is for a camera, which needs the scheme to open a browser rather than
   * hand back a bare string.
   */
  qrValue: string;
}

const BUCKET_LABEL: Record<StatusBucket, string> = {
  active: "Registered",
  pending: "Pending",
  inactive: "Dead",
  undetermined: "Undetermined",
};

const ORDER: StatusBucket[] = ["active", "pending", "inactive", "undetermined"];

/** `24 Aug 2026` — a day, because a snapshot is only ever accurate to one. */
export function takenOn(now: Date): string {
  const month = now.toLocaleString("en-US", { month: "short" });
  return `${String(now.getDate())} ${month} ${String(now.getFullYear())}`;
}

/**
 * Everything the card says, and nothing it invents.
 *
 * EVERY FIGURE IS ONE ALREADY ON THE SCREEN. The verdict is `verdictLines`
 * verbatim, the segments are the panel's own status buckets, and the caveat is
 * `describeLandscape`. There is no rounding, no new metric and no score — if
 * this card ever needs a number the panel does not show, the number is wrong
 * rather than the card.
 *
 * `undetermined` is dropped when empty for the same reason the panel drops it:
 * a legend entry for a bucket holding nothing is a line that says nothing.
 */
export function buildShareCard(
  landscape: LandscapeResult,
  /** The full URL. The card shows it without a scheme and encodes it with one. */
  url: string,
  now: Date,
): ShareCard {
  const verdict = verdictLines(landscape);
  const total = landscape.marks.length;

  const segments = ORDER.filter(
    (bucket) => landscape.status[bucket] > 0 || bucket !== "undetermined",
  ).map((bucket) => ({
    bucket,
    label: BUCKET_LABEL[bucket],
    count: landscape.status[bucket],
    fraction: total === 0 ? 0 : landscape.status[bucket] / total,
  }));

  return {
    eyebrow: `Marks reading “${landscape.term}”`,
    taken: `US register · ${takenOn(now)}`,
    verdict: [verdict.count, verdict.live],
    segments,
    caveat: describeLandscape(landscape),
    address: url.replace(/^https?:\/\//, ""),
    qrValue: url,
  };
}

/**
 * Where every line of the card sits, and how tall the whole thing is.
 *
 * PURE, AND THAT IS WHY THE MEASURER IS AN ARGUMENT. Text width is the one
 * thing only a canvas knows, so it is passed in — the rhythm, the type sizes
 * and the resulting height are then all decided here, where they can be
 * asserted without a browser.
 */
export interface CardLayout {
  height: number;
  verdictSize: number;
  verdictLineHeight: number;
  verdict: string[];
  caveat: string[];
}

/** The type sizes and gaps the card is built on, in one place. */
const RHYTHM = {
  eyebrow: 30,
  verdictMax: 84,
  verdictMin: 56,
  /*
    The floor for the one-line shape, and it is lower than `verdictMin` on
    purpose: fitting the whole verdict on one line is worth giving up some size
    for, but not unboundedly — past this it is smaller than the card can carry
    as a headline and the two-line shape reads better.
  */
  oneLineMin: 48,
  gapAfterEyebrow: 30,
  gapBeforeBar: 52,
  bar: 22,
  gapBeforeLegend: 52,
  legend: 30,
  gapBeforeCaveat: 44,
  caveatLine: 44,
  /*
    Tall enough for the QR, which is the tallest thing in the band. The
    wordmark and the address centre against it.

    THE CODE IS SIZED BY ITS MODULES, AND THIS IS A CEILING RATHER THAN A SIZE.
    A short share URL encodes to 31 modules, so the box is 31 x 3px: the painter
    takes the largest WHOLE number of pixels per module that fits and draws
    exactly that.

    THE FLOOR WAS FOUR, AND FOUR WAS MEASURING THE WRONG THING. A 4.39px module
    on a fractional grid stopped decoding once the card was downscaled, and the
    conclusion drawn was that the code needed to be BIGGER — so the box went to
    124 and the code became 3.3x the height of the wordmark beside it, the
    heaviest object on a card whose subject is a sentence. The actual fault was
    the grid: every module landed a fraction of a pixel off its neighbour and
    the edges anti-aliased into grey. With the module integral and the
    y-position rounded, 3px decodes everything 4px did — measured three times
    over, at full size, at a 600px downscale and at the 400px a thread
    thumbnail shows. The size was never what the scanner cared about.

    So the box is 93, which is 25% narrower and 44% less area than the 124 it
    replaces, at no cost that a decoder can see. Two is the real floor and it is
    below this one: a 2px module scans nowhere, which would make the code
    decoration, and § Sharing a result forbids exactly that — it is the address,
    or it should not be on the card.

    A longer address encodes to more modules and the painter drops to 2px rather
    than overflowing the box. Every host a deployment realistically mints stays
    at 31 (v3 holds 42 bytes, so a 25-character host still fits), and
    `card.test.ts` pins the floored module across a short host and a long one.
  */
  footer: 108,
  qr: 93,
} as const;

export function layoutShareCard(
  card: ShareCard,
  measure: (text: string, size: number, weight: number) => number,
): CardLayout {
  const inner = CARD.width - CARD.pad * 2;

  /*
    ONE LINE IF IT FITS, TWO IF IT DOES NOT — and never a broken sentence.

    The verdict is two sentences and reads best as one line: "120 US marks have
    this name. 46 are live." A fixed 84px could not hold even the first of them,
    so the headline wrapped to three lines with "name." stranded alone, which
    reads as a rendering fault rather than as a long sentence.

    So both shapes are tried in order. One line is preferred and gets its own
    floor, because setting the whole verdict small enough to fit is a real cost
    in a thread thumbnail; below that floor the two sentences take a line each
    and are sized to fit individually. Only if a SINGLE sentence is still too
    wide at the two-line floor does anything wrap, and then it wraps rather than
    clipping — a verdict prop cannot fit is one it should still show whole.
  */
  const joined = card.verdict.join(" ");

  let oneLine = RHYTHM.verdictMax;
  while (oneLine > RHYTHM.oneLineMin && measure(joined, oneLine, 600) > inner) oneLine -= 2;

  let verdictSize: number;
  let verdict: string[];

  if (measure(joined, oneLine, 600) <= inner) {
    verdictSize = oneLine;
    verdict = [joined];
  } else {
    verdictSize = RHYTHM.verdictMax;
    while (
      verdictSize > RHYTHM.verdictMin &&
      card.verdict.some((line) => measure(line, verdictSize, 600) > inner)
    ) {
      verdictSize -= 4;
    }
    verdict = card.verdict.flatMap((line) =>
      wrapLines(line, inner, (t) => measure(t, verdictSize, 600), 2),
    );
  }
  const caveat = wrapLines(card.caveat, inner, (t) => measure(t, 28, 400), 3);

  const verdictLineHeight = Math.round(verdictSize * 1.16);
  const content =
    CARD.pad +
    RHYTHM.eyebrow +
    RHYTHM.gapAfterEyebrow +
    verdict.length * verdictLineHeight +
    RHYTHM.gapBeforeBar +
    RHYTHM.bar +
    RHYTHM.gapBeforeLegend +
    RHYTHM.legend +
    RHYTHM.gapBeforeCaveat +
    caveat.length * RHYTHM.caveatLine +
    RHYTHM.footer +
    CARD.pad;

  return {
    height: Math.max(CARD.minHeight, content),
    verdictSize,
    verdictLineHeight,
    verdict,
    caveat,
  };
}

export { RHYTHM };

/**
 * Wraps a line to a width, given a measurer.
 *
 * The measurer is passed in rather than imported, so the layout can be tested
 * against a stub and the canvas is the only thing that needs a browser. Words
 * are never broken: a mark's own text can be long, and a broken word in a
 * headline reads as a rendering fault rather than as a long name.
 */
export function wrapLines(
  text: string,
  maxWidth: number,
  measure: (line: string) => number,
  maxLines = Infinity,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (current && measure(candidate) > maxWidth) {
      lines.push(current);
      if (lines.length === maxLines) return lines;
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}
