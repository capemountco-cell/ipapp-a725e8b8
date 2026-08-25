/**
 * The drawing pipeline, against a REAL published application.
 *
 * The fixture is the head of US 2026/0244279 A1 as USPTO's public print
 * endpoint serves it — captured, trimmed to its first four page objects, never
 * hand-written. § Test fixtures: an idealised PDF would agree with whatever the
 * parser happens to do, and the whole risk here is that the parser reads a file
 * nobody wrote for it.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  DECODE_LIMIT,
  HEADER_BAND,
  LINE_RATIO,
  PHOTO_RATIO,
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

const pdf = new Uint8Array(
  readFileSync(
    path.join(path.dirname(fileURLToPath(import.meta.url)), "__fixtures__/uspto-publication.pdf"),
  ),
);

describe("printNumber", () => {
  /*
   * EVERY ONE OF THESE WAS PROBED AGAINST THE LIVE ENDPOINT, because a wrong
   * spelling answers 404 and a 404 is indistinguishable downstream from a
   * patent with no drawings. The endpoint's own answers, measured:
   * `D900000` 200 · `900000` 400 · `D0900000` 404 · `011000000` 404 ·
   * `US11000000B2` 400.
   */
  it("keeps the series prefix, which a design grant cannot be found without", () => {
    expect(printNumber("D900000")).toBe("D900000");
    expect(printNumber("D 900,000")).toBe("D900000");
    expect(printNumber("PP30000")).toBe("PP30000");
    expect(printNumber("RE45000")).toBe("RE45000");
  });

  it("drops the padding and the ST.16 decoration the endpoint refuses", () => {
    expect(printNumber("D0900000")).toBe("D900000");
    expect(printNumber("011000000")).toBe("11000000");
    expect(printNumber("US11000000B2")).toBe("11000000");
    expect(printNumber("US 2026/0244279 A1")).toBe("20260244279");
  });

  /*
   * A REQUEST PROP CANNOT FORM IS ONE IT MUST NOT MAKE. Guessing here spends a
   * megabyte of somebody's document endpoint to be told 404, and then reports
   * the 404 as "this patent has no drawings".
   */
  it("claims nothing about a number it does not recognise", () => {
    expect(printNumber("EP1234567")).toBeUndefined();
    expect(printNumber("1234")).toBeUndefined();
    expect(printNumber("abc")).toBeUndefined();
    expect(printNumber("")).toBeUndefined();
    expect(printNumber(undefined)).toBeUndefined();
  });
});

describe("readPageImages", () => {
  it("finds each page's image in the document USPTO actually publishes", () => {
    const pages = readPageImages(pdf);
    expect(pages.length).toBeGreaterThanOrEqual(3);

    // Every page of a US publication is one bitonal image at the same size.
    for (const page of pages) {
      expect(page.width).toBe(2550);
      expect(page.height).toBe(3299);
      expect(page.length).toBeGreaterThan(0);
      expect(page.start + page.length).toBeLessThanOrEqual(pdf.length);
    }
  });

  /*
   * THE DICTIONARY IS MATCHED LAZILY, AND A NESTED ONE IS WHY. `/DecodeParms
   * << /Columns 2550 /K -1 /Rows 3299 >>` closes with `>>` in the middle of the
   * image dictionary; a greedy or first-`>>` match ends the dictionary there
   * and loses `/Width`, `/Height` and the filter with it.
   */
  it("reads past the nested DecodeParms dictionary", () => {
    expect(readPageImages(pdf)[0]?.width).toBe(2550);
  });

  /*
   * ANYTHING THAT IS NOT THIS SHAPE READS AS NOTHING. A document built by
   * another tool, or one with real text pages, is left alone rather than fed to
   * a decoder that would produce a plausible wrong picture. Empty means "prop
   * cannot read this one", never "this patent has no drawings".
   */
  it("claims nothing about a document it does not recognise", () => {
    expect(readPageImages(new TextEncoder().encode("%PDF-1.7\nnot this shape\n"))).toEqual([]);
    expect(readPageImages(new Uint8Array(0))).toEqual([]);
  });
});

describe("chooseDrawingPage", () => {
  const HEIGHT = 3299;
  /** A line of type measured 34-37px across every text page in the sample. */
  const TYPE = 36;

  const page = (n: number, length = 50_000): PdfPageImage => ({
    page: n,
    width: 2550,
    height: HEIGHT,
    start: 0,
    length,
    blackIs1: false,
  });

  /** `[ink fraction, longest vertical run]` per page, as measured. */
  type Reading = readonly [number, number];

  const ranked = (readings: readonly Reading[], lengths?: readonly number[]) => {
    const images = readings.map((_, i) => page(i + 1, lengths?.[i] ?? 50_000));
    const seen: number[] = [];
    const chosen = chooseDrawingPage(images, (image) => {
      seen.push(image.page);
      const reading = readings[image.page - 1];
      return reading ? { ink: reading[0], verticalRun: reading[1] } : undefined;
    });
    return { chosen: chosen?.page, seen };
  };

  /*
   * A LINE OF TYPE IS THE BOUND ON A TEXT PAGE, AND THAT IS THE WHOLE TEST.
   * Measured over 47 pages of five real documents, all sixteen text pages had a
   * longest vertical ink run of 34-37px — a four-pixel band, because USPTO sets
   * the type size. Drawings ran to 2,395.
   */
  it("takes page two, because the drawings precede the specification", () => {
    // A publication: front 3.7%/941px, page two 0.4%/108px.
    expect(
      ranked([
        [0.037, 941],
        [0.004, 108],
        [0.061, 34],
      ]).chosen,
    ).toBe(2);
  });

  /*
   * THE SPARSEST PAGE IS NOT THE DRAWING, WHICH IS WHAT THE SIZE RULE ASSUMED.
   * US 11,000,000 carries its REFERENCES CITED onto page two: fourteen lines of
   * citations on an otherwise empty sheet, 0.5% ink — sparser than any drawing
   * in the document, and compressing smaller than any of them too. Its longest
   * vertical run is 34px, one line of type, and FIG. 1 is on page three.
   */
  it("walks past a references page sparser than the drawing it precedes", () => {
    expect(
      ranked([
        [0.049, 181],
        [0.005, 34],
        [0.026, 163],
      ]).chosen,
    ).toBe(3);
  });

  /*
   * THE DESIGN PATENT IS THE OTHER CASE THE SIZE RULE GOT WRONG, and it is the
   * one this product most needed right. US D900,000 is ten pages of drawings
   * with no description at all, so the median compressed size was itself a
   * drawing and "the sparsest page" returned FIG. 8. FIG. 1 — the perspective
   * view a reader recognises the article from — was on page two the whole time.
   */
  it("takes FIG. 1 on a document that is nothing but drawings", () => {
    const readings: Reading[] = [
      [0.044, 142],
      [0.027, 59],
      [0.043, 1285],
      [0.05, 2395],
    ];
    expect(ranked(readings).chosen).toBe(2);
  });

  /*
   * AND THE INK TEST IS WHY PAGE TWO IS NOT SIMPLY ASSUMED. Three of the 24
   * drawings measured had no long vertical stroke either — a plant patent's
   * stippled illustration came in at 36px, inside the text band — so the
   * document's own front page decides: US PP30,000 puts its botanical
   * description on page two at 6.7% ink against a 5.9% front page, and the
   * drawing on page three at 2.3%.
   */
  it("falls back to the front page's own ink when nothing runs vertically", () => {
    expect(
      ranked([
        [0.059, 89],
        [0.067, 36],
        [0.023, 36],
      ]).chosen,
    ).toBe(3);
  });

  /*
   * A HALFTONE IS SKIPPED WITHOUT DECODING IT. A plant patent's colour
   * photographs took over a second each to decode; they are 3.8x and 4.9x the
   * front page's compressed size, where a design patent's densest sheet is 1.2x
   * and every description page measured came in under 2.5x.
   */
  it("does not decode a page too large to be line art", () => {
    const { seen } = ranked(
      [
        [0.059, 89],
        [0.067, 36],
        [0.204, 388],
        [0.257, 708],
      ],
      [76_000, 101_000, 300_000, 400_000],
    );
    expect(seen).toEqual([1, 2]);
    expect(PHOTO_RATIO).toBe(3);
  });

  it("profiles each page once, however many passes look at it", () => {
    // Nothing runs vertically and nothing is sparser, so both passes walk the
    // whole list — and a decode must not be paid twice for that.
    const readings: Reading[] = Array.from({ length: 4 }, () => [0.09, TYPE] as Reading);
    readings[0] = [0.08, TYPE];
    const { seen } = ranked(readings);
    expect(seen).toEqual([...new Set(seen)]);
  });

  it("stops looking after a handful of pages", () => {
    const readings: Reading[] = Array.from({ length: 20 }, () => [0.9, TYPE] as Reading);
    expect(ranked(readings).seen.length).toBeLessThanOrEqual(DECODE_LIMIT);
  });

  it("holds the line-height share where the comment can cite it", () => {
    // Half again a line of type: 37px measured, 49px at this sheet height.
    expect(LINE_RATIO).toBe(0.015);
    expect(HEIGHT * LINE_RATIO).toBeGreaterThan(37);
    expect(HEIGHT * LINE_RATIO).toBeLessThan(59);
  });

  /*
   * `undefined` IS A REAL ANSWER. A chemical or software patent may publish no
   * drawing sheet at all, and inventing one out of its description pages would
   * be worse than showing none.
   */
  it("claims no drawing when nothing reads as one", () => {
    expect(
      ranked([
        [0.04, 34],
        [0.07, 34],
        [0.08, 34],
      ]).chosen,
    ).toBeUndefined();
    expect(chooseDrawingPage([], () => ({ ink: 0, verticalRun: 0 }))).toBeUndefined();
    expect(chooseDrawingPage([page(1)], () => ({ ink: 0, verticalRun: 0 }))).toBeUndefined();
    // A page that could not be decoded is skipped, never counted as a drawing.
    expect(chooseDrawingPage([page(1), page(2)], () => undefined)).toBeUndefined();
  });
});

describe("pageProfile", () => {
  it("measures the share of the sheet that is ink", () => {
    const width = 600;
    const height = 600;
    const pixels = new Uint8Array(width * height).fill(255);
    // A tenth of the rows, filled edge to edge.
    for (let y = 0; y < 60; y++) for (let x = 0; x < width; x++) pixels[y * width + x] = 0;
    expect(pageProfile({ width, height, pixels }).ink).toBeCloseTo(0.1, 3);
  });

  /*
   * THE RUN IS THE LONGEST UNBROKEN COLUMN ANYWHERE, not the tallest thing in
   * the tallest column — a drawing's one long section line is the evidence, and
   * it may be the only one on the sheet.
   */
  it("finds the longest column of ink wherever it sits", () => {
    const width = 200;
    const height = 400;
    const pixels = new Uint8Array(width * height).fill(255);
    for (let y = 10; y < 40; y++) pixels[y * width + 5] = 0; // 30px
    for (let y = 100; y < 380; y++) pixels[y * width + 170] = 0; // 280px
    expect(pageProfile({ width, height, pixels }).verticalRun).toBe(280);
  });

  it("breaks a run at the first white pixel", () => {
    const width = 20;
    const height = 100;
    const pixels = new Uint8Array(width * height).fill(255);
    for (let y = 0; y < 100; y++) if (y !== 50) pixels[y * width + 3] = 0;
    expect(pageProfile({ width, height, pixels }).verticalRun).toBe(50);
  });

  it("reads a blank sheet as no ink and no run", () => {
    const blank = { width: 60, height: 60, pixels: new Uint8Array(3600).fill(255) };
    expect(pageProfile(blank)).toEqual({ ink: 0, verticalRun: 0 });
  });
});

describe("wrapAsTiff", () => {
  /*
   * CCITT GROUP 4 IS TIFF COMPRESSION 4 — the same bits in a different
   * container — so this is a header in front of bytes the PDF already holds,
   * and no decoding happens here at all.
   */
  it("writes a little-endian TIFF whose strip points past its own header", () => {
    const page = readPageImages(pdf)[0]!;
    const tiff = wrapAsTiff(page, pdf.subarray(page.start, page.start + page.length));
    const view = new DataView(tiff.buffer, tiff.byteOffset);

    expect([tiff[0], tiff[1]]).toEqual([0x49, 0x49]);
    expect(view.getUint16(2, true)).toBe(42);
    expect(view.getUint16(8, true)).toBe(9);

    const headerLength = 8 + 2 + 12 * 9 + 4;
    expect(tiff.length).toBe(headerLength + page.length);

    const tags = new Map<number, number>();
    for (let i = 0; i < 9; i++) {
      const at = 10 + i * 12;
      const tag = view.getUint16(at, true);
      const type = view.getUint16(at + 2, true);
      tags.set(tag, type === 3 ? view.getUint16(at + 8, true) : view.getUint32(at + 8, true));
    }
    expect(tags.get(259)).toBe(4); // Group 4
    expect(tags.get(273)).toBe(headerLength); // strip starts after the header
    expect(tags.get(279)).toBe(page.length);
  });

  /*
   * PHOTOMETRIC IS DERIVED, NEVER DEFAULTED. PDF writes a 0 bit for black
   * unless `BlackIs1` says otherwise, and TIFF calls that `WhiteIsZero` only at
   * photometric 0. Getting it wrong decodes perfectly into a NEGATIVE — 96%
   * ink where there should be 4% — which reads as a broken image rather than an
   * inverted one.
   */
  it("states photometric from the flag rather than assuming one", () => {
    const page = readPageImages(pdf)[0]!;
    const photometric = (blackIs1: boolean) => {
      const tiff = wrapAsTiff({ ...page, blackIs1 }, new Uint8Array(4));
      const view = new DataView(tiff.buffer, tiff.byteOffset);
      for (let i = 0; i < 9; i++) {
        const at = 10 + i * 12;
        if (view.getUint16(at, true) === 262) return view.getUint16(at + 8, true);
      }
      return -1;
    };
    expect(photometric(false)).toBe(0);
    expect(photometric(true)).toBe(1);
  });
});

/* ---------- the picture half ---------- */

/** A sheet of white with a small black square, which is what line art is. */
const sheet = (): Grey => {
  const width = 800;
  const height = 1000;
  const pixels = new Uint8Array(width * height).fill(255);
  for (let y = 400; y < 500; y++) for (let x = 300; x < 420; x++) pixels[y * width + x] = 0;
  return { width, height, pixels };
};

describe("inkBounds", () => {
  /*
   * A DRAWING SHEET IS MOSTLY MARGIN. Measured on the fixture, the figures
   * occupy about a fifth of the sheet; shown uncropped at thumbnail size the
   * drawing is a few dozen grey pixels.
   */
  it("finds the box the ink sits in, with a margin", () => {
    const box = inkBounds(sheet())!;
    expect(box.x).toBeLessThan(300);
    expect(box.y).toBeLessThan(400);
    expect(box.x + box.width).toBeGreaterThan(420);
    expect(box.y + box.height).toBeGreaterThan(500);
    // And it is a crop, not the whole sheet.
    expect(box.width).toBeLessThan(800);
  });

  it("claims no box on a blank sheet", () => {
    const blank: Grey = { width: 40, height: 40, pixels: new Uint8Array(1600).fill(255) };
    expect(inkBounds(blank)).toBeUndefined();
  });

  /*
   * THE RUNNING HEAD IS EXCLUDED, AND THE FIRST BAND WAS MEASURED WRONG. Every
   * USPTO drawing sheet carries "Patent Application Publication · <date> ·
   * Sheet 1 of 7 · US 2026/0244279 A1" edge to edge across the top, so a box
   * that counts it is always the full width of the sheet. Six percent looked
   * like a generous allowance and changed nothing: the head on the fixture
   * starts at y=230 of 3299, which is seven. At 0.1 the same page's box went
   * from 1872x2124 to 636x1386.
   *
   * This asserts the WIDTH collapses, because that is the symptom — a head-wide
   * box is the sheet's own width with the figures floating inside it.
   */
  it("leaves the running head out of the box", () => {
    const width = 800;
    const height = 1000;
    const pixels = new Uint8Array(width * height).fill(255);
    // A head at 7% down, running the full width — the shape the fixture has.
    for (let y = 70; y < 82; y++) for (let x = 20; x < 780; x++) pixels[y * width + x] = 0;
    // And a figure occupying a fifth of the sheet, well below it.
    for (let y = 400; y < 500; y++) for (let x = 300; x < 420; x++) pixels[y * width + x] = 0;

    const box = inkBounds({ width, height, pixels })!;
    expect(box.y).toBeGreaterThan(height * HEADER_BAND - 1);
    expect(box.width, "a box counting the head is the width of the sheet").toBeLessThan(400);
  });

  it("holds the band where the comment can cite it", () => {
    expect(HEADER_BAND).toBe(0.1);
  });
});

describe("crush", () => {
  /*
   * BOX AVERAGING, NOT SAMPLING, because the source is BITONAL: dropping pixels
   * turns a one-pixel line into a dashed one and loses thin leader lines
   * entirely. The grey it produces is what makes a shrunken drawing readable.
   */
  it("averages rather than samples, so a thin line survives as grey", () => {
    const width = 400;
    const height = 40;
    const pixels = new Uint8Array(width * height).fill(255);
    for (let y = 0; y < height; y++) pixels[y * width + 100] = 0; // one-pixel rule
    const small = crush({ width, height, pixels }, { x: 0, y: 0, width, height }, 40);

    expect(small.width).toBeLessThanOrEqual(40);
    const greys = [...small.pixels].filter((v) => v > 0 && v < 255);
    expect(greys.length, "a sampled downscale would leave only 0 and 255").toBeGreaterThan(0);
  });
});

describe("encodePng", () => {
  it("writes a greyscale PNG a browser can read", async () => {
    const png = await encodePng(crush(sheet(), inkBounds(sheet())!, 120));

    expect([...png.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    expect(new TextDecoder().decode(png.subarray(12, 16))).toBe("IHDR");
    // Bit depth 8, colour type 0 — greyscale, which is all line art needs.
    expect(png[24]).toBe(8);
    expect(png[25]).toBe(0);
    expect(new TextDecoder().decode(png.subarray(png.length - 8, png.length - 4))).toBe("IEND");
  });
});
