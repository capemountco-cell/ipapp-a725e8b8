/**
 * The text of a published PDF, read without a PDF renderer.
 *
 * WHY THIS EXISTS. USPTO publishes an office action as a PDF and nothing else:
 * the `Notice-…-NFO-….xml` sitting beside it in the same file is the covering
 * email, and it says so in its own words — "This email is NOT the Office
 * action." So the letter's own structure — the issue summary USPTO writes for
 * itself, its section headings, the statutes it cites — is reachable only by
 * reading the document.
 *
 * IT IS NOT A PDF LIBRARY AND MUST NOT BECOME ONE. `patent-drawing.ts` reads
 * the one shape USPTO emits for a published patent — a page that is a single
 * CCITTFax image — and says so when it meets another. This is the same bargain
 * against a different shape: a FlateDecode content stream whose text is shown
 * through the ordinary operators with a simple font encoding. Anything else
 * comes back empty, which downstream is "Bird could not read this one" and
 * never "the letter said nothing".
 *
 * THE INFLATE IS `DecompressionStream`, the same one `image/png.ts` documents:
 * `"deflate"` is the zlib-wrapped variant, which is what a PDF `/FlateDecode`
 * stream actually carries. `"deflate-raw"` is tried after it, because a writer
 * that omits the two-byte header is legal and rare.
 *
 * LINE STRUCTURE IS THE WHOLE POINT. Concatenating every text-showing operator
 * gives a run of words with the line breaks gone — and a heading is only a
 * heading because it is on a line of its own. So the reader tracks the text
 * position the operators set and breaks a line wherever the baseline moves,
 * which is what turns "SUMMARY OF ISSUES:" back into something findable.
 */

/** Bounds on what will be read. A published office action is ~20 KB. */
export const PDF_TEXT_LIMITS = {
  /** Compressed document bytes. */
  bytes: 4_000_000,
  /** Decompressed content-stream bytes, across the whole document. */
  streamBytes: 12_000_000,
  /** Streams examined. */
  streams: 400,
} as const;

/*
  WinAnsi's own range, which latin-1 does not have. PDF strings out of Word and
  out of USPTO's own composer carry a right single quote at 0x92 and an em dash
  at 0x97 — so decoded as latin-1 they land on C1 control characters and vanish,
  which is how "applicant's" reads back as "applicants" and "SEARCH RESULTS —
  NO CONFLICTING MARKS FOUND" loses its dash. Everything outside 0x80-0x9F is
  latin-1 and WinAnsi agreeing.
*/
const WIN_ANSI: Record<number, string> = {
  0x80: "€",
  0x82: "‚",
  0x83: "ƒ",
  0x84: "„",
  0x85: "…",
  0x86: "†",
  0x87: "‡",
  0x88: "ˆ",
  0x89: "‰",
  0x8a: "Š",
  0x8b: "‹",
  0x8c: "Œ",
  0x8e: "Ž",
  0x91: "‘",
  0x92: "’",
  0x93: "“",
  0x94: "”",
  0x95: "•",
  0x96: "–",
  0x97: "—",
  0x98: "˜",
  0x99: "™",
  0x9a: "š",
  0x9b: "›",
  0x9c: "œ",
  0x9e: "ž",
  0x9f: "Ÿ",
};

const reencode = (raw: string): string =>
  raw.replace(/[\u0080-\u009f]/g, (c) => WIN_ANSI[c.charCodeAt(0)] ?? "");

/** A PDF string literal's own escapes, including the octal form. */
function unescapeString(body: string): string {
  const named: Record<string, string> = {
    n: "\n",
    r: "\r",
    t: "\t",
    b: "\b",
    f: "\f",
  };
  let out = "";
  for (let i = 0; i < body.length; i += 1) {
    const c = body[i]!;
    if (c !== "\\") {
      out += c;
      continue;
    }
    const next = body[i + 1];
    if (next === undefined) break;
    if (next >= "0" && next <= "7") {
      let digits = "";
      let j = i + 1;
      while (j < body.length && digits.length < 3 && body[j]! >= "0" && body[j]! <= "7") {
        digits += body[j]!;
        j += 1;
      }
      out += String.fromCharCode(parseInt(digits, 8));
      i = j - 1;
      continue;
    }
    if (next === "\n" || next === "\r") {
      // A backslash at end of line is a continuation and produces nothing.
      i += next === "\r" && body[i + 2] === "\n" ? 2 : 1;
      continue;
    }
    out += named[next] ?? next;
    i += 1;
  }
  return out;
}

interface Run {
  /** Text-space y. Lines are grouped on it. */
  y: number;
  /** Text-space x, so runs on one baseline keep their left-to-right order. */
  x: number;
  text: string;
}

/*
  A content stream's tokens. Strings and arrays are matched whole so a `(` or a
  space inside one cannot end it early; everything else is a number, a name or
  an operator.
*/
const TOKEN =
  /\((?:\\[\s\S]|[^()\\])*\)|\[(?:\((?:\\[\s\S]|[^()\\])*\)|[^\][])*\]|<[0-9A-Fa-f\s]*>|\/[^\s/[\]()<>]*|[-+]?(?:\d*\.\d+|\d+\.?)|[A-Za-z'"*]+/g;

/**
 * A kern wide enough to be a word space rather than letter fitting.
 *
 * `TJ` moves the pen by thousandths of an em between pieces, and a composer
 * emits small negative numbers for tracking and a large one where a space was.
 * Measured on USPTO's own office actions the word gaps run past 200 and the
 * tracking stays inside 60; the bar sits between them rather than on either.
 */
const WORD_KERN = 120;

/** Baselines this far apart in text space are the same line. */
const SAME_LINE = 0.6;

function renderStream(raw: string): Run[] {
  const runs: Run[] = [];
  const operands: string[] = [];
  let tx = 0;
  let ty = 0;
  let leading = 0;
  let open: Run | undefined;

  const flush = (): void => {
    if (open && open.text.trim()) runs.push(open);
    open = undefined;
  };
  const show = (s: string): void => {
    if (!open) open = { y: ty, x: tx, text: "" };
    open.text += s;
  };
  const num = (back: number): number => {
    const value = Number(operands[operands.length - back]);
    return Number.isFinite(value) ? value : 0;
  };

  TOKEN.lastIndex = 0;
  for (let m = TOKEN.exec(raw); m; m = TOKEN.exec(raw)) {
    const token = m[0];
    if (!/^[A-Za-z'"*]+$/.test(token)) {
      operands.push(token);
      if (operands.length > 64) operands.shift();
      continue;
    }

    switch (token) {
      case "BT":
        flush();
        tx = 0;
        ty = 0;
        break;
      case "ET":
        flush();
        break;
      case "TL":
        leading = num(1);
        break;
      case "Td":
      case "TD": {
        const dx = num(2);
        const dy = num(1);
        if (token === "TD") leading = -dy;
        if (Math.abs(dy) > 0.01) flush();
        tx += dx;
        ty += dy;
        break;
      }
      case "Tm": {
        const nx = num(2);
        const ny = num(1);
        if (Math.abs(ny - ty) > 0.01) flush();
        tx = nx;
        ty = ny;
        break;
      }
      case "T*":
        flush();
        ty -= leading;
        break;
      case "'":
      case '"':
      case "Tj": {
        if (token !== "Tj") {
          flush();
          ty -= leading;
        }
        const last = operands[operands.length - 1];
        if (last?.startsWith("(")) show(reencode(unescapeString(last.slice(1, -1))));
        break;
      }
      case "TJ": {
        const last = operands[operands.length - 1];
        if (last?.startsWith("[")) {
          const inner = last.slice(1, -1);
          const PIECE = /\((?:\\[\s\S]|[^()\\])*\)|[-+]?(?:\d*\.\d+|\d+\.?)/g;
          for (let p = PIECE.exec(inner); p; p = PIECE.exec(inner)) {
            const piece = p[0];
            if (piece.startsWith("(")) {
              show(reencode(unescapeString(piece.slice(1, -1))));
            } else if (Number(piece) < -WORD_KERN) {
              show(" ");
            }
          }
        }
        break;
      }
      default:
        break;
    }
    operands.length = 0;
  }
  flush();
  return runs;
}

/** Runs ordered down the page, then across it, joined into lines. */
function toLines(runs: readonly Run[]): string[] {
  const ordered = [...runs].sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: string[] = [];
  let baseline: number | undefined;
  let parts: string[] = [];

  for (const run of ordered) {
    if (baseline === undefined || Math.abs(run.y - baseline) > SAME_LINE) {
      if (parts.length) lines.push(parts.join(" "));
      parts = [run.text];
      baseline = run.y;
    } else {
      parts.push(run.text);
    }
  }
  if (parts.length) lines.push(parts.join(" "));

  return lines.map((line) => line.replace(/\s+/g, " ").trim()).filter(Boolean);
}

async function inflate(bytes: Uint8Array): Promise<Uint8Array | undefined> {
  for (const format of ["deflate", "deflate-raw"] as const) {
    try {
      const stream = new Blob([bytes as BlobPart])
        .stream()
        .pipeThrough(new DecompressionStream(format));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    } catch {
      // Try the other framing, then give up. A stream Bird cannot inflate is
      // one it reports nothing about.
    }
  }
  return undefined;
}

/*
  Object header, dictionary, then `stream` — the same shape `patent-drawing.ts`
  matches, against the same kind of document. The dictionary is lazy so a `>>`
  inside `/DecodeParms << … >>` does not end it early.
*/
const OBJECT = /\d+\s+\d+\s+obj\s*<<([\s\S]*?)>>\s*stream\r?\n/g;

/**
 * Every line of text in the document, in reading order.
 *
 * Returns an empty list for a document this cannot read — an encrypted one, a
 * scan with no text layer, a font with an encoding that is not the simple one
 * USPTO's composer emits. Empty is always "not read", never "nothing there":
 * the caller states it as a source that could not be reached.
 */
export async function readPdfLines(pdf: Uint8Array): Promise<string[]> {
  if (pdf.length > PDF_TEXT_LIMITS.bytes) return [];

  // Latin-1 keeps one byte to one character, so a regex index IS a byte offset.
  const text = new TextDecoder("latin1").decode(pdf);
  if (!text.startsWith("%PDF")) return [];
  // An encrypted document decodes to noise rather than failing, so it is
  // refused outright rather than read into a plausible wrong answer.
  if (/\/Encrypt\s/.test(text)) return [];

  const lines: string[] = [];
  let budget: number = PDF_TEXT_LIMITS.streamBytes;
  let examined = 0;

  OBJECT.lastIndex = 0;
  for (let match = OBJECT.exec(text); match; match = OBJECT.exec(text)) {
    if (examined >= PDF_TEXT_LIMITS.streams) break;
    const dict = match[1] ?? "";
    // Content streams only. An image, a font program or an embedded file is
    // Flate-compressed too and none of them is text.
    if (/\/Subtype\s*\/(Image|Type1C|CIDFontType0C|OpenType)\b/.test(dict)) continue;
    if (/\/Type\s*\/(XRef|ObjStm|Metadata|EmbeddedFile)\b/.test(dict)) continue;
    if (!/\/Filter\s*(?:\[\s*)?\/FlateDecode/.test(dict)) continue;

    const start = match.index + match[0].length;
    const declared = Number(/\/Length\s+(\d+)(?!\s+\d+\s+R)/.exec(dict)?.[1] ?? 0);
    const end = declared > 0 ? start + declared : text.indexOf("endstream", start);
    if (end <= start) continue;

    const slice = pdf.subarray(start, Math.min(end, pdf.length));
    if (slice.length > budget) break;
    examined += 1;

    const raw = await inflate(slice);
    if (!raw) continue;
    budget -= raw.length;

    const body = new TextDecoder("latin1").decode(raw);
    // A content stream always shows text through one of these. Anything else
    // is skipped before it is tokenised.
    if (!/\b(Tj|TJ|Td|TD|Tm|BT)\b/.test(body)) continue;

    lines.push(...toLines(renderStream(body)));
  }

  return lines;
}
