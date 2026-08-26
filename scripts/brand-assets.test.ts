/**
 * Guards the shipped brand assets in public/.
 *
 * These catch two failure modes that are invisible in normal development:
 * a malformed favicon.svg still rasterises when inlined into HTML but is
 * refused by every browser as a standalone file, and a renamed or deleted
 * asset only shows up as a blank link preview once it is already public.
 */
import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = path.join(root, "public");
const read = (p: string) => readFileSync(path.join(publicDir, p));
const text = (p: string) => read(p).toString("utf8");
const exists = (p: string) => {
  try {
    return statSync(path.join(publicDir, p)).isFile();
  } catch {
    return false;
  }
};

/** PNG dimensions from the IHDR chunk. */
function pngSize(file: string) {
  const buf = read(file);
  expect(buf.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

/**
 * Decodes one of OUR OWN 8-bit RGBA icons to pixels.
 *
 * `src/services/image/png.ts` is the product's codec and deliberately refuses
 * alpha — it reads USPTO's drawings, which never carry any. These icons are
 * transparent by design, so the guards below need their own reader; it handles
 * exactly the shape Chromium writes for these files and throws on anything
 * else rather than half-decoding into a plausible wrong picture.
 */
function pixels(file: string) {
  const buf = read(file);
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  expect(buf.readUInt8(24), `${file}: expected 8-bit`).toBe(8);
  /*
    Chromium writes RGB (2) when a rasterised tile turns out fully opaque and
    RGBA (6) when it does not, so the two icons this file measures differ in
    channel count by whether they bleed. Both are read; anything else throws.
  */
  const colourType = buf.readUInt8(25);
  expect([2, 6], `${file}: expected RGB or RGBA`).toContain(colourType);
  expect(buf.readUInt8(28), `${file}: expected non-interlaced`).toBe(0);

  const idat: Buffer[] = [];
  for (let at = 8; at + 8 <= buf.length;) {
    const length = buf.readUInt32BE(at);
    const type = buf.subarray(at + 4, at + 8).toString("latin1");
    if (type === "IDAT") idat.push(buf.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(idat));

  // Undo PNG's per-row filters.
  const bpp = colourType === 6 ? 4 : 3;
  const stride = width * bpp;
  const out = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)]!;
    const line = raw.subarray(y * (stride + 1) + 1, y * (stride + 1) + 1 + stride);
    for (let x = 0; x < stride; x += 1) {
      const a = x >= bpp ? out[y * stride + x - bpp]! : 0;
      const b = y > 0 ? out[(y - 1) * stride + x]! : 0;
      const c = x >= bpp && y > 0 ? out[(y - 1) * stride + x - bpp]! : 0;
      let value = line[x]!;
      if (filter === 1) value += a;
      else if (filter === 2) value += b;
      else if (filter === 3) value += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        value += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      } else if (filter !== 0) throw new Error(`${file}: unknown row filter ${filter}`);
      out[y * stride + x] = value & 0xff;
    }
  }

  const at = (x: number, y: number) => {
    const i = (y * width + x) * bpp;
    return { r: out[i]!, g: out[i + 1]!, b: out[i + 2]!, a: bpp === 4 ? out[i + 3]! : 255 };
  };
  const hex = (x: number, y: number) => {
    const { r, g, b } = at(x, y);
    return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
  };
  return { width, height, at, hex };
}

/** The mark's own tile colour, so no test here names a brand colour twice. */
const TILE = /<rect width="64" height="64" rx="13" fill="(#[0-9a-f]{6})"/i.exec(
  text("favicon.svg"),
)?.[1];

describe("favicon.svg", () => {
  const svg = text("favicon.svg");

  it("has a single svg root", () => {
    expect(svg).toMatch(/<svg[\s>]/);
    expect(svg.trimEnd().endsWith("</svg>")).toBe(true);
    expect(svg.match(/<svg[\s>]/g)).toHaveLength(1);
  });

  /**
   * XML forbids a double hyphen inside a comment. Chromium rasterises such a
   * file happily when it is inlined into an HTML document, so the asset
   * pipeline still produces correct PNGs while the .svg itself renders as a
   * broken image in every browser. Writing a CSS custom property by name in a
   * comment is the easy way to trip this.
   */
  it("contains no double hyphen inside a comment", () => {
    for (const match of svg.matchAll(/<!--([\s\S]*?)-->/g)) {
      const body = match[1] ?? "";
      expect(body, `illegal "--" in an XML comment: ${body.trim().slice(0, 80)}`).not.toMatch(/--/);
    }
  });

  it("has no unterminated comment", () => {
    expect((svg.match(/<!--/g) ?? []).length).toBe((svg.match(/-->/g) ?? []).length);
  });

  /**
   * THE MARK IS THE ONE PLACE A COLOUR IDENTIFIES RATHER THAN COMPETES, and
   * that argument survived the rename with its terms changed. The old mark
   * kept an indigo the interface had given up; this one takes the brand's own
   * forest, because the brand IS a colour now — so here, unlike before, the
   * mark and the tokens have to agree. Pinned so a later sweep that moves
   * either fails loudly instead of quietly leaving the tab icon behind.
   */
  it("keeps the resolved ink and ground tokens", () => {
    expect(svg).toContain("#1c3810"); // foreground oklch(0.308 0.073 138)
    expect(svg).toContain("#f2f2ea"); // background oklch(0.959 0.011 107)
  });

  /**
   * The eye is what still reads as a BIRD rather than a leaf at 16px, and it
   * is the first thing a well-meaning simplification removes.
   */
  it("keeps the eye", () => {
    expect(svg).toMatch(/<circle[^>]*r="0\.95"/);
  });
});

describe("favicon.ico", () => {
  const ico = read("favicon.ico");

  it("is a valid multi-size icon container", () => {
    expect(ico.readUInt16LE(0)).toBe(0); // reserved
    expect(ico.readUInt16LE(2)).toBe(1); // type 1 = icon
    const count = ico.readUInt16LE(4);
    expect(count).toBeGreaterThanOrEqual(3);

    const sizes: number[] = [];
    for (let i = 0; i < count; i += 1) {
      const entry = 6 + i * 16;
      const declared = ico.readUInt8(entry) || 256;
      const bytes = ico.readUInt32LE(entry + 8);
      const offset = ico.readUInt32LE(entry + 12);

      // The payload must lie inside the file and its real size must match.
      expect(offset + bytes).toBeLessThanOrEqual(ico.length);
      const payload = ico.subarray(offset, offset + bytes);
      expect(payload.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
      expect(payload.readUInt32BE(16)).toBe(declared);
      sizes.push(declared);
    }
    expect(sizes).toEqual([16, 32, 48]);
  });
});

describe("the icons the mark is rasterised into", () => {
  /**
   * THE TOUCH ICON'S BACKDROP CAME FROM A HEX WRITTEN INTO THE ASSET SCRIPT,
   * AND IT SURVIVED A WHOLE REBRAND. iOS composites the tile onto white, so
   * generate-assets.mjs paints an opaque square behind it — and that square
   * stayed the retired indigo while every other surface went forest, showing
   * as four wrong-coloured corners on the icon on somebody's home screen.
   * Nobody looks at the corners of an app icon, which is exactly why this is
   * measured rather than reviewed.
   */
  it("gives the touch icon an opaque backdrop in the mark's own colour", () => {
    const icon = pixels("apple-touch-icon.png");
    for (const [x, y] of [
      [0, 0],
      [icon.width - 1, 0],
      [0, icon.height - 1],
      [icon.width - 1, icon.height - 1],
    ] as const) {
      expect(icon.at(x, y).a, "iOS composites onto white, so no corner may be transparent").toBe(
        255,
      );
      expect(icon.hex(x, y)).toBe(TILE);
    }
  });

  /**
   * A maskable icon is cropped to whatever shape the launcher likes and only
   * the central 80% is guaranteed to survive, so the glyph is scaled into that
   * safe zone. The scale used to be applied by matching `<g fill="none"` out of
   * favicon.svg — a string the redrawn mark does not contain, so it silently
   * stopped applying and the glyph went back to full size with its extremities
   * inside the crop margin. Both halves are checked: full bleed, and no ink in
   * the outer ring.
   */
  it("bleeds the maskable icon and keeps its glyph inside the safe zone", () => {
    const icon = pixels("icon-maskable-512.png");
    expect(icon.at(0, 0).a).toBe(255);
    expect(icon.hex(0, 0)).toBe(TILE);

    const margin = Math.floor(icon.width * 0.1);
    for (let y = 0; y < icon.height; y += 1) {
      for (let x = 0; x < icon.width; x += 1) {
        const inRing =
          x < margin || y < margin || x >= icon.width - margin || y >= icon.height - margin;
        if (!inRing) continue;
        expect(icon.hex(x, y), `ink at ${x},${y} is inside the crop margin`).toBe(TILE);
      }
    }
  });

  /** The ordinary icons keep the rounded tile, so their corners are cut away. */
  it("keeps the rounded tile transparent at the corners", () => {
    expect(pixels("icon-512.png").at(0, 0).a).toBe(0);
  });

  /**
   * The asset script derives every colour from favicon.svg. A hex written here
   * is a second copy of a brand value with nothing to keep it in step -- which
   * is how the indigo corners above survived.
   */
  it("names no colour of its own", () => {
    // Comments are stripped first: the account of the bug above cites the hex
    // it was, and a guard that fails on its own explanation is one somebody
    // deletes rather than reads.
    const script = readFileSync(path.join(root, "scripts/generate-assets.mjs"), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");
    expect([...script.matchAll(/#[0-9a-fA-F]{6}\b/g)].map((m) => m[0])).toEqual([]);
  });
});

describe("link preview and icons", () => {
  it("ships og.png at exactly 1200x630", () => {
    // Both X/Twitter's summary_large_image and Open Graph expect this ratio.
    expect(pngSize("og.png")).toEqual({ width: 1200, height: 630 });
  });

  it("ships every icon at its declared size", () => {
    expect(pngSize("apple-touch-icon.png")).toEqual({ width: 180, height: 180 });
    expect(pngSize("icon-192.png")).toEqual({ width: 192, height: 192 });
    expect(pngSize("icon-512.png")).toEqual({ width: 512, height: 512 });
    expect(pngSize("icon-maskable-512.png")).toEqual({ width: 512, height: 512 });
    expect(pngSize("favicon-96.png")).toEqual({ width: 96, height: 96 });
  });
});

describe("site.webmanifest", () => {
  const manifest = JSON.parse(text("site.webmanifest")) as {
    name: string;
    short_name: string;
    icons: Array<{ src: string; sizes: string; purpose: string }>;
  };

  it("names the product", () => {
    expect(manifest.short_name).toBe("Bird");
    expect(manifest.name.startsWith("Bird")).toBe(true);
  });

  /*
    An installed app paints its own splash before a stylesheet exists, so these
    two are the palette's only chance to reach the OS. Bone, both of them --
    a white background_color flashes against the ground the app then draws.
  */
  it("carries the ground colour into the OS chrome", () => {
    const raw = JSON.parse(text("site.webmanifest")) as {
      background_color: string;
      theme_color: string;
    };
    expect(raw.background_color).toBe("#f2f2ea");
    expect(raw.theme_color).toBe("#f2f2ea");
  });

  it("references only files that exist", () => {
    for (const icon of manifest.icons) {
      expect(exists(icon.src), `manifest references missing ${icon.src}`).toBe(true);
    }
  });

  it("includes a maskable icon so Android does not letterbox it", () => {
    expect(manifest.icons.some((i) => i.purpose === "maskable")).toBe(true);
  });
});

describe("root document head", () => {
  const rootRoute = readFileSync(path.join(root, "src/routes/__root.tsx"), "utf8");

  it("references only asset paths that exist", () => {
    const referenced = [
      ...rootRoute.matchAll(/["'](\/[a-z0-9._-]+\.(?:png|svg|ico|webmanifest))["']/gi),
    ]
      .map((m) => m[1]!)
      .filter((value, index, all) => all.indexOf(value) === index);

    expect(referenced.length).toBeGreaterThan(0);
    for (const asset of referenced) {
      expect(exists(asset), `head references missing public${asset}`).toBe(true);
    }
  });

  it("pairs summary_large_image with an actual image", () => {
    // Declaring the large card without an image yields a preview with no image.
    if (rootRoute.includes("summary_large_image")) {
      expect(rootRoute).toMatch(/twitter:image/);
      expect(rootRoute).toMatch(/og:image/);
    }
  });

  it("declares og:image dimensions matching the shipped file", () => {
    const { width, height } = pngSize("og.png");
    expect(rootRoute).toContain(`content: "${width}"`);
    expect(rootRoute).toContain(`content: "${height}"`);
  });
});
