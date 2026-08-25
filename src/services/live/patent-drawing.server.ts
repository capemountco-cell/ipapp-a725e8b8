/**
 * Fetching a patent's published document and turning its first drawing sheet
 * into a picture. Every rule lives in `patent-drawing.ts`, which is pure.
 *
 * NO CREDENTIAL, AND THAT IS THE POINT. This endpoint is public — the same
 * status as TSDR's mark drawings, which prop already shows — so a drawing
 * appears on a deployment whose patent key is missing entirely. The record
 * BESIDE it may be unavailable while the picture is not.
 *
 * THE WHOLE DOCUMENT IS FETCHED FOR ONE PAGE, and there is no way around it:
 * the endpoint sends no `Accept-Ranges` and answers a `Range` request with the
 * full 200. So this is deliberately a per-record cost paid on demand — never on
 * a search, never speculatively — and the result is cached by the caller.
 */
import {
  chooseDrawingPage,
  crush,
  encodePng,
  inkBounds,
  pageProfile,
  printNumber,
  readPageImages,
  wrapAsTiff,
  type Grey,
  type PdfPageImage,
} from "./patent-drawing";

/** Public print endpoint of USPTO's patent search. */
const DOCUMENT_URL = "https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf";

/**
 * A ceiling on what will be pulled for one drawing.
 *
 * A published application measured 965 KB; a long one with many drawing sheets
 * runs larger. The cap is a runaway guard rather than a ration — a document
 * past it is reported as unavailable rather than streamed indefinitely.
 */
const LIMITS = { bytes: 12 * 1024 * 1024, timeoutMs: 25_000 } as const;

export type DocumentSource =
  | { outcome: "found"; bytes: Uint8Array; pages: PdfPageImage[] }
  /** The document was retrieved and is not a shape prop can read. */
  | { outcome: "none" }
  | { outcome: "unavailable"; reason: string };

/**
 * The published document, with its page images located.
 *
 * `publicationNumber` is the one this is keyed by — a grant number where there
 * is one, the pre-grant publication otherwise, which is exactly what
 * `SourceRecord.publicationNumber` already holds. An APPLICATION number is not
 * accepted: the print endpoint keys on the published document, and the two are
 * different series, so passing one for the other reaches somebody else's
 * patent rather than an error.
 *
 * IT RETURNS THE WHOLE DOCUMENT RATHER THAN ONE PAGE, which it used to. Page
 * selection needs decoded pixels now — see `chooseDrawingPage` — so a fetch
 * that picked the page itself would have to decode inside a function whose job
 * is a request, and would have to decode again to render what it picked.
 */
export async function fetchDocument(
  publicationNumber: string,
  signal?: AbortSignal | undefined,
): Promise<DocumentSource> {
  // `printNumber` holds every spelling rule and each one was probed — a design
  // grant NEEDS its `D`, and a zero-padded number 404s. See it for the table.
  const number = printNumber(publicationNumber);
  if (!number) return { outcome: "none" };

  try {
    const response = await fetch(`${DOCUMENT_URL}/${number}`, {
      signal: signal ?? AbortSignal.timeout(LIMITS.timeoutMs),
      headers: { accept: "application/pdf" },
    });
    if (!response.ok) {
      return {
        outcome: "unavailable",
        reason: `document request answered ${String(response.status)}`,
      };
    }

    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length > LIMITS.bytes) {
      return { outcome: "unavailable", reason: "document larger than the cap" };
    }

    const pages = readPageImages(bytes);
    if (pages.length === 0) return { outcome: "none" };
    return { outcome: "found", bytes, pages };
  } catch (error) {
    return {
      outcome: "unavailable",
      reason: error instanceof Error ? error.message : "the request did not complete",
    };
  }
}

/**
 * The drawing sheet as a PNG, cropped to its ink and shrunk.
 *
 * THE DECODER IS THE ONE DEPENDENCY, and it is a small pure-JS TIFF reader
 * rather than a PDF renderer. Rasterising a PDF is not possible on the deploy
 * target at all; decoding one Group 4 strip is, because the strip is already an
 * image and only its container had to change.
 *
 * PAGES ARE DECODED ONE AT A TIME AND THE LAST ONE IS KEPT. A letter sheet is
 * 8.4M pixels and the decoder's intermediate is four bytes of every one of
 * them, so holding several at once is tens of megabytes for no reason —
 * selection only ever compares a page against the front page, and the page it
 * settles on is the page that gets rendered, already in hand.
 *
 * `maxEdge` is the caller's: a row wants something small enough to be free, a
 * sheet wants something worth looking at.
 */
export async function drawingPng(
  publicationNumber: string,
  maxEdge: number,
  signal?: AbortSignal | undefined,
): Promise<{ png: Uint8Array; width: number; height: number; page: number } | undefined> {
  const drawn = await drawingBitmap(publicationNumber, maxEdge, signal);
  if (!drawn) return undefined;
  return {
    png: await encodePng(drawn.image),
    width: drawn.image.width,
    height: drawn.image.height,
    page: drawn.page,
  };
}

/**
 * The same drawing as PIXELS, for a caller that is going to compose with it.
 *
 * The link-preview card letterboxes this onto a fixed field, and handing it a
 * PNG would mean encoding a picture in order to decode it again — the one
 * genuinely wasteful step in a path that already spends a megabyte.
 */
export async function drawingBitmap(
  publicationNumber: string,
  maxEdge: number,
  signal?: AbortSignal | undefined,
): Promise<{ image: Grey; page: number } | undefined> {
  const source = await fetchDocument(publicationNumber, signal);
  if (source.outcome !== "found") return undefined;

  const { default: UTIF } = await import("utif");

  const decode = (image: PdfPageImage): Grey | undefined => {
    const tiff = wrapAsTiff(image, source.bytes.subarray(image.start, image.start + image.length));
    const ifds = UTIF.decode(tiff);
    const ifd = ifds[0];
    if (!ifd) return undefined;
    UTIF.decodeImage(tiff, ifd);
    const rgba = UTIF.toRGBA8(ifd);

    /*
      ONE CHANNEL IS ENOUGH. The source is bitonal, so red carries the whole
      picture and keeping the other three would triple the working set for a
      greyscale PNG that discards them again.
    */
    const pixels = new Uint8Array(image.width * image.height);
    for (let i = 0; i < pixels.length; i++) pixels[i] = rgba[i * 4]!;
    return { width: image.width, height: image.height, pixels };
  };

  /*
    ONE PAGE IS HELD AT A TIME, NOT ALL OF THEM. A letter sheet decodes to 8.4M
    bytes and the decoder's own intermediate is four times that, so keeping
    every candidate to save a re-decode would be tens of megabytes to spare
    400ms. The page selection settles on is USUALLY the last one profiled — the
    vertical-run test returns the moment it finds line art — so the re-decode is
    paid only on the ink fallback.
  */
  let held: { page: PdfPageImage; grey: Grey } | undefined;
  const sheet = chooseDrawingPage(source.pages, (image) => {
    const grey = decode(image);
    if (!grey) return undefined;
    held = { page: image, grey };
    return pageProfile(grey);
  });
  if (!sheet) return undefined;

  const grey = held?.page === sheet ? held.grey : decode(sheet);
  if (!grey) return undefined;

  const box = inkBounds(grey);
  if (!box) return undefined;

  return { image: crush(grey, box, maxEdge), page: sheet.page };
}
