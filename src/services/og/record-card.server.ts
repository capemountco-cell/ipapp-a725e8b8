/**
 * The picture a shared record's link preview carries.
 *
 * A LINK PREVIEW IS THE WHOLE OF WHAT MOST PEOPLE SEE. A record sent in a
 * message arrives as a card, and most recipients decide whether to tap from
 * that card alone — so the card showing prop's front door said nothing about
 * the mark or the invention it pointed at. § Sharing a result already argues
 * this for the landscape: "in a group thread most people never take that tap,
 * so the finding prop worked out arrives as a grey rectangle nobody opens".
 * The same argument, for the record pages.
 *
 * IT IS A REGISTER PICTURE, NOT A COMPOSITION. USPTO drew the mark and USPTO
 * printed the patent figure; prop scales it onto a card-shaped white field and
 * adds nothing. There is no text on it because the card's own title and
 * description already carry the register's words, and drawing type here would
 * mean shipping a font rasteriser to a runtime that has no canvas.
 *
 * EVERY OUTCOME STILL HAS AN IMAGE. A card whose image 404s renders with no
 * image at all — which is the failure this whole change exists to fix — so a
 * mark with no drawing, a patent with no sheet and a source that could not be
 * reached all fall back to prop's own card rather than to nothing.
 */
import { decodePng, encodePng, fitOnto, type Bitmap } from "@/services/image/png";

/**
 * The card is the shape every scraper expects and the shape `og:image:width`
 * and `og:image:height` declare in the root head — so a record card and the
 * default card are interchangeable, and the declaration stays true whichever
 * one a page points at.
 */
export const CARD = { width: 1200, height: 630, inset: 0.82 } as const;

/** Public drawing endpoint. A mark's drawing needs no credential. */
const TSDR_IMAGE = "https://tsdr.uspto.gov/img";

const LIMITS = { bytes: 4 * 1024 * 1024, timeoutMs: 8_000 } as const;

const compose = async (image: Bitmap): Promise<Uint8Array> => encodePng(fitOnto(image, CARD));

/**
 * A trademark's drawing, from TSDR.
 *
 * `undefined` for a serial TSDR has no image for — which it answers with a 404
 * — and for anything that is not a serial. The caller falls back; it never
 * invents a picture for a mark, because a card is forwarded and a wrong drawing
 * on it is a claim about somebody's brand.
 */
export async function markCard(serial: string): Promise<Uint8Array | undefined> {
  const number = serial.replace(/[^0-9]/g, "");
  if (!/^\d{7,8}$/.test(number)) return undefined;

  try {
    const response = await fetch(`${TSDR_IMAGE}/${number}/large`, {
      signal: AbortSignal.timeout(LIMITS.timeoutMs),
      headers: { accept: "image/png" },
    });
    // A 404 here is TSDR answering: this mark has no drawing on file.
    if (!response.ok) return undefined;

    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length > LIMITS.bytes) return undefined;

    const image = await decodePng(bytes);
    return image ? await compose(image) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * A patent's first drawing sheet, through the same pipeline the record pages
 * already use — see § The picture USPTO printed.
 *
 * IT IS ASKED FOR AT CARD RESOLUTION, not at thumbnail size: a scraper fetches
 * this once and shows it large, so a picture crushed for a row would be
 * upscaled into mush. The document download dominates the cost either way.
 */
export async function patentCard(publicationNumber: string): Promise<Uint8Array | undefined> {
  try {
    const { drawingBitmap } = await import("@/services/live/patent-drawing.server");
    const drawn = await drawingBitmap(publicationNumber, Math.round(CARD.width * CARD.inset));
    return drawn ? await compose({ ...drawn.image, channels: 1 }) : undefined;
  } catch {
    return undefined;
  }
}
