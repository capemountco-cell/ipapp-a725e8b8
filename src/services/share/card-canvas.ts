/**
 * Paints a `ShareCard` onto a canvas and hands back a PNG.
 *
 * THE THIN HALF. `card.ts` decides what the card says and holds every rule;
 * this only puts it on pixels. It is separate because a canvas needs a browser
 * and the composition does not — the same split as the pure mappers beside the
 * server modules everywhere else in prop.
 *
 * DRAWN IN THE BROWSER, NOT ON A SERVER. The figures are already on screen, so
 * rendering them costs nothing and reaches no network: no vendor, no metered
 * call, and it works with the whole app offline. A server renderer would need
 * a headless browser and would turn one tap into a round trip.
 */
import { encode } from "uqr";
import {
  CARD,
  BUCKET_FILL,
  SEGMENT_EDGE,
  INK,
  RHYTHM,
  layoutShareCard,
  type ShareCard,
} from "./card";

const FONT =
  '"Hanken Grotesk", ui-sans-serif, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif';
/*
  THE WORDMARK IS THE THING ITSELF, SO IT IS SET IN THE DISPLAY SERIF — the
  same rule every other surface follows. The card is painted in the browser
  with the app's stylesheet already active, so the loaded webfont is available
  to the canvas; the stack falls back the way the app's does, and a card set in
  Georgia is still a serif wordmark rather than a different one.
*/
const DISPLAY_FONT = '"Instrument Serif", ui-serif, Georgia, Cambria, "Times New Roman", serif';

/*
  The gap between two bar segments, in card pixels. Two at 1200px wide, which
  is one pixel at the ~600px a thread thumbnail shows and still separates the
  tones there. It is a SEPARATOR rather than a unit of the layout, so it is not
  in `RHYTHM`: nothing measures against it and nothing else moves when it does.
*/
const SEGMENT_GAP = 2;

/*
  The undetermined hatch, in card pixels. Scaled up from the app's 3px stripe
  by the same ratio the bar is: this card is drawn at 1200px wide for a panel
  designed at 390, so a stripe that reads on screen has to be thicker here or
  it disappears into the resampling every share platform does.
*/
const HATCH_WIDTH = 3;
const HATCH_PITCH = 9;

/** The card is a fixed 1200 wide whatever screen drew it; its height is measured. */
export function paintShareCard(canvas: HTMLCanvasElement, card: ShareCard): void {
  const { width, pad } = CARD;
  const probe = canvas.getContext("2d");
  if (!probe) return;

  const measure = (text: string, size: number, weight: number) => {
    probe.font = `${String(weight)} ${String(size)}px ${FONT}`;
    return probe.measureText(text).width;
  };
  const layout = layoutShareCard(card, measure);

  canvas.width = width;
  canvas.height = layout.height;

  // Sizing a canvas resets its context, so everything below is drawn after.
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.fillStyle = INK.card;
  ctx.fillRect(0, 0, width, layout.height);
  ctx.textBaseline = "alphabetic";

  const inner = width - pad * 2;
  let y = pad;

  /* ---------- eyebrow, and the date beside it ---------- */
  ctx.font = `500 ${String(RHYTHM.eyebrow)}px ${FONT}`;
  ctx.fillStyle = INK.muted;
  y += RHYTHM.eyebrow;
  ctx.textAlign = "left";
  /*
    `letterSpacing` is a recent addition to the 2D context and prop runs on
    engines that predate it. Assigning to it is harmless where it is missing —
    the property is simply ignored — so the eyebrow gets its tracking where the
    engine has it and reads as ordinary caps where it does not.
  */
  ctx.letterSpacing = "2.4px";
  ctx.fillText(card.eyebrow.toUpperCase(), pad, y);
  ctx.letterSpacing = "0px";
  ctx.font = `400 26px ${FONT}`;
  ctx.textAlign = "right";
  ctx.fillText(card.taken, width - pad, y);
  ctx.textAlign = "left";

  /* ---------- the verdict ---------- */
  ctx.font = `600 ${String(layout.verdictSize)}px ${FONT}`;
  ctx.fillStyle = INK.foreground;
  y += RHYTHM.gapAfterEyebrow;
  for (const line of layout.verdict) {
    y += layout.verdictLineHeight;
    ctx.fillText(line, pad, y);
  }

  /* ---------- the proportion bar ---------- */
  y += RHYTHM.gapBeforeBar;
  round(ctx, pad, y, inner, RHYTHM.bar, RHYTHM.bar / 2);
  ctx.fillStyle = INK.track;
  ctx.fill();

  const drawn = card.segments.filter((s) => s.count > 0);
  if (drawn.length > 0) {
    ctx.save();
    round(ctx, pad, y, inner, RHYTHM.bar, RHYTHM.bar / 2);
    ctx.clip();
    let x = pad;
    for (const [index, segment] of drawn.entries()) {
      const w = inner * segment.fraction;
      ctx.fillStyle = BUCKET_FILL[segment.bucket];
      ctx.fillRect(x, y, w + 1, RHYTHM.bar);
      /*
        UNDETERMINED IS HATCHED HERE TOO, BECAUSE THE APP HATCHES IT.

        The texture is a second channel that greyscale and every kind of colour
        blindness leave alone — which matters most on a picture, since a card is
        read at whatever size a thread renders it. Leaving it a flat grey would
        also have the card and the screen disagree about what a bucket looks
        like, and a second copy quietly drifting from the first is the exact
        defect this module's palette already paid for once.
      */
      if (segment.bucket === "undetermined") {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, w + 1, RHYTHM.bar);
        ctx.clip();
        ctx.strokeStyle = INK.card;
        ctx.lineWidth = HATCH_WIDTH;
        // 45 degrees, so it cannot be read as one of the card's own rules.
        for (let d = -RHYTHM.bar; d < w + RHYTHM.bar; d += HATCH_PITCH) {
          ctx.beginPath();
          ctx.moveTo(x + d, y + RHYTHM.bar);
          ctx.lineTo(x + d + RHYTHM.bar, y);
          ctx.stroke();
        }
        ctx.restore();
      }
      /*
        AND AN INK HAIRLINE INSIDE EACH SEGMENT, WHICH IS WHAT LETS THE AMBER
        BE AN AMBER. `pending` measures 1.8:1 against this card on its own; a
        graphical object may take that contrast from its BOUNDARY instead, and
        requiring the fill to carry it is what kept every tone an olive. Drawn
        inset so it never changes a segment's width — the widths are the
        proportions the card is reporting.
      */
      ctx.strokeStyle = SEGMENT_EDGE;
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, RHYTHM.bar - 1);
      /*
        A HAIRLINE OF GROUND BETWEEN SEGMENTS, NOT A HAIR OF OVERLAP.

        This used to draw the segments a pixel wide so rounding could never
        leave a seam of track showing through. On a palette whose four tones
        were far apart in value that was right; on bone no adjacent pair
        reaches the 3:1 two touching graphical objects need — active against
        pending is 2.34:1 at best and 1.5:1 at worst — so a continuous bar is
        one block whose proportions cannot be read. See `INK.ground`.
      */
      if (index < drawn.length - 1) {
        ctx.fillStyle = INK.ground;
        ctx.fillRect(x + w, y, SEGMENT_GAP, RHYTHM.bar);
      }
      x += w;
    }
    ctx.restore();
  }
  y += RHYTHM.bar;

  /* ---------- the legend ---------- */
  y += RHYTHM.gapBeforeLegend;
  let lx = pad;
  for (const segment of card.segments) {
    ctx.beginPath();
    ctx.arc(lx + 7, y - 8, 7, 0, Math.PI * 2);
    ctx.fillStyle = BUCKET_FILL[segment.bucket];
    ctx.fill();
    // The same edge the segments carry, for the same reason: a 14px amber dot
    // on a near-white card has no boundary of its own.
    ctx.strokeStyle = SEGMENT_EDGE;
    ctx.lineWidth = 1;
    ctx.stroke();
    lx += 26;

    ctx.font = `400 ${String(RHYTHM.legend)}px ${FONT}`;
    ctx.fillStyle = INK.muted;
    ctx.fillText(segment.label, lx, y);
    lx += ctx.measureText(segment.label).width + 12;

    ctx.font = `600 ${String(RHYTHM.legend)}px ${FONT}`;
    ctx.fillStyle = INK.foreground;
    const count = String(segment.count);
    ctx.fillText(count, lx, y);
    lx += ctx.measureText(count).width + 40;
  }

  /* ---------- the caveat ---------- */
  y += RHYTHM.gapBeforeCaveat;
  ctx.font = `400 28px ${FONT}`;
  ctx.fillStyle = INK.muted;
  for (const line of layout.caveat) {
    y += RHYTHM.caveatLine;
    ctx.fillText(line, pad, y);
  }

  /* ---------- the footer: who counted it, and where it stays live ---------- */
  const bottom = layout.height - pad;
  const bandTop = bottom - RHYTHM.footer;
  ctx.strokeStyle = INK.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad, bandTop);
  ctx.lineTo(width - pad, bandTop);
  ctx.stroke();

  const midline = bandTop + (RHYTHM.footer + 28) / 2;

  ctx.font = `400 46px ${DISPLAY_FONT}`;
  ctx.fillStyle = INK.foreground;
  ctx.fillText("Bird", pad, midline);

  /*
    THE QR IS THE ADDRESS, NOT A DECORATION. A picture is forwarded, screenshot
    and photographed off somebody's screen, and at each of those the typed link
    is the first thing to become unusable — a phone camera cannot tap it. The
    code carries the same short URL the text does, so a reader in front of a
    screen reaches the live records without retyping anything.

    Drawn to the RIGHT of the address, hard against the margin: it is the thing
    a camera hunts for, and an edge is easier to find than a middle. Its SIZE
    is a module-count decision rather than a corner-sized one — see `RHYTHM.qr`,
    where the arithmetic lives.
  */
  const qr = encode(card.qrValue, { border: 1, ecc: "M" });
  /*
    A WHOLE NUMBER OF PIXELS PER MODULE, WHICH IS WHY THE BOX IS A CEILING AND
    NOT A SIZE. Dividing the box by the module count gives a fraction, and a
    fractional grid has to be rounded somewhere: every module then lands a
    fraction of a pixel off its neighbour and the edges anti-alias into grey.
    Measured with a decoder, that is worth more than size — a 124px code, where
    31 modules divide exactly into 4px, survives being forwarded as a 400px
    thumbnail, and a 132px one drawn on a fractional grid does not.

    So the largest module that fits is chosen and the code is drawn at exactly
    that: crisp at any size, and never wider than the box the footer is built
    around.
  */
  const module = Math.max(1, Math.floor(RHYTHM.qr / qr.size));
  const size = module * qr.size;
  const qrX = width - pad - size;
  /*
    ROUNDED, because centring in the band gives a half pixel whenever the two
    differ by an odd number — and half a pixel of offset anti-aliases every
    module edge in the code, which is the same loss as drawing it on a
    fractional grid. Integral position, integral module: the code is exact
    black and white and nothing else.
  */
  const qrY = Math.round(bandTop + (RHYTHM.footer - size) / 2);

  ctx.fillStyle = INK.card;
  ctx.fillRect(qrX, qrY, size, size);
  ctx.fillStyle = INK.foreground;
  for (let row = 0; row < qr.size; row++) {
    for (let col = 0; col < qr.size; col++) {
      if (!qr.data[row]?.[col]) continue;
      // Exact: the grid is integral, so neither a gap nor an overlap is possible.
      ctx.fillRect(qrX + col * module, qrY + row * module, module, module);
    }
  }

  ctx.font = `400 28px ${FONT}`;
  ctx.fillStyle = INK.muted;
  ctx.textAlign = "right";
  ctx.fillText(card.address, qrX - 22, midline);
  ctx.textAlign = "left";
}

function round(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** The PNG, or `undefined` where a canvas cannot produce one. */
export async function shareCardBlob(card: ShareCard): Promise<Blob | undefined> {
  if (typeof document === "undefined") return undefined;
  const canvas = document.createElement("canvas");
  paintShareCard(canvas, card);
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob ?? undefined), "image/png");
  });
}
