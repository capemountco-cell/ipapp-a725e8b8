/**
 * PNG in and PNG out, pure, for the pictures prop composes itself.
 *
 * ONE COPY OF THE ENCODER. `patent-drawing.ts` wrote the first one for the
 * drawing thumbnails and it is the same encoder a link-preview card needs —
 * § One logo runner, not two, and this time it was noticed before the second
 * copy existed rather than after.
 *
 * THE DECODER READS ONLY WHAT USPTO ACTUALLY SERVES, and that was measured
 * rather than assumed. Every TSDR mark drawing sampled is 8 bits per channel,
 * non-interlaced, and either greyscale or RGB — `260x108 depth=8 colour=0` for
 * a word mark, `260x258 depth=8 colour=2` for a device. Palette, alpha, 16-bit
 * and Adam7 are refused rather than guessed at: a decoder that half-handles a
 * format produces a plausible wrong picture, which is worse than none.
 *
 * COLOUR IS KEPT. Two of the sampled device marks are genuinely coloured — 22%
 * and 61% of their pixels carry a hue — so flattening everything to grey would
 * publish somebody's brand in the wrong colours on a card sent to other people.
 */

/** One decoded image. `channels` is 1 for greyscale, 3 for RGB. */
export interface Bitmap {
  width: number;
  height: number;
  channels: 1 | 3;
  pixels: Uint8Array;
}

/* ---------- decode ---------- */

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

/**
 * Reads a PNG, or returns `undefined` for one outside the subset above.
 *
 * `DecompressionStream("deflate")` is the zlib-wrapped variant, which is what
 * PNG's IDAT is — `deflate-raw` is the other one and would fail on the header.
 */
export async function decodePng(bytes: Uint8Array): Promise<Bitmap | undefined> {
  if (bytes.length < 33) return undefined;
  for (let i = 0; i < 8; i++) if (bytes[i] !== SIGNATURE[i]) return undefined;

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // IHDR data begins at byte 16: width, height, then depth, colour type,
  // compression, filter and interlace one byte each.
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  const depth = bytes[24]!;
  const colour = bytes[25]!;
  const interlace = bytes[28]!;

  if (!width || !height) return undefined;
  if (depth !== 8 || interlace !== 0) return undefined;
  if (colour !== 0 && colour !== 2) return undefined;
  const channels: 1 | 3 = colour === 0 ? 1 : 3;

  // A ceiling on what will be decoded. A TSDR drawing is a few hundred pixels
  // a side; anything vastly larger is not one, and this runs on a request.
  if (width * height * channels > 64 * 1024 * 1024) return undefined;

  const parts: Uint8Array[] = [];
  let at = 8;
  while (at + 8 <= bytes.length) {
    const length = view.getUint32(at);
    const type = String.fromCharCode(
      bytes[at + 4]!,
      bytes[at + 5]!,
      bytes[at + 6]!,
      bytes[at + 7]!,
    );
    if (type === "IDAT") parts.push(bytes.subarray(at + 8, at + 8 + length));
    if (type === "IEND") break;
    at += 12 + length;
  }
  if (parts.length === 0) return undefined;

  let raw: Uint8Array;
  try {
    const stream = new Blob(parts as BlobPart[])
      .stream()
      .pipeThrough(new DecompressionStream("deflate"));
    raw = new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    return undefined;
  }

  const stride = width * channels;
  if (raw.length < height * (stride + 1)) return undefined;

  /*
    UNFILTERING IS THE WHOLE OF PNG'S COMPRESSION CLEVERNESS: each row states
    which of five predictors it was written against, and is decoded in place
    against the row above. It has to run over every byte, so it is written flat
    rather than through a per-pixel helper.
  */
  const pixels = new Uint8Array(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]!;
    const from = y * (stride + 1) + 1;
    const to = y * stride;
    const above = to - stride;

    for (let x = 0; x < stride; x++) {
      const value = raw[from + x]!;
      const left = x >= channels ? pixels[to + x - channels]! : 0;
      const up = y > 0 ? pixels[above + x]! : 0;
      const upLeft = y > 0 && x >= channels ? pixels[above + x - channels]! : 0;

      let predicted = 0;
      if (filter === 1) predicted = left;
      else if (filter === 2) predicted = up;
      else if (filter === 3) predicted = (left + up) >> 1;
      else if (filter === 4) {
        // Paeth: whichever neighbour the gradient points closest to.
        const estimate = left + up - upLeft;
        const dLeft = Math.abs(estimate - left);
        const dUp = Math.abs(estimate - up);
        const dUpLeft = Math.abs(estimate - upLeft);
        predicted = dLeft <= dUp && dLeft <= dUpLeft ? left : dUp <= dUpLeft ? up : upLeft;
      } else if (filter !== 0) {
        // An undefined filter type is a file this does not understand.
        return undefined;
      }

      pixels[to + x] = (value + predicted) & 0xff;
    }
  }

  return { width, height, channels, pixels };
}

/* ---------- resample ---------- */

const sample = (image: Bitmap, x: number, y: number, channel: number): number =>
  image.pixels[(y * image.width + x) * image.channels + channel] ?? 255;

/**
 * To a given size, by whichever method suits the direction.
 *
 * BOX AVERAGE DOWN, BILINEAR UP, and the split is not fussiness. Going down,
 * dropping pixels turns a one-pixel line into a dashed one — the rule
 * `crush` already states for bitonal line art. Going up, nearest-neighbour
 * would be crisp only at whole multiples, and the multiple that fits a card is
 * usually fractional (a 260x258 mark wants 1.97x), so it lands on visibly
 * uneven pixel blocks.
 */
export function resample(image: Bitmap, width: number, height: number): Bitmap {
  const channels = image.channels;
  const pixels = new Uint8Array(width * height * channels);
  const scaleX = image.width / width;
  const scaleY = image.height / height;

  /*
    STRICTLY GREATER, and the difference is not pedantry: at exactly 1:1 the box
    branch is a copy written the expensive way, and a resample that SHRINKS one
    axis while leaving the other alone took it too — averaging along an axis it
    was supposed to interpolate. `fitOnto` scales both axes by one factor, so
    this only ever bit the boundary, which is exactly where it is hardest to
    notice.
  */
  if (scaleX > 1 || scaleY > 1) {
    const boxX = Math.max(1, Math.floor(scaleX));
    const boxY = Math.max(1, Math.floor(scaleY));
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        for (let c = 0; c < channels; c++) {
          let sum = 0;
          let n = 0;
          for (let dy = 0; dy < boxY; dy++) {
            const sy = Math.min(image.height - 1, Math.floor(y * scaleY) + dy);
            for (let dx = 0; dx < boxX; dx++) {
              const sx = Math.min(image.width - 1, Math.floor(x * scaleX) + dx);
              sum += sample(image, sx, sy, c);
              n += 1;
            }
          }
          pixels[(y * width + x) * channels + c] = Math.round(sum / n);
        }
      }
    }
    return { width, height, channels, pixels };
  }

  for (let y = 0; y < height; y++) {
    const fy = Math.min(image.height - 1, y * scaleY);
    const y0 = Math.floor(fy);
    const y1 = Math.min(image.height - 1, y0 + 1);
    const wy = fy - y0;
    for (let x = 0; x < width; x++) {
      const fx = Math.min(image.width - 1, x * scaleX);
      const x0 = Math.floor(fx);
      const x1 = Math.min(image.width - 1, x0 + 1);
      const wx = fx - x0;
      for (let c = 0; c < channels; c++) {
        const top = sample(image, x0, y0, c) * (1 - wx) + sample(image, x1, y0, c) * wx;
        const bottom = sample(image, x0, y1, c) * (1 - wx) + sample(image, x1, y1, c) * wx;
        pixels[(y * width + x) * channels + c] = Math.round(top * (1 - wy) + bottom * wy);
      }
    }
  }

  return { width, height, channels, pixels };
}

/**
 * Centred on a field of the given size, scaled to fit inside `inset` of it.
 *
 * LETTERBOXED, NEVER CROPPED. A share card is a fixed shape and a mark is not:
 * cropping to fill would cut the top off a tall device mark, which is the one
 * thing a picture of somebody's trademark must not do.
 */
export function fitOnto(
  image: Bitmap,
  field: { width: number; height: number; inset: number; background?: number },
): Bitmap {
  const channels = image.channels;
  const background = field.background ?? 255;
  const pixels = new Uint8Array(field.width * field.height * channels).fill(background);

  const boxWidth = Math.max(1, Math.round(field.width * field.inset));
  const boxHeight = Math.max(1, Math.round(field.height * field.inset));
  const scale = Math.min(boxWidth / image.width, boxHeight / image.height);
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));

  const scaled = resample(image, width, height);
  const left = Math.round((field.width - width) / 2);
  const top = Math.round((field.height - height) / 2);

  for (let y = 0; y < height; y++) {
    const to = ((top + y) * field.width + left) * channels;
    pixels.set(scaled.pixels.subarray(y * width * channels, (y + 1) * width * channels), to);
  }

  return { width: field.width, height: field.height, channels, pixels };
}

/* ---------- encode ---------- */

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
 * A PNG, greyscale or RGB according to the bitmap's own channel count.
 *
 * `CompressionStream` rather than a bundled deflate: it is present on the
 * deploy target and in the test runner, it produces exactly the zlib wrapper
 * PNG wants, and it keeps a compression library out of a build that would have
 * to ship it to reach one image.
 */
export async function encodePng(image: {
  width: number;
  height: number;
  pixels: Uint8Array;
  channels?: 1 | 3;
}): Promise<Uint8Array> {
  const channels = image.channels ?? 1;
  const stride = image.width * channels;

  // One filter byte per row. Filter 0 (none) — these are line art and logos on
  // white, where the neighbour predictors buy little and cost a pass.
  const raw = new Uint8Array(image.height * (stride + 1));
  for (let y = 0; y < image.height; y++) {
    raw[y * (stride + 1)] = 0;
    raw.set(image.pixels.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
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
  ihdr[9] = channels === 3 ? 2 : 0; // colour type: RGB or greyscale

  const parts = [
    new Uint8Array(SIGNATURE),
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
