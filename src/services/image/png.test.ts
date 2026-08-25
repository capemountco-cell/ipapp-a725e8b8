/**
 * The PNG the link-preview cards are made of, against REAL register drawings.
 *
 * Both fixtures are captures off TSDR, never hand-written — § Test fixtures.
 * A PNG written by this file's own encoder would only ever use filter 0, which
 * is the one row predictor that needs no decoding at all, so a round trip
 * through it proves almost nothing. `tsdr-wordmark.png` uses ALL FIVE: 86 rows
 * of Up, 15 of Paeth, 5 of Sub, one Average and one None. `tsdr-device.png` is
 * the RGB case, and it is genuinely coloured rather than a grey picture in
 * three channels.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { decodePng, encodePng, fitOnto, resample, type Bitmap } from "./png";

const fixture = (name: string) =>
  new Uint8Array(
    readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "__fixtures__", name)),
  );

const wordmark = fixture("tsdr-wordmark.png");
const device = fixture("tsdr-device.png");

const inkCount = (image: Bitmap) => {
  let ink = 0;
  for (let i = 0; i < image.pixels.length; i += image.channels) {
    if (image.pixels[i]! < 128) ink += 1;
  }
  return ink;
};

describe("decodePng", () => {
  /*
   * THE REFERENCE VALUES WERE COMPUTED INDEPENDENTLY, by a separate decoder
   * written against the specification, so this asserts agreement with the
   * format rather than agreement with itself.
   */
  it("reads a greyscale drawing through every filter type", async () => {
    const image = (await decodePng(wordmark))!;
    expect(image.width).toBe(260);
    expect(image.height).toBe(108);
    expect(image.channels).toBe(1);
    expect(image.pixels.length).toBe(260 * 108);
    // The sheet is white paper with the mark on it.
    expect(image.pixels[0]).toBe(255);
    expect(inkCount(image)).toBe(1948);
  });

  /*
   * COLOUR IS KEPT, and this fixture is why it has to be: 61% of its pixels
   * carry a hue. Flattening it would publish somebody's brand in the wrong
   * colours on a card sent to other people.
   */
  it("reads an RGB drawing and keeps its colour", async () => {
    const image = (await decodePng(device))!;
    expect(image.width).toBe(260);
    expect(image.height).toBe(258);
    expect(image.channels).toBe(3);

    const middle = ((image.height / 2) * image.width + image.width / 2) * 3;
    expect([image.pixels[middle], image.pixels[middle + 1], image.pixels[middle + 2]]).toEqual([
      0xc0, 0x21, 0x3c,
    ]);
  });

  /*
   * ANYTHING OUTSIDE THE MEASURED SUBSET IS REFUSED RATHER THAN GUESSED AT. A
   * decoder that half-handles a format produces a plausible WRONG picture, and
   * a wrong drawing on a card is a claim about somebody's brand. The caller
   * falls back to prop's own card, so a refusal still leaves a picture.
   */
  it("claims nothing about a PNG it does not understand", async () => {
    const bend = (at: number, value: number) => {
      const copy = new Uint8Array(wordmark);
      copy[at] = value;
      return copy;
    };
    expect(await decodePng(bend(24, 16))).toBeUndefined(); // 16-bit
    expect(await decodePng(bend(25, 3))).toBeUndefined(); // palette
    expect(await decodePng(bend(25, 6))).toBeUndefined(); // RGBA
    expect(await decodePng(bend(28, 1))).toBeUndefined(); // Adam7
    expect(await decodePng(new Uint8Array([1, 2, 3]))).toBeUndefined();
    expect(await decodePng(new Uint8Array(0))).toBeUndefined();
  });
});

describe("encodePng", () => {
  it("round-trips a greyscale bitmap", async () => {
    const source = (await decodePng(wordmark))!;
    const again = (await decodePng(await encodePng(source)))!;
    expect(again.width).toBe(source.width);
    expect(again.channels).toBe(1);
    expect([...again.pixels]).toEqual([...source.pixels]);
  });

  it("round-trips an RGB bitmap", async () => {
    const source = (await decodePng(device))!;
    const again = (await decodePng(await encodePng(source)))!;
    expect(again.channels).toBe(3);
    expect([...again.pixels]).toEqual([...source.pixels]);
  });

  it("writes a header a browser can read", async () => {
    const png = await encodePng({ width: 2, height: 2, channels: 3, pixels: new Uint8Array(12) });
    expect([...png.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    expect(new TextDecoder().decode(png.subarray(12, 16))).toBe("IHDR");
    expect(png[24]).toBe(8); // bit depth
    expect(png[25]).toBe(2); // colour type: RGB
    expect(new TextDecoder().decode(png.subarray(png.length - 8, png.length - 4))).toBe("IEND");
  });
});

describe("resample", () => {
  /*
   * BOX AVERAGE GOING DOWN, because dropping pixels turns a one-pixel line into
   * a dashed one — the rule `crush` already states for bitonal line art.
   */
  it("averages on the way down, so a thin line survives as grey", () => {
    const width = 400;
    const height = 40;
    const pixels = new Uint8Array(width * height).fill(255);
    for (let y = 0; y < height; y++) pixels[y * width + 100] = 0;

    const small = resample({ width, height, channels: 1, pixels }, 40, 20);
    const greys = [...small.pixels].filter((v) => v > 0 && v < 255);
    expect(greys.length, "a sampled downscale would leave only 0 and 255").toBeGreaterThan(0);
  });

  /*
   * AND BILINEAR GOING UP. Nearest-neighbour is crisp only at whole multiples,
   * and the multiple that fits a card is usually fractional — a 260x258 mark
   * wants 1.97x — so it lands on visibly uneven blocks.
   */
  it("interpolates on the way up rather than stepping", () => {
    const pixels = new Uint8Array([0, 255]);
    const big = resample({ width: 2, height: 1, channels: 1, pixels }, 8, 1);
    const between = [...big.pixels].filter((v) => v > 0 && v < 255);
    expect(between.length).toBeGreaterThan(0);
  });
});

describe("fitOnto", () => {
  const field = { width: 1200, height: 630, inset: 0.82 };

  it("puts a real drawing on a card-shaped field", async () => {
    const image = (await decodePng(wordmark))!;
    const card = fitOnto(image, field);
    expect(card.width).toBe(1200);
    expect(card.height).toBe(630);
    expect(card.channels).toBe(1);
    // Paper white in the corners, which is where the letterboxing lands.
    expect(card.pixels[0]).toBe(255);
    expect(card.pixels[card.pixels.length - 1]).toBe(255);
  });

  /*
   * LETTERBOXED, NEVER CROPPED. A card is a fixed shape and a mark is not:
   * cropping to fill would cut the top off a tall device mark, which is the one
   * thing a picture of somebody's trademark must not do.
   */
  it("keeps the whole of a shape that does not match the card", () => {
    // Taller than the card is wide — cropping to fill would lose most of it.
    const pixels = new Uint8Array(20 * 400).fill(0);
    const card = fitOnto({ width: 20, height: 400, channels: 1, pixels }, field);

    let inkedRows = 0;
    for (let y = 0; y < card.height; y++) {
      for (let x = 0; x < card.width; x++) {
        if (card.pixels[y * card.width + x]! < 128) {
          inkedRows += 1;
          break;
        }
      }
    }
    // The whole height fits inside the inset rather than running off the edge.
    expect(inkedRows).toBeGreaterThan(400);
    expect(inkedRows).toBeLessThanOrEqual(Math.round(card.height * field.inset) + 1);
  });

  it("centres what it places", () => {
    const pixels = new Uint8Array(10 * 10).fill(0);
    const card = fitOnto({ width: 10, height: 10, channels: 1, pixels }, field);

    const rowHasInk = (y: number) =>
      [...card.pixels.subarray(y * card.width, (y + 1) * card.width)].some((v) => v < 128);
    // Symmetric: the same distance of white above the ink as below it.
    let top = 0;
    while (top < card.height && !rowHasInk(top)) top += 1;
    let bottom = card.height - 1;
    while (bottom > 0 && !rowHasInk(bottom)) bottom -= 1;
    expect(Math.abs(top - (card.height - 1 - bottom))).toBeLessThanOrEqual(1);
  });

  it("keeps colour when it letterboxes a colour mark", async () => {
    const image = (await decodePng(device))!;
    const card = fitOnto(image, field);
    expect(card.channels).toBe(3);
    // White field, so the corner is white in all three channels.
    expect([card.pixels[0], card.pixels[1], card.pixels[2]]).toEqual([255, 255, 255]);
  });
});
