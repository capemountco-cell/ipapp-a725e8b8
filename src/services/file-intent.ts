/**
 * What did someone just drop on prop?
 *
 * A dropped image is one logo search. A dropped ZIP of images is a REQUEST FOR
 * MANY — that is the whole reason someone packs twenty logos into an archive,
 * and expanding it into twenty separate searches is reading the intent rather
 * than the file type.
 *
 * WHAT THIS MODULE REFUSES TO GUESS. A file extension is a claim by whoever
 * named the file, so every classification here reads the bytes: PNG, JPEG, GIF,
 * WebP and ZIP all carry unambiguous magic numbers, and a `.png` that is really
 * a PDF is caught before it reaches a metered API that would reject it anyway.
 *
 * EXPANSION IS BOUNDED, and the bound is stated rather than silent. An archive
 * can hold a thousand images and each one costs a metered call, so prop caps
 * what it will expand, says how many it took, and says how many it left. A
 * truncated batch that looks complete is the failure to avoid.
 *
 * Pure apart from the unzip itself, which is CPU only — no network, and the
 * archive never leaves the browser.
 */
import { unzip } from "fflate";

import { ACCEPTED_IMAGE_TYPES, MAX_IMAGE_BYTES, isAcceptedImageType } from "./live/logo-vision";

/** How much of an archive prop will turn into searches. */
export const ARCHIVE_LIMITS = {
  /**
   * Images expanded from one archive.
   *
   * Each becomes a metered search, so this is a spend limit as much as a
   * usability one. Twenty is a real batch and a bounded bill.
   */
  images: 20,
  /** Compressed archive size accepted, before expansion. */
  bytes: 40_000_000,
} as const;

/** What a file picker should offer. Images, and archives of them. */
export const DROP_ACCEPT = [...ACCEPTED_IMAGE_TYPES, "application/zip", ".zip"].join(",");

export interface DroppedImage {
  /** Base64, no data: prefix — the shape the vision API takes. */
  data: string;
  mediaType: string;
  /** What to call it on screen. A file name, or a name from the archive. */
  label: string;
  /** A data URL for the preview thumbnail. */
  preview: string;
}

export type FileIntentKind = "image" | "archive" | "unsupported";

export interface FileIntent {
  kind: FileIntentKind;
  images: DroppedImage[];
  /** How prop read the drop, in a reader's words. */
  reading: string;
  /** Entries prop could not or would not take, and why. Never silent. */
  skipped: string[];
}

/* ---------- byte inspection ---------- */

const startsWith = (bytes: Uint8Array, signature: readonly number[]): boolean =>
  signature.every((byte, index) => bytes[index] === byte);

/**
 * The real type of a file, from its first bytes.
 *
 * An extension is a claim; these are facts. Returns undefined rather than
 * guessing for anything unrecognised — prop would rather say "prop cannot read
 * this" than send an unknown blob to a metered API.
 */
export function sniffType(bytes: Uint8Array): string | undefined {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47])) return "image/png";
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, [0x47, 0x49, 0x46, 0x38])) return "image/gif";
  // WebP is a RIFF container: "RIFF" .... "WEBP".
  if (
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  // ZIP: "PK\x03\x04", or the empty/spanned variants.
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    const third = bytes[2];
    if (third === 0x03 || third === 0x05 || third === 0x07) return "application/zip";
  }
  return undefined;
}

const toBase64 = (bytes: Uint8Array): string => {
  // Chunked: spreading a multi-megabyte array into String.fromCharCode at once
  // overflows the call stack, and the failure looks like a corrupt image.
  let binary = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
};

const asImage = (bytes: Uint8Array, label: string, mediaType: string): DroppedImage => {
  const data = toBase64(bytes);
  return { data, mediaType, label, preview: `data:${mediaType};base64,${data}` };
};

/** Archive housekeeping, not content: macOS metadata and directory entries. */
const isNoise = (path: string): boolean =>
  path.startsWith("__MACOSX/") ||
  path.split("/").some((part) => part.startsWith("._")) ||
  path.endsWith("/") ||
  path.split("/").pop() === ".DS_Store";

function expandArchive(bytes: Uint8Array): Promise<{ images: DroppedImage[]; skipped: string[] }> {
  return new Promise((resolve) => {
    unzip(bytes, (error, files) => {
      if (error) {
        resolve({ images: [], skipped: ["The archive could not be opened."] });
        return;
      }

      const images: DroppedImage[] = [];
      const skipped: string[] = [];
      // Sorted so a batch runs in the order someone named their files, rather
      // than in whatever order the archive happens to store them.
      const paths = Object.keys(files).sort((a, b) => a.localeCompare(b));

      for (const path of paths) {
        if (isNoise(path)) continue;

        const entry = files[path];
        if (!entry || entry.length === 0) continue;

        if (images.length >= ARCHIVE_LIMITS.images) {
          skipped.push(path);
          continue;
        }
        if (entry.length > MAX_IMAGE_BYTES) {
          skipped.push(`${path} (too large)`);
          continue;
        }

        const type = sniffType(entry);
        if (!type || !isAcceptedImageType(type)) {
          skipped.push(`${path} (not an image prop can read)`);
          continue;
        }

        images.push(asImage(entry, path.split("/").pop() || path, type));
      }

      resolve({ images, skipped });
    });
  });
}

/**
 * Reads a dropped file into searches.
 *
 * One image is one search. An archive is as many searches as it holds images,
 * capped — because that is what packing them together asked for.
 */
export async function readFileIntent(file: File): Promise<FileIntent> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniffType(bytes);

  if (type === "application/zip") {
    if (file.size > ARCHIVE_LIMITS.bytes) {
      return {
        kind: "unsupported",
        images: [],
        reading: `That archive is ${(file.size / 1_000_000).toFixed(0)} MB. The limit is ${ARCHIVE_LIMITS.bytes / 1_000_000} MB.`,
        skipped: [],
      };
    }

    const { images, skipped } = await expandArchive(bytes);
    if (images.length === 0) {
      return {
        kind: "archive",
        images: [],
        reading: "That archive holds no image prop can read.",
        skipped,
      };
    }

    const overflow =
      skipped.length > 0
        ? ` ${skipped.length} entr${skipped.length === 1 ? "y was" : "ies were"} left out.`
        : "";
    return {
      kind: "archive",
      images,
      reading: `Read as an archive of ${images.length} image${images.length === 1 ? "" : "s"}, each searched separately.${overflow}`,
      skipped,
    };
  }

  if (type && isAcceptedImageType(type)) {
    if (file.size > MAX_IMAGE_BYTES) {
      return {
        kind: "unsupported",
        images: [],
        reading: `That image is ${(file.size / 1_000_000).toFixed(1)} MB. The limit is ${(MAX_IMAGE_BYTES / 1_000_000).toFixed(1)} MB.`,
        skipped: [],
      };
    }
    return {
      kind: "image",
      images: [asImage(bytes, file.name || "the uploaded image", type)],
      reading: "",
      skipped: [],
    };
  }

  return {
    kind: "unsupported",
    images: [],
    reading: `prop reads ${ACCEPTED_IMAGE_TYPES.map((t) => t.replace("image/", "").toUpperCase()).join(", ")} images and ZIP archives of them. That file is neither${type ? ` — it looks like ${type}` : ""}.`,
    skipped: [],
  };
}

/**
 * Reads everything dropped in one gesture.
 *
 * Dragging five logos in together is the same request as dragging in an archive
 * of five: five searches. So the cap is on the TOTAL, not per file — otherwise
 * four archives of twenty would quietly become eighty metered searches.
 */
export async function readDroppedFiles(files: readonly File[]): Promise<FileIntent> {
  if (files.length === 0) {
    return { kind: "unsupported", images: [], reading: "", skipped: [] };
  }
  if (files.length === 1 && files[0]) return readFileIntent(files[0]);

  const images: DroppedImage[] = [];
  const skipped: string[] = [];
  let sawArchive = false;

  for (const file of files) {
    const intent = await readFileIntent(file);
    if (intent.kind === "archive") sawArchive = true;
    skipped.push(...intent.skipped);

    if (intent.kind === "unsupported") {
      skipped.push(`${file.name} (${intent.reading})`);
      continue;
    }

    for (const image of intent.images) {
      if (images.length >= ARCHIVE_LIMITS.images) {
        skipped.push(image.label);
        continue;
      }
      images.push(image);
    }
  }

  if (images.length === 0) {
    return {
      kind: "unsupported",
      images: [],
      reading: "None of those files is an image prop can read.",
      skipped,
    };
  }

  const overflow =
    skipped.length > 0
      ? ` ${skipped.length} entr${skipped.length === 1 ? "y was" : "ies were"} left out.`
      : "";
  return {
    kind: sawArchive ? "archive" : "image",
    images,
    reading: `Read as ${images.length} image${images.length === 1 ? "" : "s"}, each searched separately.${overflow}`,
    skipped,
  };
}
