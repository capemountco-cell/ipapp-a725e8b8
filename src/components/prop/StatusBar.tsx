/**
 * The status split as one divided bar, and the ONE definition of what a status
 * bucket looks like.
 *
 * IT WAS BUILT ON THE LANDSCAPE AND NEVER REACHED THE PROFILE, WHICH IS THIS
 * CODEBASE'S OLDEST FAILURE ARRIVING AT ITS OWN PALETTE. § Design settled two
 * rules and the profile's status panel broke both of them:
 *
 *   - "THE BAR IS 28px, NOT 10px, AND IT LABELS ITSELF." The profile drew four
 *     separate 6px rails, which is below the height at which a segment can
 *     carry its own count — and the count is the one channel no colour vision
 *     and no greyscale takes away.
 *   - "A colour here encodes a register fact or nothing." All four rails were
 *     `bg-primary/70` — the LINK colour, which is the one hue in this product
 *     chosen specifically to carry no register meaning. So registered, pending,
 *     dead and undetermined were one colour on the profile and four on the
 *     landscape two hundred pixels away, and the single place a status colour
 *     is unambiguously correct was the place it was not used.
 *
 * That is the "one colour, two jobs" diagnosis the palette work was about,
 * surviving on the surface it was least defensible on. A screen chooses WHICH
 * counts to show; it does not get its own opinion about what a bucket looks
 * like — § One logo runner, not two, arriving at the status bar.
 */
import type { StatusBucket } from "@/domain/types";
import { cn } from "@/lib/utils";

/**
 * The four buckets, their swatch and the ink that survives on it.
 *
 * REGISTERED IS DEEP AND PENDING IS BRIGHT, 26 points of lightness apart, so
 * the pair a reader most needs to tell apart separates in value as well as in
 * hue — measured 2.34:1 normally, 2.32:1 in greyscale and 2.85:1 under
 * deuteranopia, against 1.12:1 for the harmonised palette this replaced.
 *
 * AND UNDETERMINED IS HATCHED RATHER THAN FILLED. Every other bucket is told
 * apart by hue and value, and a reader can lose both; a texture survives
 * greyscale and every kind of colour blindness. It is also the honest picture
 * of the bucket — a status the register did not state should not look like a
 * solid fact.
 */
export const BUCKETS: {
  key: StatusBucket;
  label: string;
  /*
    The fill AND the ring, because `swatch` reads `--swatch-ring` and each
    bucket rebinds it to its own hue. One class carries both so a caller can
    never paint a fill and forget the edge that makes it legible.
  */
  bar: string;
  dot: string;
}[] = [
  /*
    ONLY THE AMBER CARRIES AN EDGE. Measured against the track, `positive` is
    3.98:1, `dead` 14.41:1 and `undetermined` 3.02:1 — all clear of the 3:1 a
    graphical object needs, so a ring on any of them is decoration. Drawing one
    anyway put a grey frame round the near-black dead segment at 4.79:1 against
    its own fill, three and a half times louder than any other edge on the bar.
    `--swatch-ring` defaults to transparent; this is the one rebind.
  */
  { key: "active", label: "Registered", bar: "bg-positive", dot: "bg-positive" },
  {
    key: "pending",
    label: "Pending",
    bar: "bg-warning [--swatch-ring:var(--ring-warning)]",
    dot: "bg-warning [--swatch-ring:var(--ring-warning)]",
  },
  { key: "inactive", label: "Dead", bar: "bg-dead", dot: "bg-dead" },
  {
    /*
      SOLID GREY, WHERE IT WAS A 45° HATCH. The texture was a second channel
      against a reader losing hue or value — a real argument, and it was
      buying protection this bucket does not need: undetermined is 5.70:1
      from `dead` and 2.53:1 from the track, so VALUE alone tells it apart
      with the colour turned off. What the stripe cost was legibility at the
      size it is actually drawn: a 10px bar segment and an 8px dot, where a
      3px repeat reads as a rendering artefact rather than as a status.
    */
    key: "undetermined",
    label: "Undetermined",
    bar: "bg-undetermined",
    dot: "bg-undetermined",
  },
];

/** The bucket labels alone, for a surface that names one status rather than four. */
export const BUCKET_LABEL: Record<StatusBucket, string> = {
  active: "Registered",
  pending: "Pending",
  inactive: "Dead",
  undetermined: "Undetermined",
};

/**
 * THE BAR IS A PROPORTION AND THE LEGEND IS THE NUMBERS, AND IT USED TO BE
 * BOTH IN BOTH PLACES.
 *
 * It was 28px with each segment carrying its own count, on the argument that a
 * labelled segment survives greyscale, colour blindness and a bad screen all at
 * once. That argument is sound and the conclusion was wrong here, because the
 * legend directly beneath already carries every count: measured on a real
 * landscape, "48", "28" and "72" were each printed TWICE within 60px of each
 * other — § What a screen says twice, on the panel that states the finding.
 *
 * So the segment keeps the one thing only it can say — how much of the field
 * this bucket is — and the legend keeps the numbers. Nothing is lost to
 * greyscale: the counts are still in text, still beside their own swatch, and
 * the `aria-label` still reads the whole split.
 *
 * IT IS ALSO WHAT THE SHARE CARD HAS ALWAYS DRAWN. `card.ts` paints a 22px rail
 * on a 1200px card — about 2% of its width — with no figure inside it and the
 * counts in the legend below. A card and the screen it came from disagreeing
 * about what a bar looks like is the second-copy defect this palette paid for
 * once already.
 */

export const pct = (part: number, whole: number) => (whole === 0 ? 0 : (part / whole) * 100);

export type StatusCounts = Record<StatusBucket, number>;

/**
 * The bar, and the legend beneath it.
 *
 * `total` is passed rather than summed, because the caller is the only one who
 * knows whether the counts it holds cover everything it is showing — a
 * landscape whose page cap bound counts more marks than it lists, and a
 * denominator derived here would silently disagree with the figure on screen.
 *
 * ONLY THE LEGEND IS PICKABLE. The bar is `role="img"`: a segment is 4% wide in
 * the ordinary case, which is not a tap target, and putting controls inside a
 * graphic gives a screen reader an image full of buttons. The legend row is
 * already a label beside its own number, which is the thing a reader is aiming
 * at anyway.
 */
export function StatusBar({
  counts,
  total,
  onPick,
  className,
}: {
  counts: StatusCounts;
  total: number;
  /** Makes each legend row a filter. Omitted, the legend is plain text. */
  onPick?: ((bucket: StatusBucket) => void) | undefined;
  className?: string | undefined;
}) {
  const present = BUCKETS.filter((b) => counts[b.key] > 0);

  return (
    <div className={className}>
      <div
        /*
          The segments do not touch. On bone the four swatches are darker and
          closer together than they were on white, and adjacent segments need
          3:1 against EACH OTHER — registered against pending is 1.12:1 — so the
          gap of ground between them is what makes a divided bar readable as
          divisions rather than as one block.
        */
        className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-lg bg-muted"
        role="img"
        aria-label={
          present.length > 0
            ? present.map((b) => `${String(counts[b.key])} ${b.label.toLowerCase()}`).join(", ")
            : "No records."
        }
      >
        {present.map((bucket) => {
          const count = counts[bucket.key];
          const width = pct(count, total);
          return (
            <span
              key={bucket.key}
              className={cn(
                /*
                  `swatch` is the hairline, and it is TRANSPARENT unless a
                  bucket rebinds it. Only the amber does: a bright fill takes
                  its 3:1 from a contrasting BOUNDARY rather than from a darker
                  fill, and requiring the fill to carry it is what made every
                  tone an olive. The other three clear 3:1 unaided, so an edge
                  on them is decoration — and it was drawing a frame round the
                  widest segment on the bar.
                */
                "swatch spring transition-[width]",
                bucket.bar,
              )}
              style={{ width: `${String(width)}%` }}
            />
          );
        })}
      </div>

      <dl className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
        {BUCKETS.filter((b) => counts[b.key] > 0 || b.key !== "undetermined").map((bucket) => {
          const Row = onPick ? "button" : "div";
          return (
            <Row
              key={bucket.key}
              {...(onPick
                ? {
                    type: "button" as const,
                    onClick: () => onPick(bucket.key),
                    title: `Show only ${bucket.label.toLowerCase()} records`,
                  }
                : {})}
              className={cn(
                "focus-ring flex min-w-0 items-center gap-1.5 rounded-sm",
                onPick && "cursor-pointer hover:[&_dt]:text-foreground",
              )}
            >
              <span aria-hidden className={cn("swatch size-2 rounded-full", bucket.dot)} />
              {/*
                The legend's own labels stay uniformly muted whatever their
                tone. A key is not a status: singling one entry out would make
                the key say something its dots already say better.
              */}
              <dt className="text-xs text-muted-foreground">{bucket.label}</dt>
              <dd className="num text-xs font-semibold text-foreground">{counts[bucket.key]}</dd>
            </Row>
          );
        })}
      </dl>
    </div>
  );
}

/** Folds a `DistributionSlice[]` keyed by bucket into the counts the bar takes. */
export function statusCountsOf(slices: readonly { key: string; count: number }[]): StatusCounts {
  const counts: StatusCounts = { active: 0, pending: 0, inactive: 0, undetermined: 0 };
  for (const slice of slices) {
    if (slice.key in counts) counts[slice.key as StatusBucket] += slice.count;
  }
  return counts;
}
