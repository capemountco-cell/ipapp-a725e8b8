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
import { CARD, BUCKET_FILL, INK, RHYTHM, layoutShareCard, type ShareCard } from "./card";

const FONT = 'ui-sans-serif, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif';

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
    for (const segment of drawn) {
      const w = inner * segment.fraction;
      ctx.fillStyle = BUCKET_FILL[segment.bucket];
      // A hair of overlap, so rounding between segments cannot leave a seam of
      // track showing through a bar that is meant to be continuous.
      ctx.fillRect(x, y, w + 1, RHYTHM.bar);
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
  const footerY = layout.height - pad;
  ctx.strokeStyle = INK.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad, footerY - RHYTHM.footer);
  ctx.lineTo(width - pad, footerY - RHYTHM.footer);
  ctx.stroke();

  ctx.font = `700 38px ${FONT}`;
  ctx.fillStyle = INK.foreground;
  ctx.fillText("prop", pad, footerY - 8);

  ctx.font = `400 28px ${FONT}`;
  ctx.fillStyle = INK.muted;
  ctx.textAlign = "right";
  ctx.fillText(card.address, width - pad, footerY - 10);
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
