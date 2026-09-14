/**
 * What the office action itself says — quoted, never paraphrased.
 *
 * THIS FILE ONCE SAID THE LETTER COULD NOT BE READ, AND THAT WAS WRONG TWICE.
 * The card under the dated file carried "The letter itself is not read here",
 * resting on two claims. One was that reading it would be a legal conclusion
 * § Out of scope forbids. The other was that the document sits behind a
 * credential. Probed live, the second is simply false: `tsdrapi.uspto.gov`
 * answers `401` without a TSDR key, and the DOCUMENT VIEWER
 * (`tsdr.uspto.gov/documentviewer?caseId=sn…`) answers `200` with the whole
 * file manifest inline, and `tsdrsec.uspto.gov/ts/cd/tmcasedoc/downloadproxy`
 * serves the PDFs it names, both with no credential at all. The first is half
 * right, and the half that is right is what shapes this module.
 *
 * THE LINE IS BETWEEN USPTO'S STRUCTURE AND THE EXAMINER'S REASONING, and it
 * is the same line § What an article cites already draws. USPTO writes its own
 * `SUMMARY OF ISSUES:` list, its own section headings and its own statutory
 * citations — those are the register stating what it asked for, and quoting
 * them is a citation. The argument underneath them is the examining attorney's
 * reasoning about this particular mark ("the wording merely describes to the
 * consuming public that applicant is providing fruit"), and restating that is
 * a conclusion Bird would be adopting on evidence it does not hold.
 *
 * SO NOTHING HERE SUMMARISES A SENTENCE. It lifts the letter's own headings and
 * the rules it names, verbatim, and prints them as a quotation. A paragraph of
 * argument is never read, never shortened and never shown — which is also why
 * the panel can say what it does not carry without that being an apology.
 *
 * AND THE DOCUMENT IS MATCHED TO THE ACTION ON SCREEN BY DATE. A file can hold
 * several office actions; the card is about one of them. Picking "the latest"
 * would quietly show the wrong letter on any record with a history, so the
 * caller passes the date of the action it is describing and gets that letter or
 * nothing.
 */
import { decodeEntities, toIsoDate } from "./tsdr-prosecution";

/** One entry in TSDR's own file manifest. */
export interface TsdrDocument {
  /** TSDR's own document id, e.g. `NFIN20260617122909`. */
  id: string;
  /** TSDR's own wording, e.g. "Non-Final Action". */
  description: string;
  /** ISO, from the manifest's `displayDate`. Absent when it did not parse. */
  at?: string | undefined;
  /** Every file the entry names, paired with its media type. */
  files: { url: string; mediaType: string }[];
}

/*
  The manifest is inline JSON inside the viewer page rather than a second
  request — measured, `documentviewer?caseId=sn99648232` answers 9 KB carrying
  every document in the file. Each entry is matched whole and parsed as JSON,
  so nothing here depends on the order USPTO writes the keys in; what it does
  depend on is the entry ending at `isMultiMediaType`, which is why a failure
  to match is reported as nothing read rather than as an empty file.
*/
const ENTRY = /\{"docId":"[^"]*"[\s\S]*?"isMultiMediaType":"[^"]*"\}/g;

interface RawEntry {
  docId?: unknown;
  description?: unknown;
  displayDate?: unknown;
  urlPathList?: unknown;
  mediaTypeList?: unknown;
}

/** Every document TSDR lists for a serial, newest first as it publishes them. */
export function parseDocuments(page: string): TsdrDocument[] {
  const documents: TsdrDocument[] = [];

  ENTRY.lastIndex = 0;
  for (let match = ENTRY.exec(page); match; match = ENTRY.exec(page)) {
    let raw: RawEntry;
    try {
      raw = JSON.parse(match[0]) as RawEntry;
    } catch {
      continue;
    }

    const id = typeof raw.docId === "string" ? raw.docId : undefined;
    const description = typeof raw.description === "string" ? raw.description : undefined;
    if (!id || !description) continue;

    const urls = Array.isArray(raw.urlPathList) ? raw.urlPathList : [];
    const types = Array.isArray(raw.mediaTypeList) ? raw.mediaTypeList : [];
    const files = urls.flatMap((url, index) =>
      typeof url === "string"
        ? [{ url, mediaType: typeof types[index] === "string" ? String(types[index]) : "" }]
        : [],
    );

    documents.push({
      id,
      description,
      at: typeof raw.displayDate === "string" ? toIsoDate(raw.displayDate) : undefined,
      files,
    });
  }

  return documents;
}

/*
  TSDR's own words for the letters that ask something of an applicant. It is
  matched against the manifest's `description`, which is a controlled string
  rather than prose — "Non-Final Action", "Final Refusal", "Priority Action",
  "Examiners Amendment", "Suspension Letter". The NOTICE of an office action is
  deliberately not among them: it is the covering email, and it says so in its
  own body — "This email is NOT the Office action."
*/
const ACTION_DESCRIPTION =
  /^(?:non-?final action|final refusal|priority action|suspension letter|examiner'?s? amendment|offc action)/i;

/**
 * The letter issued on a given day, and the one file that carries it.
 *
 * The date is required rather than optional. A file holding two office actions
 * would otherwise show the newest letter under whichever action the card was
 * describing, which is a wrong answer that reads exactly like a right one.
 *
 * TWO ERAS, TWO FORMATS, AND THE OLDER ONE IS THE EASIER READ. A letter USPTO
 * composed recently is a PDF (`source: "cms"`); one from an older filing is
 * served page by page as HTML (`source: "ticrs"`, media type `application/xml`
 * and an `application/xml` body that is in fact a Word-exported HTML document).
 * Measured on serial 88867949, page 1 is the whole letter and page 2 is the
 * covering email — so the FIRST page is what is read, and the summary and the
 * headings sit at the front of every USPTO letter by construction.
 */
export interface ActionDocument {
  document: TsdrDocument;
  url: string;
  /** How to decode it: the PDF reader, or the HTML stripper. */
  format: "pdf" | "html";
}

export function pickActionDocument(
  documents: readonly TsdrDocument[],
  issuedOn: string,
): ActionDocument | undefined {
  for (const document of documents) {
    if (document.at !== issuedOn) continue;
    if (!ACTION_DESCRIPTION.test(document.description)) continue;

    const pdf = document.files.find((file) => file.mediaType === "application/pdf");
    if (pdf) return { document, url: pdf.url, format: "pdf" };

    const page = document.files.find(
      (file) => /xml|html/.test(file.mediaType) && /webcontent/.test(file.url),
    );
    if (page) return { document, url: page.url, format: "html" };
  }
  return undefined;
}

/*
  Block-level tags become line breaks before the rest are dropped, because a
  heading is only a heading because it is on a line of its own — the same thing
  `pdf-text.ts` has to reconstruct from text-positioning operators. The entity
  decoder is `tsdr-prosecution.ts`'s, shared rather than copied.
*/
const BLOCK = /<\/?(?:br|p|div|tr|td|th|li|ul|ol|h[1-6]|table|section)\b[^>]*>/gi;

/** An HTML-served letter, as lines, for the same reader the PDF path produces. */
export function htmlToLines(page: string): string[] {
  const withoutCode = page.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, " ");
  const broken = withoutCode.replace(BLOCK, "\n");
  const text = decodeEntities(broken.replace(/<[^>]+>/g, ""));
  return text
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

/**
 * What the letter itself sets out.
 *
 * Every field is the register's own text or a number it stated. Nothing is
 * derived from an argument, and nothing is shortened.
 */
export interface ActionOutline {
  /** USPTO's own `SUMMARY OF ISSUES:` list, verbatim. */
  issues: string[];
  /** The letter's own substantive section headings, in order, verbatim. */
  sections: string[];
  /** The statutes and manual sections it cites for those issues. */
  authorities: string[];
  /** The `Issue date:` the letter prints for itself, ISO. */
  issuedOn?: string | undefined;
  /** The response period the letter states in its own words, in months. */
  statedMonths?: number | undefined;
  /** The one extension it states, in months. */
  statedExtensionMonths?: number | undefined;
}

/*
  Headings the letter always carries whatever it asked for. They are dropped
  because they say nothing about THIS action — printed among the issues they
  would make every letter look like it raised four, and the two that matter
  would sit among boilerplate.
*/
const BOILERPLATE =
  /^(?:summary of issues|response guidelines?|response guidance|how to respond|nonfinal office action|final office action|office action|examining attorney)\b/i;

/**
 * A heading, as this letter sets one: a short line in capitals.
 *
 * USPTO composes its section headings in upper case on a line of their own,
 * which is exactly the structure `pdf-text.ts` exists to recover — the reason
 * a reader concatenating text-showing operators cannot find them. The bound on
 * length is what keeps a capitalised sentence of argument out; measured on
 * USPTO's own letters the headings run under 60 characters and the argument
 * paragraphs run past 90 on every line.
 */
const HEADING_MAX = 72;

/** An issue is a LABEL — "Disclaimer Required" — never a sentence of argument. */
const ISSUE_MAX = 80;
const ISSUE_MAX_COUNT = 12;

function isHeading(line: string): boolean {
  if (line.length > HEADING_MAX) return false;
  const letters = line.replace(/[^A-Za-z]/g, "");
  if (letters.length < 4) return false;
  return letters === letters.toUpperCase();
}

/*
  The register's own rule vocabulary, the same three families `status-
  explanation.ts` and `milestone-summary.ts` already cite. Case citations are
  deliberately left out: a reported decision is the examining attorney's
  SUPPORT for an argument this module does not read, and printing it beside the
  statutes would imply Bird had weighed it.

  A CITATION WRAPS, AND THE FIRST VERSION LOST EVERY STATUTE BECAUSE OF IT.
  USPTO sets the letter justified, so `15 U.S.C. §1052(d)` arrives with the
  `15` ending one line and `U.S.C.` opening the next — measured on the letter
  this was built against, that dropped BOTH statutes and kept only the three
  TMEP sections, which is a citation list quietly missing the law. The lines
  are joined with a space before matching, and the section run is spelled out
  as digits and parenthesised subdivisions rather than as a loose character
  class, so nothing can swallow the prose that follows a full stop.
*/
const AUTHORITY =
  /\b(?:15\s+U\.S\.C\.|35\s+U\.S\.C\.|37\s+C\.F\.R\.|TMEP)\s*§{1,2}\s*\d[\d.]*(?:\([a-z0-9ivx]+\))*(?:\s*[–-]\s*\([a-z0-9ivx]+\))?(?:\s*,\s*\d[\d.]*(?:\([a-z0-9ivx]+\))*(?:\s*[–-]\s*\([a-z0-9ivx]+\))?)*/g;

const WORD_NUMBER: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  nine: 9,
  twelve: 12,
};

const wordCount = (raw: string): number | undefined =>
  WORD_NUMBER[raw.toLowerCase()] ?? (Number(raw) || undefined);

/*
  THE PERIOD IS TAKEN FROM THE LETTER'S OWN SENTENCE, and the two eras write it
  two ways. A recent letter opens "Response deadline. File a response … within
  three months of the 'Issue date' below"; a 2021 one opens "The USPTO must
  receive applicant's response to this letter within six months of the issue
  date below". Keying on the first phrasing read one and silently returned
  nothing for the other — so what is matched is the clause both of them share,
  "within N months of the issue date", and the FIRST occurrence is the response
  deadline because the extension sentence always follows it.

  THIS IS WORTH HAVING BECAUSE IT IS NOT A GUESS. `replyPeriod` has to infer
  the period from the issue date and whether the application is a §66(a), and
  omits it entirely when the status view does not say — which is right, and
  leaves the commonest question unanswered. The letter states the number.
*/
const RESPONSE_PERIOD =
  /within\s+(one|two|three|four|five|six|nine|twelve|\d{1,2})[\s-]months?\s+of\s+the\s+["'‘’“”]?issue\s*date/i;

const EXTENSION_PERIOD =
  /(?:request|granted)[^.]{0,120}?\b(one|two|three|four|five|six|\d{1,2})[\s-]month\s+extension/i;

/**
 * The letter's own outline, from the lines `pdf-text.ts` recovered.
 *
 * Returns `undefined` when the document does not read as an office action at
 * all — a scan with no text layer, a font encoding this cannot decode, a
 * document that turned out to be something else. That is "Bird could not read
 * the letter", which the panel states as such; it is never an outline with
 * empty fields, because a card printing no issues over a letter that raised
 * two is the confident wrong answer this codebase keeps paying for.
 */
export function readActionOutline(lines: readonly string[]): ActionOutline | undefined {
  const summaryAt = lines.findIndex((line) => /^summary of issues\b/i.test(line));
  if (summaryAt < 0) return undefined;

  /*
    The issues are the lines under USPTO's own heading, and they stop at the
    first section heading.

    A BULLET IS OPTIONAL, WHICH COST THE WHOLE OLDER CORPUS. The first version
    required one, because the PDF it was built against writes `• Disclaimer
    Required`. Measured on serial 88867949 — a 2021 final refusal, served as
    HTML rather than as a PDF — USPTO writes the same list as a bare
    `Specimen Required` with the bullet in the markup rather than in the text.
    So a rule that keyed on the glyph returned NO ISSUES for every letter of
    that era, which on screen is a card saying an office action raised nothing.

    WHAT BOUNDS IT INSTEAD IS THE SHAPE OF A LABEL: an issue is a short line,
    and everything that follows the list is either a heading or a paragraph of
    argument. `ISSUE_MAX` is what separates the two — measured, the labels run
    under 60 characters and the argument runs past 90 on its first line.
  */
  const issues: string[] = [];
  for (let i = summaryAt + 1; i < lines.length && issues.length < ISSUE_MAX_COUNT; i += 1) {
    const line = lines[i] ?? "";
    if (isHeading(line)) break;
    const text = line.replace(/^[•·*●▪-]\s*/, "").trim();
    if (!text || text.length > ISSUE_MAX) break;
    issues.push(text);
  }

  const sections: string[] = [];
  let boilerplateAt = lines.length;
  for (let i = summaryAt + 1; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    if (!isHeading(line)) continue;
    if (BOILERPLATE.test(line)) {
      // Everything from the first boilerplate heading on is about responding in
      // general rather than about this action, so it bounds the citations too.
      boilerplateAt = i;
      break;
    }
    sections.push(line.replace(/\s*:\s*$/, ""));
  }

  const body = lines.slice(summaryAt, boilerplateAt).join(" ");
  const authorities: string[] = [];
  AUTHORITY.lastIndex = 0;
  for (let m = AUTHORITY.exec(body); m; m = AUTHORITY.exec(body)) {
    const cite = m[0]
      .replace(/\s+/g, " ")
      .replace(/[\s,;.]+$/, "")
      .trim();
    if (cite && !authorities.includes(cite)) authorities.push(cite);
  }

  const header = lines.slice(0, summaryAt).join("\n");
  const issuedOn = toIsoDate(
    /Issue date:\s*([A-Za-z]{3,9}\.?\s+\d{1,2},\s*\d{4})/i.exec(header)?.[1] ?? "",
  );

  // Nothing is claimed unless the letter said it. A period Bird guessed at
  // would be indistinguishable on screen from one the register set.
  const outline: ActionOutline = {
    issues,
    sections,
    authorities,
    issuedOn,
    statedMonths: wordCount(RESPONSE_PERIOD.exec(header)?.[1] ?? ""),
    statedExtensionMonths: wordCount(EXTENSION_PERIOD.exec(header)?.[1] ?? ""),
  };

  // An outline with nothing in it is a document this did not really read.
  if (!outline.issues.length && !outline.sections.length) return undefined;
  return outline;
}

/** What a caller gets back, with an unreached document never reading as an empty one. */
export type OfficeActionResult =
  | { outcome: "found"; outline: ActionOutline; pageCount?: number | undefined }
  /** The file lists no letter issued on that date. */
  | { outcome: "absent" }
  /** The document exists and could not be read — a scan, or an encoding this refuses. */
  | { outcome: "unreadable" }
  /** A request did not complete. Never printed as either of the two above. */
  | { outcome: "unavailable" };
