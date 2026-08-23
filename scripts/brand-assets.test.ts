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
   * The mark keeps the indigo the interface accent used to be. When that
   * accent went greyscale the mark deliberately did not follow: it appears in
   * a browser tab and a link preview, never beside a control, so a colour
   * there identifies rather than competes. Pinned so a later sweep that
   * re-resolves brand colours from the tokens fails loudly instead of quietly
   * turning the tab icon grey.
   */
  it("keeps the brand indigo and the resolved background token", () => {
    expect(svg).toContain("#3755b1"); // brand indigo — no longer a UI token
    expect(svg).toContain("#f7f6f3"); // background oklch(0.973 0.004 85)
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

  it("names the product in lowercase", () => {
    expect(manifest.short_name).toBe("prop");
    expect(manifest.name.startsWith("prop")).toBe(true);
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
