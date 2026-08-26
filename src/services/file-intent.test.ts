import { zipSync } from "fflate";
import { describe, expect, it } from "vitest";

import { ARCHIVE_LIMITS, readDroppedFiles, readFileIntent, sniffType } from "./file-intent";

/* ---------- real files, built here ---------- */

/** A valid 1×1 PNG. Not a stub — the byte inspection has to see real headers. */
const PNG = Uint8Array.from(
  atob(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  ),
  (c) => c.charCodeAt(0),
);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const GIF = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 1, 0, 1, 0]);
const WEBP = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x1a, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38,
]);
const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);

const asFile = (bytes: Uint8Array, name: string, type = "") =>
  new File([bytes as BlobPart], name, { type });

const archive = (entries: Record<string, Uint8Array>) => zipSync(entries);

describe("sniffType", () => {
  it("identifies each image type prop accepts", () => {
    expect(sniffType(PNG)).toBe("image/png");
    expect(sniffType(JPEG)).toBe("image/jpeg");
    expect(sniffType(GIF)).toBe("image/gif");
    expect(sniffType(WEBP)).toBe("image/webp");
  });

  it("identifies a ZIP", () => {
    expect(sniffType(archive({ "a.png": PNG }))).toBe("application/zip");
  });

  it("returns undefined rather than guessing", () => {
    expect(sniffType(PDF)).toBeUndefined();
    expect(sniffType(new Uint8Array([1, 2, 3]))).toBeUndefined();
  });
});

describe("readFileIntent", () => {
  it("reads one image as one search", async () => {
    const intent = await readFileIntent(asFile(PNG, "logo.png", "image/png"));
    expect(intent.kind).toBe("image");
    expect(intent.images).toHaveLength(1);
    expect(intent.images[0]?.mediaType).toBe("image/png");
    expect(intent.images[0]?.preview.startsWith("data:image/png;base64,")).toBe(true);
  });

  it("trusts the BYTES, not the file name", async () => {
    /*
     * An extension is a claim by whoever named the file. A PDF called .png
     * would otherwise reach a metered API that rejects it, spending an
     * allowance to learn something prop could see for free.
     */
    const intent = await readFileIntent(asFile(PDF, "logo.png", "image/png"));
    expect(intent.kind).toBe("unsupported");
    expect(intent.images).toEqual([]);
  });

  it("still reads an image whose name claims nothing", async () => {
    // The mirror of the rule above: correct bytes win over a missing extension.
    const intent = await readFileIntent(asFile(PNG, "no-extension"));
    expect(intent.kind).toBe("image");
  });

  it("expands an archive into one search per image", async () => {
    /*
     * The intent this module exists for. Packing twenty logos into a ZIP is a
     * request for twenty searches, not for one search of a ZIP.
     */
    const intent = await readFileIntent(
      asFile(archive({ "a.png": PNG, "b.jpg": JPEG, "c.gif": GIF }), "logos.zip"),
    );

    expect(intent.kind).toBe("archive");
    expect(intent.images).toHaveLength(3);
    expect(intent.images.map((i) => i.label)).toEqual(["a.png", "b.jpg", "c.gif"]);
    expect(intent.reading).toMatch(/3 images/);
  });

  it("keeps archive order stable, so a batch runs as the files were named", async () => {
    const intent = await readFileIntent(
      asFile(archive({ "03.png": PNG, "01.png": PNG, "02.png": PNG }), "logos.zip"),
    );
    expect(intent.images.map((i) => i.label)).toEqual(["01.png", "02.png", "03.png"]);
  });

  it("flattens nested folders, because a folder is not a search", async () => {
    const intent = await readFileIntent(
      asFile(archive({ "brand/marks/a.png": PNG, "b.png": PNG }), "logos.zip"),
    );
    expect(intent.images.map((i) => i.label).sort()).toEqual(["a.png", "b.png"]);
  });

  it("drops macOS archive noise without reporting it as skipped work", async () => {
    // __MACOSX and ._ files are housekeeping, not content. Listing them as
    // skipped would make a clean archive look like it had problems.
    const intent = await readFileIntent(
      asFile(
        archive({
          "a.png": PNG,
          "__MACOSX/._a.png": new Uint8Array([0, 1, 2]),
          ".DS_Store": new Uint8Array([0, 1]),
        }),
        "logos.zip",
      ),
    );
    expect(intent.images).toHaveLength(1);
    expect(intent.skipped).toEqual([]);
  });

  it("reports non-images inside an archive rather than dropping them silently", async () => {
    const intent = await readFileIntent(
      asFile(archive({ "a.png": PNG, "notes.pdf": PDF }), "mixed.zip"),
    );
    expect(intent.images).toHaveLength(1);
    expect(intent.skipped.some((s) => s.includes("notes.pdf"))).toBe(true);
  });

  it("caps expansion and SAYS it capped, since each image costs a metered call", async () => {
    /*
     * A truncated batch that looks complete is the failure to avoid: a reader
     * would think every logo had been checked.
     */
    const entries: Record<string, Uint8Array> = {};
    for (let i = 0; i < ARCHIVE_LIMITS.images + 5; i += 1) {
      entries[`logo-${String(i).padStart(3, "0")}.png`] = PNG;
    }

    const intent = await readFileIntent(asFile(archive(entries), "many.zip"));
    expect(intent.images).toHaveLength(ARCHIVE_LIMITS.images);
    expect(intent.skipped).toHaveLength(5);
    expect(intent.reading).toMatch(/left out/i);
  });

  it("says so when an archive holds nothing readable", async () => {
    const intent = await readFileIntent(asFile(archive({ "notes.pdf": PDF }), "docs.zip"));
    expect(intent.images).toEqual([]);
    expect(intent.reading).toMatch(/no image Bird can read/i);
  });

  it("names what it cannot take, rather than failing silently", async () => {
    const intent = await readFileIntent(asFile(PDF, "spec.pdf", "application/pdf"));
    expect(intent.kind).toBe("unsupported");
    expect(intent.reading).toMatch(/PNG|JPEG/);
  });
});

describe("readDroppedFiles", () => {
  it("reads several loose images as several searches", async () => {
    // Dragging three logos in together is the same request as an archive of
    // three.
    const intent = await readDroppedFiles([
      asFile(PNG, "a.png"),
      asFile(JPEG, "b.jpg"),
      asFile(GIF, "c.gif"),
    ]);
    expect(intent.images.map((i) => i.label)).toEqual(["a.png", "b.jpg", "c.gif"]);
    expect(intent.kind).toBe("image");
  });

  it("mixes loose images and archives in one drop", async () => {
    const intent = await readDroppedFiles([
      asFile(PNG, "loose.png"),
      asFile(archive({ "x.png": PNG, "y.png": PNG }), "more.zip"),
    ]);
    expect(intent.images).toHaveLength(3);
    expect(intent.kind).toBe("archive");
  });

  it("caps the TOTAL, not each file", async () => {
    /*
     * Otherwise four archives of twenty would quietly become eighty metered
     * searches — each file individually within its limit, the drop far past it.
     */
    const full = (prefix: string) => {
      const entries: Record<string, Uint8Array> = {};
      for (let i = 0; i < ARCHIVE_LIMITS.images; i += 1) {
        entries[`${prefix}-${String(i).padStart(3, "0")}.png`] = PNG;
      }
      return archive(entries);
    };

    const intent = await readDroppedFiles([
      asFile(full("a"), "one.zip"),
      asFile(full("b"), "two.zip"),
    ]);
    expect(intent.images).toHaveLength(ARCHIVE_LIMITS.images);
    expect(intent.skipped).toHaveLength(ARCHIVE_LIMITS.images);
  });

  it("keeps the readable files when one of them is not readable", async () => {
    const intent = await readDroppedFiles([asFile(PNG, "logo.png"), asFile(PDF, "spec.pdf")]);
    expect(intent.images).toHaveLength(1);
    expect(intent.skipped.some((s) => s.includes("spec.pdf"))).toBe(true);
  });

  it("takes the single-file path when only one file is dropped", async () => {
    // A one-image drop must not print "Read as 1 image, each searched
    // separately" — there is nothing to separate.
    const intent = await readDroppedFiles([asFile(PNG, "logo.png")]);
    expect(intent.kind).toBe("image");
    expect(intent.reading).toBe("");
  });

  it("handles an empty drop without inventing a search", async () => {
    const intent = await readDroppedFiles([]);
    expect(intent.images).toEqual([]);
    expect(intent.kind).toBe("unsupported");
  });
});
