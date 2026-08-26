/**
 * The register identifiers an article CITES, out of its text. Pure — no I/O.
 *
 * WHY THIS EXISTS. Pasting a news story about a patent suit, prop offered
 * `jpmorgan`, `chase`, `banking`, `law`, `accused`, `account`, `security` — the
 * words in the ADDRESS — and the two things the story was actually about were
 * in neither the address nor the answer: the plaintiff, and **US Patent No.
 * RE47,533**. prop read the URL, refused to open the page, and therefore could
 * not cite the one fact a reader came for.
 *
 * SO IT READS THE PAGE, AND IT READS IT FOR IDENTIFIERS ONLY. That is a
 * deliberate narrowing of what "reading the article" could mean, and the
 * narrowing is the safety: every value this returns is a REGISTER HANDLE that
 * prop can put to a register and have confirmed or denied. Nothing here
 * extracts a company, a party, a claim or a sentence — a name lifted out of
 * prose is an assertion prop cannot check, and § Language forbids exactly that
 * kind of unchecked conclusion. A number it can check.
 *
 * ONLY AN EXPLICIT CITATION COUNTS. "Patent No. RE47,533", "Serial No.
 * 88888888", "Reg. No. 5,123,456" — the words have to be there. An article is
 * full of bare numbers (dollar amounts, case numbers, dates, docket numbers)
 * and any of them would parse as a serial; requiring the register's own
 * vocabulary is what keeps a price out of the patent panel. It is the same
 * discipline `search-intent` already applies to a typed patent number, and for
 * the same reason.
 */
import { printNumber } from "./live/patent-drawing";
import { normalizeOwnerName } from "./normalize";

export type CitedKind = "patent" | "serial" | "registration";

export interface CitedIdentifier {
  kind: CitedKind;
  /** Normalised, as a request is keyed by it. */
  number: string;
  /** As the article printed it, so a reader can match prop against the page. */
  printed: string;
  /**
   * WHO THE REGISTER RECORDS ON IT, in the register's own spelling.
   *
   * THIS IS THE HALF THE FIRST VERSION WAS MISSING, AND IT WAS THE HALF THAT
   * MATTERED. Confirming `RE47,533` proved the number was real and still left
   * the screen unable to say whose patent it is — so a story about one company
   * suing another produced a bare number and prop's own reading of a URL, and
   * the most valuable fact on the page was the one nobody could see.
   *
   * IT COMES FROM THE REGISTER, NEVER FROM THE PROSE, and that distinction is
   * the whole reason it is allowed here at all. `article-identifiers` refuses
   * to lift a party out of a sentence because a name in prose is an assertion
   * prop cannot check. A recorded applicant is not that: prop put the cited
   * number to USPTO and USPTO answered with the name. The article supplied the
   * number and nothing else — same bargain as before, one more field out of it.
   */
  holder?: string | undefined;
  /** The mark's words, or the invention's title, as the register states them. */
  title?: string | undefined;
}

/**
 * A ceiling on what one article yields.
 *
 * Each identifier costs a verification request, and a court filing quoted in
 * full can cite dozens. Six is more than any news story carries and bounds the
 * work; anything past it is dropped rather than silently truncated into a list
 * that looks complete.
 */
export const MAX_IDENTIFIERS = 6;

/*
  The register's own vocabulary, each anchored on the words rather than on the
  digits. `RE`, `D` and `PP` are the patent series prefixes; a serial and a
  registration number carry none.
*/
const PATENT =
  /\b(?:u\.?\s?s\.?\s*)?(?:patent|pat\.)\s*(?:nos?\.?|numbers?|#)\s*((?:RE|D|PP)?\s?\d[\d,]*)/gi;
const SERIAL = /\bserial\s*(?:nos?\.?|numbers?|#)?\s*(\d[\d,]*)/gi;
const REGISTRATION = /\breg(?:istration)?\.?\s*(?:nos?\.?|numbers?|#)\s*(\d[\d,]*)/gi;

const digitsOf = (written: string): string => written.replace(/[^0-9]/g, "");

/**
 * Every identifier the text cites, in the order it cites them, de-duplicated.
 *
 * A REGISTRATION NUMBER IS EXTRACTED IN ORDER TO BE EXCLUDED, which looks like
 * waste and is not. prop cannot look a mark up by its registration number —
 * the index offers no such lookup, verified against it — so one can never be
 * confirmed and never reaches a screen. Matching it deliberately is what stops
 * "Reg. No. 5,123,456" being swept up by the serial rule and presented as a
 * serial, which is a different mark or none at all.
 */
export function readCitedIdentifiers(text: string): CitedIdentifier[] {
  const found: CitedIdentifier[] = [];
  const seen = new Set<string>();

  const take = (kind: CitedKind, written: string, number: string) => {
    const key = `${kind}:${number}`;
    if (seen.has(key) || found.length >= MAX_IDENTIFIERS) return;
    seen.add(key);
    found.push({ kind, number, printed: written.trim().replace(/\s+/g, " ").toUpperCase() });
  };

  for (const match of text.matchAll(REGISTRATION)) {
    const written = match[1] ?? "";
    const digits = digitsOf(written);
    if (/^\d{6,8}$/.test(digits)) take("registration", written, digits);
  }

  for (const match of text.matchAll(PATENT)) {
    const written = match[1] ?? "";
    const number = printNumber(written.replace(/\s+/g, ""));
    if (number) take("patent", written, number);
  }

  for (const match of text.matchAll(SERIAL)) {
    const written = match[1] ?? "";
    const digits = digitsOf(written);
    // A US application serial is 7-8 digits. Anything else is a docket or a
    // case number wearing the same word.
    if (/^\d{7,8}$/.test(digits)) take("serial", written, digits);
  }

  return found;
}

export interface ArticleIdentifiers {
  /** Confirmed against a register, in the order the article cited them. */
  cited: CitedIdentifier[];
  /**
   * Cited and REFUSED by the register — a bad parse, or a registration number
   * prop has no lookup for. Silence is the right answer for these; the count
   * exists so a screen never has to guess whether it saw everything.
   */
  unconfirmed: number;
  /**
   * Cited and NOT CHECKED: the register could not be reached. A real citation
   * prop could not confirm, which is a gap rather than a finding — § Live
   * sources rule 6, and the screen says so rather than staying silent.
   */
  unchecked: number;
}

/**
 * The kinds prop can put to a register and have answered.
 *
 * A REGISTRATION NUMBER IS NOT ONE. § The universal input: `/trademark/{n}`
 * resolves an APPLICATION serial only, and no `/search` filter takes a
 * registration number — so prop cannot confirm one, and an identifier it cannot
 * confirm is one it does not show. That is the whole bargain of reading the
 * page at all.
 */
export const isVerifiable = (kind: CitedKind): boolean => kind !== "registration";

/**
 * The companies the register records across a page's confirmed citations, in
 * the order they were cited, de-duplicated.
 *
 * DE-DUPLICATED ON THE NORMALIZED KEY, KEEPING THE FIRST SPELLING — invariant 5
 * and the rule `visibleAliases` and the landscape's owner map already follow.
 * A suit citing four of one company's patents records "AAA INTERNET PUBLISHING
 * INC." and "AAA Internet Publishing Inc." across them, and printing both would
 * make one plaintiff look like two.
 *
 * PROP STILL DOES NOT DECIDE WHICH COMPANY A NAME MEANS. These are offered as
 * searches, not resolved — the hand-off entity resolution already makes
 * everywhere else.
 */
export function citedHolders(cited: CitedIdentifier[]): string[] {
  const byKey = new Map<string, string>();
  for (const identifier of cited) {
    const name = identifier.holder?.trim();
    if (!name) continue;
    const key = normalizeOwnerName(name);
    if (key && !byKey.has(key)) byKey.set(key, name);
  }
  return [...byKey.values()];
}

/* ---------- the page, as text ---------- */

/**
 * Characters scanned. Past this is navigation, comments and boilerplate, and
 * an identifier quoted only down there is not what the piece is about.
 */
export const MAX_TEXT = 400_000;

/**
 * HTML to something the identifier rules can read.
 *
 * DELIBERATELY CRUDE, because it does not have to be good. Nothing downstream
 * reads a sentence — the only consumers are three regular expressions looking
 * for "Patent No." followed by digits — so tag soup, broken nesting and
 * unclosed elements cost nothing. A real parser would be a dependency bought to
 * raise a bar that is already high enough.
 */
export function textFromHtml(html: string): string {
  return html
    .replace(/<(script|style|noscript|template)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/\s+/g, " ")
    .slice(0, MAX_TEXT);
}
