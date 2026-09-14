/**
 * The two requests that retrieve a mark's office action.
 *
 * `office-action.ts` holds the reasoning, the manifest parse and the outline,
 * and is pure. `pdf-text.ts` turns the document into lines. This makes the
 * calls and nothing else.
 *
 * NO CREDENTIAL, AND THAT CORRECTS A CLAIM THIS CODEBASE HELD FOR MONTHS.
 * `tsdr-prosecution.server.ts` said in its own header that `tsdrapi.uspto.gov`
 * answers `401` without a TSDR key "and so does every document route under
 * it". The first half is true and the second was never measured. Probed live:
 * `tsdr.uspto.gov/documentviewer?caseId=sn99648232` answers `200` carrying the
 * whole file manifest inline, and the `downloadproxy` host it names serves the
 * office action PDF at `200 application/pdf`. Both keyless. A documented limit
 * that is really a description of one's own code is the worst kind, because it
 * stops anyone looking — § A patent subject search says exactly this about the
 * patent endpoint, and this is the same mistake one register over.
 *
 * TWO REQUESTS, AND ONLY FOR A RECORD THAT HAS AN ACTION. The manifest is one
 * page; the document is one PDF of about 20 KB. Nothing here runs on a
 * landscape row or on a search — the caller is a record surface, of which at
 * most one is ever mounted, and only when the file it already read names a
 * letter to go and look at.
 */
import { requestText } from "./http.server";
import {
  type OfficeActionResult,
  htmlToLines,
  parseDocuments,
  pickActionDocument,
  readActionOutline,
} from "./office-action";
import { PDF_TEXT_LIMITS, readPdfLines } from "./pdf-text";

const LIMITS = { timeoutMs: 15_000, retries: 1 } as const;

/*
  The proxy that serves the documents refuses a request with no browser
  headers — measured, an empty reply rather than a status. It is USPTO's own
  public viewer path, so what is sent is what a viewer sends.
*/
const DOCUMENT_HEADERS = {
  accept: "application/pdf,*/*",
  referer: "https://tsdr.uspto.gov/",
} as const;

/**
 * The letter issued on `issuedOn`, as the outline it sets out for itself.
 *
 * The date is the caller's, taken from the prosecution history already on
 * screen, so the outline can only ever belong to the action being described.
 *
 * IT RETURNS THE OUTLINE AND NOT THE LINES, which is the boundary rather than a
 * convenience. This is what a server function hands to a browser, and the lines
 * are the examining attorney's own paragraphs — the one thing § What the letter
 * set out will not put on a screen. `fetchActionText` below is the server-only
 * door for the one caller that has to read them.
 */
export async function fetchOfficeAction(
  serial: string,
  issuedOn: string,
  signal?: AbortSignal,
): Promise<OfficeActionResult> {
  const read = await fetchActionText(serial, issuedOn, signal);
  return read.outcome === "found" ? { outcome: "found", outline: read.outline } : read;
}

/**
 * The same retrieval, with the letter's own lines still attached.
 *
 * SERVER-ONLY BY CONTRACT, not merely by file name. Every caller of this holds
 * the examining attorney's prose, and the only one there is uses it to build a
 * prompt inside the same request and drops it. Nothing may return this shape
 * from a server function.
 */
export async function fetchActionText(
  serial: string,
  issuedOn: string,
  signal?: AbortSignal,
): Promise<
  | {
      outcome: "found";
      outline: NonNullable<ReturnType<typeof readActionOutline>>;
      lines: string[];
    }
  | Exclude<OfficeActionResult, { outcome: "found" }>
> {
  const clean = serial.replace(/\D/g, "");
  if (!clean || !/^\d{4}-\d{2}-\d{2}$/.test(issuedOn)) return { outcome: "absent" };

  let manifest: string;
  try {
    manifest = await requestText(`https://tsdr.uspto.gov/documentviewer?caseId=sn${clean}`, {
      ...LIMITS,
      signal,
    });
  } catch {
    // Deliberately no detail. § What a reader is never told — the reader can
    // act on "not retrieved" and on nothing else.
    return { outcome: "unavailable" };
  }

  const picked = pickActionDocument(parseDocuments(manifest), issuedOn);
  if (!picked) return { outcome: "absent" };

  let lines: string[];
  try {
    const response = await fetch(picked.url, {
      signal: signal ?? AbortSignal.timeout(LIMITS.timeoutMs),
      headers: DOCUMENT_HEADERS,
    });
    if (!response.ok) return { outcome: "unavailable" };

    if (picked.format === "pdf") {
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.length > PDF_TEXT_LIMITS.bytes) return { outcome: "unreadable" };
      lines = await readPdfLines(bytes);
    } else {
      lines = htmlToLines(await response.text());
    }
  } catch {
    return { outcome: "unavailable" };
  }

  const outline = readActionOutline(lines);
  /*
    `unreadable` RATHER THAN `absent`, and the distinction is § Live sources
    rule 6 in the one place it would do real damage here: the document exists
    and Bird has it in hand. "The letter raised no issues" about a letter that
    raised two is worse than saying nothing at all.
  */
  if (!outline) return { outcome: "unreadable" };

  return { outcome: "found", outline, lines };
}
