/**
 * A patent's drawing, pulled out of the document USPTO publishes — pure, so the
 * whole pipeline can be asserted against a real file without a network.
 *
 * WHY THIS EXISTS AT ALL. A trademark has a drawing one request away: TSDR
 * serves a PNG per serial with no credential. A patent has no equivalent, and
 * that was established by probing rather than assumed — every document and
 * drawing route under the Open Data Portal answers `403 Missing Authentication
 * Token`, which is what an unmatched route returns, while `{id}` and
 * `{id}/assignment` answer `401`. Google's image host needs a path only a
 * scrape of its page would give, and § Out of scope forbids that.
 *
 * WHAT IS REACHABLE is the whole published document as a PDF, from USPTO's
 * public search print endpoint, with no credential. Measured on US 2026/0244279
 * A1: 965 KB, 16 pages.
 *
 * AND IT IS AN UNUSUALLY EASY PDF, which is what makes this worth doing. PDF
 * 1.2, a classic cross-reference table, no object streams and no compressed
 * structure — and every page is ONE bitonal image, `CCITTFaxDecode` with
 * `/K -1`, which is exactly TIFF's Group 4 compression. So a page is found by
 * reading the file's own object dictionaries, and turned into an image by
 * wrapping its bytes in a TIFF header. Nothing here parses PDF in general; it
 * reads the one shape USPTO actually emits, and says so when it meets another.
 */

/**
 * The number USPTO's print endpoint is keyed by, out of whatever prop holds.
 *
 * EVERY RULE HERE WAS PROBED, because getting it wrong is silent. The endpoint
 * takes a bare number with its letter prefix and no padding, and it answers a
 * malformed one with a 404 — indistinguishable, downstream, from a patent that
 * simply has no drawings. Measured live:
 *
 *   20260244279  200, 16pp   a pre-grant publication, eleven digits
 *   11000000     200,  8pp   a utility grant
 *   D900000      200, 10pp   a design grant — the D is REQUIRED
 *   PP30000      200,  5pp   a plant grant
 *   RE45000      200,  8pp   a reissue
 *   900000       400         the same design with its D stripped
 *   D0900000     404         the same design zero-padded to eight
 *   011000000    404         the same utility zero-padded
 *   US11000000B2 400         the WIPO ST.16 spelling
 *
 * So the prefix is kept, the country and kind codes are dropped, and leading
 * zeros go. `undefined` for anything that is not one of these shapes: a request
 * prop cannot form is one it must not make, and a guess here spends a megabyte
 * to be told 404.
 */
export function printNumber(raw: string | undefined): string | undefined {
  const clean = (raw ?? "").replace(/[^0-9A-Za-z]/g, "").toUpperCase();
  // A leading `US` is the country code, not a series: `US11000000B2`. It is
  // dropped only when digits follow, so it can never eat a real prefix.
  const bare = clean.replace(/^US(?=[A-Z]*\d)/, "").replace(/[A-Z]\d?$/, "");

  const parts = /^([A-Z]{0,2})0*(\d+)$/.exec(bare);
  if (!parts) return undefined;
  const [, prefix = "", digits = ""] = parts;

  // A pre-grant publication is eleven digits and carries no prefix; a grant is
  // six to eight. Nothing else this endpoint answers to.
  if (prefix && !/^(D|PP|RE)$/.test(prefix)) return undefined;
  if (
    prefix ? digits.length > 8 : !(digits.length >= 6 && digits.length <= 8) && digits.length !== 11
  ) {
    return undefined;
  }

  return `${prefix}${digits}`;
}

/** One page's image, as the document stores it. */
export interface PdfPageImage {
  /** 1-based, in document order. */
  page: number;
  width: number;
  height: number;
  /** Byte offset of the raw stream within the document. */
  start: number;
  /** Compressed length. The SELECTION rule uses this and never decodes. */
  length: number;
  /**
   * CCITT's own `BlackIs1`. Default false, meaning a 0 bit is black — the
   * opposite of TIFF's default, which is why the wrapper states photometric
   * explicitly rather than leaving it to a default nobody agrees on.
   */
  blackIs1: boolean;
}

/*
  Object header, dictionary, then `stream`. Written against the file USPTO
  emits: `12 0 obj<< … >> stream`. The dictionary is matched lazily so a `>>`
  inside a nested dictionary — `/DecodeParms << … >>` — does not end it early.
*/
const OBJECT = /(\d+)\s+0\s+obj\s*<<([\s\S]*?)>>\s*stream\r?\n?/g;

const intOf = (dict: string, key: string): number =>
  Number(new RegExp(`/${key}\\s+(\\d+)`).exec(dict)?.[1] ?? 0);

/**
 * Every page image in the document, in order.
 *
 * Returns an empty list for anything that is not the shape described above —
 * a document with text pages, or a PDF built by another tool. An empty list is
 * "prop cannot read this one", never "this patent has no drawings".
 */
export function readPageImages(pdf: Uint8Array): PdfPageImage[] {
  // Latin-1 keeps one byte to one character, so a regex index IS a byte offset.
  const text = new TextDecoder("latin1").decode(pdf);
  const images: PdfPageImage[] = [];

  OBJECT.lastIndex = 0;
  for (let match = OBJECT.exec(text); match; match = OBJECT.exec(text)) {
    const dict = match[2] ?? "";
    if (!/\/Subtype\s*\/Image/.test(dict)) continue;
    // Only the one filter this reads. Anything else is left alone rather than
    // fed to a decoder that would produce a plausible wrong picture.
    if (!/\/Filter\s*\/CCITTFaxDecode/.test(dict)) continue;

    const width = intOf(dict, "Width");
    const height = intOf(dict, "Height");
    const length = intOf(dict, "Length");
    if (!width || !height || !length) continue;

    images.push({
      page: images.length + 1,
      width,
      height,
      start: match.index + match[0].length,
      length,
      blackIs1: /\/BlackIs1\s+true/.test(dict),
    });
  }

  return images;
}

/**
 * Which page is the DRAWING SHEET a reader should be shown.
 *
 * THE DRAWINGS COME FIRST, AND THAT IS A RULE RATHER THAN A HABIT. 37 CFR 1.77
 * orders a published application: the drawings precede the specification. So
 * the answer is usually page two, and the whole question is whether page two is
 * really a drawing — a plant patent puts its botanical description there, and a
 * utility patent often carries its references onto a second bibliographic
 * sheet.
 *
 * A SIZE RULE ANSWERED THAT AND ANSWERED IT WRONG TWICE. The first version
 * compared each page's COMPRESSED LENGTH against the document's median and took
 * the sparsest: line art compresses to a tenth of body text, so on an ordinary
 * utility patent the separation is an order of magnitude and it costs no pixels
 * at all. Measured on US D900,000 it returned FIG. 8 — a design patent is ALL
 * drawings, its ten pages ran 27-74 KB with no text population anywhere in
 * them, so the median was itself a drawing and "sparsest" picked the emptiest
 * sheet. FIG. 1, the perspective view a reader recognises the article from, was
 * on page two the whole time. And on US 11,000,000 the sparsest page was the
 * REFERENCES CITED continuation: fourteen lines of citations on an otherwise
 * empty sheet compress smaller than any drawing in the document.
 *
 * SO A PAGE IS READ RATHER THAN WEIGHED, and the test that separates them is
 * the one thing type cannot do: RUN VERTICALLY. Measured over 47 pages of five
 * real documents — a publication, a utility grant, a design grant, a plant
 * patent and a reissue — the longest unbroken column of ink was:
 *
 *   16 text pages          34-37px, every one of them
 *    5 front pages         89-941px
 *   24 drawing sheets      34-2395px
 *
 * All sixteen text pages sit inside a four-pixel band, because the bound on a
 * text page is the height of a line of type and USPTO sets the type. A drawing
 * has borders, leader lines and section lines that run for hundreds. So a run
 * longer than half again a line of type is line art, and `LINE_RATIO` states
 * that as a share of the SHEET so it survives a document scanned at another
 * resolution.
 *
 * THE INK TEST STAYS AS THE FALLBACK, because three of those 24 drawings had
 * no long vertical stroke either — a plant patent's stippled illustration
 * measured 36px, inside the text band. There the document's own FRONT PAGE is
 * the reference specimen: every published US patent begins with one, and it is
 * a KNOWN MIXTURE of dense bibliographic text and a representative figure, so
 * it sits between the two populations by construction rather than by tuning.
 * Measured ink fractions: front 3.7-5.9%, drawings 0.4-5.0%, description
 * 6.1-7.8%. Between them the two tests are five for five.
 *
 * IT COSTS A DECODE PER PAGE EXAMINED, which the size rule did not, and that is
 * the price of the correction: typically two — the front page and page two — at
 * roughly 400ms each, against a document download that already costs more.
 * `PHOTO_RATIO` bounds the worst case without decoding anything: a page more
 * than three times the front page's compressed size is a HALFTONE, which line
 * art never is. Measured, it skips a plant patent's colour photographs (3.8x
 * and 4.9x, over a second each to decode) and nothing else — a design patent's
 * densest sheet is 1.2x its front page and every description page measured came
 * in under 2.5x.
 */
export const DECODE_LIMIT = 6;
export const PHOTO_RATIO = 3;
export const LINE_RATIO = 0.015;

export function chooseDrawingPage(
  images: readonly PdfPageImage[],
  /** The page's profile, or `undefined` when it could not be decoded. */
  profileOf: (image: PdfPageImage) => PageProfile | undefined,
): PdfPageImage | undefined {
  const front = images[0];
  if (!front || images.length < 2) return undefined;

  const frontProfile = profileOf(front);
  if (!frontProfile) return undefined;

  const candidates = images
    .slice(1, DECODE_LIMIT)
    .filter((page) => page.length <= front.length * PHOTO_RATIO);

  // Each candidate is profiled at most ONCE. The second pass reads what the
  // first measured, because profiling means decoding and a decode is the
  // expensive step in this whole path.
  const seen = new Map<PdfPageImage, PageProfile>();

  for (const page of candidates) {
    const profile = profileOf(page);
    if (!profile) continue;
    seen.set(page, profile);
    if (profile.verticalRun > page.height * LINE_RATIO) return page;
  }

  for (const page of candidates) {
    const profile = seen.get(page);
    // Strictly sparser. A tie is not evidence.
    if (profile && profile.ink < frontProfile.ink) return page;
  }

  /*
    `undefined` IS A REAL ANSWER. A chemical or software patent may genuinely
    publish no drawing sheet, and inventing one out of its description pages
    would be worse than showing none — which is what this whole surface does
    when there is nothing: nothing.
  */
  return undefined;
}

/**
 * The page's bytes wrapped in a TIFF header, which costs no decoding.
 *
 * CCITT Group 4 IS TIFF compression 4 — the same bits, described by a different
 * container — so the whole conversion is about two hundred bytes of header in
 * front of the stream the PDF already holds.
 *
 * PHOTOMETRIC IS STATED, NEVER DEFAULTED. PDF's `CCITTFaxDecode` writes a 0 bit
 * for black unless `BlackIs1` says otherwise; TIFF calls that `WhiteIsZero`
 * only when photometric is 0. Getting it wrong yields a perfectly decoded
 * NEGATIVE — 96% ink instead of 4% — which looks like a broken image rather
 * than an inverted one, so it is derived from the flag rather than assumed.
 */
export function wrapAsTiff(page: PdfPageImage, stream: Uint8Array): Uint8Array {
  const entries: Array<[tag: number, type: number, value: number]> = [
    [256, 4, page.width], // ImageWidth
    [257, 4, page.height], // ImageLength
    [258, 3, 1], // BitsPerSample
    [259, 3, 4], // Compression: Group 4
    [262, 3, page.blackIs1 ? 1 : 0], // Photometric
    [273, 4, 0], // StripOffsets, filled below
    [277, 3, 1], // SamplesPerPixel
    [278, 4, page.height], // RowsPerStrip — one strip
    [279, 4, stream.length], // StripByteCounts
  ];

  const headerLength = 8 + 2 + 12 * entries.length + 4;
  entries[5] = [273, 4, headerLength];

  const out = new Uint8Array(headerLength + stream.length);
  const view = new DataView(out.buffer);
  out[0] = 0x49;
  out[1] = 0x49; // "II" — little-endian
  view.setUint16(2, 42, true);
  view.setUint32(4, 8, true);
  view.setUint16(8, entries.length, true);

  entries.forEach(([tag, type, value], index) => {
    const at = 10 + index * 12;
    view.setUint16(at, tag, true);
    view.setUint16(at + 2, type, true);
    view.setUint32(at + 4, 1, true);
    // A SHORT sits in the low half of the value field; a LONG fills it.
    if (type === 3) view.setUint16(at + 8, value, true);
    else view.setUint32(at + 8, value, true);
  });
  view.setUint32(10 + entries.length * 12, 0, true);

  out.set(stream, headerLength);
  return out;
}

/* ---------- from a decoded bitmap to something a browser shows ---------- */

/** A decoded page: one byte per pixel, 0 black through 255 white. */
export interface Grey {
  width: number;
  height: number;
  pixels: Uint8Array;
}

/** What one decoded page looks like, in the two numbers that tell it apart. */
export interface PageProfile {
  /** Share of the sheet that is ink, 0 to 1. */
  ink: number;
  /** The longest unbroken column of ink anywhere on the sheet, in pixels. */
  verticalRun: number;
}

/**
 * Both measurements in ONE row-major pass.
 *
 * A COLUMN-MAJOR SCAN WOULD READ THE SAME PIXELS AND COST FAR MORE — the page
 * is a row-major byte array, so walking down a column touches a new cache line
 * on every step. Carrying one open run-length per COLUMN turns the vertical
 * measurement into a row-major pass: 8.4M pixels in about 15ms, against the
 * ~400ms the decode ahead of it costs.
 *
 * Unstrided, unlike `inkBounds`, and deliberately: a bounding box survives
 * sampling because it only needs the outermost ink, while a run length does
 * not — sampling every sixth row would report a 34px line of type as 5 and a
 * 60px stroke as 10, which is the whole distinction reduced to noise.
 */
export function pageProfile(image: Grey, threshold = 128): PageProfile {
  const open = new Uint16Array(image.width);
  let ink = 0;
  let verticalRun = 0;

  for (let y = 0; y < image.height; y++) {
    const row = y * image.width;
    for (let x = 0; x < image.width; x++) {
      if (image.pixels[row + x]! < threshold) {
        ink += 1;
        const run = (open[x] = (open[x] ?? 0) + 1);
        if (run > verticalRun) verticalRun = run;
      } else {
        open[x] = 0;
      }
    }
  }

  return { ink: ink / (image.width * image.height), verticalRun };
}

/**
 * The box the ink actually occupies, with a small margin.
 *
 * A DRAWING SHEET IS MOSTLY MARGIN. Measured on the same publication, FIG. 1A
 * and 1B occupy about a fifth of a 2550x3299 sheet, with the rest white and a
 * page header across the top. Shown uncropped at thumbnail size the figure is
 * a few dozen pixels of grey — technically the drawing and useless as one.
 *
 * The scan is on a stride rather than every pixel: an eighth of the rows and
 * columns is more than enough to find a bounding box on line art, and it makes
 * the pass cheap enough to run per request.
 */
export const HEADER_BAND = 0.1;

export function inkBounds(
  image: Grey,
  threshold = 128,
): { x: number; y: number; width: number; height: number } | undefined {
  const stride = Math.max(1, Math.floor(image.width / 400));
  let left = image.width;
  let right = -1;
  let top = image.height;
  let bottom = -1;

  /*
    THE RUNNING HEAD IS EXCLUDED FROM THE BOX, AND ONLY FROM THE BOX. Every
    USPTO drawing sheet carries "Patent Application Publication · <date> · Sheet
    1 of 7 · US 2026/0244279 A1" across the top, edge to edge. It is ink, so a
    bounding box that counts it is always the full width of the sheet — measured
    on the fixture, 1866px of box for figures occupying about 1100 of it, with
    the difference spent on white either side of the drawing.

    A TENTH, AND THE FIRST NUMBER WAS MEASURED WRONG. Six percent looked like
    a generous allowance for a line of type an inch down a letter sheet, and it
    changed nothing: the head on the fixture starts at y=230 of 3299, which is
    seven percent, so the band ended above it and the box still opened at the
    top of the page. The topmost ink was printed and read rather than assumed,
    which is the only reason this is 0.1.

    It is dropped from the SCAN rather than cropped away afterwards, so a sheet
    whose art really does reach up there still keeps whatever ink sits below
    the band.
  */
  const first = Math.floor(image.height * HEADER_BAND);

  for (let y = first; y < image.height; y += stride) {
    const row = y * image.width;
    for (let x = 0; x < image.width; x += stride) {
      if (image.pixels[row + x]! >= threshold) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }

  if (right < 0 || bottom < 0) return undefined;

  // A margin of 2% of the sheet, so the figure is not cropped flush to its own
  // outermost stroke.
  const pad = Math.round(image.width * 0.02);
  const x = Math.max(0, left - pad);
  const y = Math.max(0, top - pad);
  return {
    x,
    y,
    width: Math.min(image.width - x, right - left + 2 * pad),
    height: Math.min(image.height - y, bottom - top + 2 * pad),
  };
}

/**
 * Crops and box-averages down to a maximum edge.
 *
 * BOX AVERAGING RATHER THAN SAMPLING, because the source is BITONAL: every
 * pixel is pure black or pure white, so dropping pixels turns a one-pixel line
 * into a dashed one, and thin leader lines disappear entirely. Averaging turns
 * the same line into a grey — which is what makes a shrunken engineering
 * drawing readable at all.
 */
export function crush(
  image: Grey,
  box: { x: number; y: number; width: number; height: number },
  maxEdge: number,
): Grey {
  const scale = Math.max(1, Math.ceil(Math.max(box.width, box.height) / maxEdge));
  const width = Math.max(1, Math.floor(box.width / scale));
  const height = Math.max(1, Math.floor(box.height / scale));
  const pixels = new Uint8Array(width * height);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0;
      for (let dy = 0; dy < scale; dy++) {
        const row = (box.y + y * scale + dy) * image.width + box.x + x * scale;
        for (let dx = 0; dx < scale; dx++) sum += image.pixels[row + dx] ?? 255;
      }
      pixels[y * width + x] = Math.round(sum / (scale * scale));
    }
  }

  return { width, height, pixels };
}

/* ---------- PNG ---------- */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

const crc32 = (bytes: Uint8Array): number => {
  let c = 0xffffffff;
  for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

const chunk = (type: string, data: Uint8Array): Uint8Array => {
  const body = new Uint8Array(4 + data.length);
  for (let i = 0; i < 4; i++) body[i] = type.charCodeAt(i);
  body.set(data, 4);

  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(body, 4);
  view.setUint32(8 + data.length, crc32(body));
  return out;
};

/**
 * A greyscale PNG.
 *
 * `CompressionStream` rather than a bundled deflate: it is present on the
 * deploy target and in the test runner, it produces the zlib wrapper PNG wants
 * exactly, and it keeps a compression library out of a build that would have to
 * ship it to reach one image.
 */
export async function encodePng(image: Grey): Promise<Uint8Array> {
  // One filter byte per row. Filter 0 (none) — the source is line art on white,
  // where the neighbour predictors buy little and cost a pass.
  const raw = new Uint8Array(image.height * (image.width + 1));
  for (let y = 0; y < image.height; y++) {
    raw[y * (image.width + 1)] = 0;
    raw.set(
      image.pixels.subarray(y * image.width, (y + 1) * image.width),
      y * (image.width + 1) + 1,
    );
  }

  const deflated = new Uint8Array(
    await new Response(
      new Blob([raw as BlobPart]).stream().pipeThrough(new CompressionStream("deflate")),
    ).arrayBuffer(),
  );

  const ihdr = new Uint8Array(13);
  const head = new DataView(ihdr.buffer);
  head.setUint32(0, image.width);
  head.setUint32(4, image.height);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 0; // colour type: greyscale

  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflated),
    chunk("IEND", new Uint8Array(0)),
  ];
  const png = new Uint8Array(parts.reduce((n, part) => n + part.length, 0));
  let at = 0;
  for (const part of parts) {
    png.set(part, at);
    at += part.length;
  }
  return png;
}
