/**
 * Regenerates every raster brand asset in public/ from two checked-in sources:
 *
 *   public/favicon.svg     the app mark
 *   scripts/og-card.html   the 1200x630 link-preview card
 *
 * Run it after editing either source:
 *
 *   bun add -d playwright && bunx playwright install chromium
 *   node scripts/generate-assets.mjs
 *
 * Playwright is deliberately NOT a package.json dependency — it is only needed
 * to regenerate assets, never to build or run the app, so it stays an ad-hoc
 * install. The generated files are committed so a normal checkout needs nothing.
 *
 * Outputs:
 *   favicon.ico          16/32/48 multi-size, PNG-compressed
 *   favicon-96.png       high-DPI tab icon
 *   apple-touch-icon.png 180x180, opaque (iOS composites no transparency)
 *   icon-192.png         PWA
 *   icon-512.png         PWA
 *   icon-maskable-512.png full-bleed with the glyph inside the 80% safe zone
 *   og.png               1200x630 link preview
 */
import { chromium } from "playwright";
import { Buffer } from "node:buffer";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = path.join(root, "public");

/** Chromium ships preinstalled in some environments; fall back to Playwright's. */
const launch = async () => {
  try {
    return await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" });
  } catch {
    return await chromium.launch();
  }
};

/**
 * Rasterizes an SVG string at an exact pixel size. The SVG is placed in a page
 * sized to match so the screenshot needs no scaling or cropping.
 */
async function rasterize(browser, svg, size) {
  const page = await browser.newPage({
    viewport: { width: size, height: size },
    deviceScaleFactor: 1,
  });
  await page.setContent(
    `<!doctype html><meta charset="utf-8">
     <style>
       html,body{margin:0;padding:0;width:${size}px;height:${size}px;background:transparent}
       svg{display:block;width:${size}px;height:${size}px}
     </style>${svg}`,
    { waitUntil: "load" },
  );
  const png = await page.screenshot({ omitBackground: true });
  await page.close();
  return png;
}

/**
 * Packs PNGs into an .ico. Modern Windows and every current browser accept
 * PNG-compressed entries directly, so no BMP encoding is needed.
 *
 * Layout: 6-byte ICONDIR, then one 16-byte ICONDIRENTRY per image, then the
 * PNG payloads. A dimension of 256 is stored as 0 by the format's convention.
 */
function buildIco(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: 1 = icon
  header.writeUInt16LE(images.length, 4);

  const entrySize = 16;
  let offset = header.length + images.length * entrySize;

  const entries = images.map(({ size, png }) => {
    const entry = Buffer.alloc(entrySize);
    entry.writeUInt8(size >= 256 ? 0 : size, 0); // width
    entry.writeUInt8(size >= 256 ? 0 : size, 1); // height
    entry.writeUInt8(0, 2); // palette size (0 = no palette)
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // colour planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += png.length;
    return entry;
  });

  return Buffer.concat([header, ...entries, ...images.map((i) => i.png)]);
}

const write = async (name, data) => {
  await writeFile(path.join(publicDir, name), data);
  console.log(`  ${name.padEnd(24)} ${(data.length / 1024).toFixed(1)} KB`);
};

async function main() {
  await mkdir(publicDir, { recursive: true });
  const markSvg = await readFile(path.join(publicDir, "favicon.svg"), "utf8");

  /*
    THE TILE IS SPLIT OFF ONCE AND EVERYTHING ELSE IS THE GLYPH.

    Two variants below need the mark's own tile colour and its artwork
    separately, and both used to get there by matching strings out of the
    file — which is how a rebrand shipped a green mark with an INDIGO backdrop
    behind the iOS touch icon (`#3755b1`, written here by hand and left behind
    when the token moved) and a maskable icon whose safe-zone scale silently
    did not apply, because it keyed on `<g fill="none"` and the redrawn glyph
    puts that attribute on the path instead. Both failures are invisible: the
    files are the right size, and the corners of a touch icon are the last
    place anybody looks.

    So the split is on the TILE, which is the one element every version of this
    mark has, and the glyph is whatever follows it — no assumption at all about
    how the artwork is drawn. A mark that stops carrying a filled tile fails
    loudly here rather than quietly producing a wrong icon.
  */
  const tile = markSvg.match(
    /<rect\s+width="64"\s+height="64"\s+rx="13"\s+fill="(#[0-9a-fA-F]{3,8})"\s*\/>/,
  );
  if (!tile) {
    throw new Error(
      "public/favicon.svg no longer carries a filled 64x64 tile: the touch icon's backdrop " +
        "and the maskable icon's full bleed are both derived from it.",
    );
  }
  const tileFill = tile[1];
  const before = markSvg.slice(0, markSvg.indexOf(tile[0]));
  const glyph = markSvg.slice(
    markSvg.indexOf(tile[0]) + tile[0].length,
    markSvg.lastIndexOf("</svg>"),
  );

  // iOS composites the touch icon onto white, so give it an opaque backdrop
  // rather than relying on the rounded tile's transparent corners.
  const opaqueSvg = `${before}<rect width="64" height="64" fill="${tileFill}"/>${tile[0]}${glyph}</svg>`;

  // Maskable icons are cropped to an arbitrary shape; only the central 80%
  // is guaranteed visible. Full bleed, glyph scaled into the safe zone.
  const maskableSvg =
    `${before}<rect width="64" height="64" fill="${tileFill}"/>` +
    `<g transform="translate(9.6 9.6) scale(0.7)">${glyph}</g></svg>`;

  const browser = await launch();
  console.log("Generating brand assets from public/favicon.svg:");

  const icoSizes = [16, 32, 48];
  const icoImages = [];
  for (const size of icoSizes) {
    icoImages.push({ size, png: await rasterize(browser, markSvg, size) });
  }
  await write("favicon.ico", buildIco(icoImages));

  await write("favicon-96.png", await rasterize(browser, markSvg, 96));
  await write("apple-touch-icon.png", await rasterize(browser, opaqueSvg, 180));
  await write("icon-192.png", await rasterize(browser, markSvg, 192));
  await write("icon-512.png", await rasterize(browser, markSvg, 512));
  await write("icon-maskable-512.png", await rasterize(browser, maskableSvg, 512));

  console.log("Generating public/og.png from scripts/og-card.html:");
  const cardPage = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    deviceScaleFactor: 1,
  });
  await cardPage.goto(`file://${path.join(root, "scripts", "og-card.html")}`, {
    waitUntil: "networkidle",
  });
  /*
    THE CARD IS SET IN TWO WEBFONTS, AND `networkidle` DOES NOT PROMISE THEY
    ARRIVED. It settles when requests stop, which a stylesheet satisfies before
    the woff2 files it names have been fetched and decoded — so a cold run can
    screenshot the fallback stack and produce a card in the right colours and
    the wrong type. That is silent: the file is the right size and looks
    plausible until it is beside the app.
  */
  await cardPage.evaluate(() => document.fonts.ready);
  await write("og.png", await cardPage.screenshot());
  await cardPage.close();

  await browser.close();
}

await main();
