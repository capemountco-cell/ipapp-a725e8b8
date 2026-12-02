/**
 * One Trademark Trial and Appeal Board proceeding, by its own number. Pure.
 *
 * `ttab.ts` reads the Board's docket FROM A MARK — which proceedings name this
 * serial. This reads it FROM A PROCEEDING: who the parties are, which marks
 * each side put in issue, and the Board's own dated docket. It is what a page
 * at `/case/ttab/{number}` is about, and it is the most searched-for kind of
 * trademark dispute that has a public, keyless record.
 *
 * WHAT IS READ IS THE BOARD'S STRUCTURE, NEVER ANYBODY'S ARGUMENT — the bargain
 * § Who fought over it already strikes. The party names, the serials, the
 * statuses and the docket lines are fields TTABVUE prints in labelled rows; the
 * docket text is the Board's own controlled vocabulary ("ANSWER", "BD DECISION:
 * DISMISSED W/ PREJ"). No pleading is opened and nothing is summarised.
 *
 * CORRESPONDENCE IS NEVER READ. TTABVUE prints each party's attorney, postal
 * address, email and phone; none of it is a fact about the dispute, and a page
 * built to be indexed must not republish somebody's inbox.
 */
import { isTtabvuePage, isoDate, stripTags, tidy } from "./ttab";

export type BoardCaseKind = "opposition" | "cancellation";

/**
 * Oppositions are numbered in the 91 series and cancellations in the 92. Only
 * those two get a page: an extension of time is somebody RESERVING the right to
 * oppose (most are never followed by one) and is keyed by the applicant's
 * serial rather than a proceeding number at all — see `ttab.ts`.
 */
export function boardCaseKind(number: string): BoardCaseKind | undefined {
  if (/^91\d{6}$/.test(number)) return "opposition";
  if (/^92\d{6}$/.test(number)) return "cancellation";
  return undefined;
}

export const proceedingUrl = (number: string, kind: BoardCaseKind): string =>
  `https://ttabvue.uspto.gov/ttabvue/v?pno=${number}&pty=${kind === "opposition" ? "OPP" : "CAN"}`;

export interface BoardMark {
  serial: string;
  registration?: string | undefined;
  words?: string | undefined;
  /** USPTO's own status wording, as the Board's page prints it. */
  status?: string | undefined;
}

export interface BoardParty {
  role: "plaintiff" | "defendant";
  name: string;
  marks: BoardMark[];
}

export interface BoardDocketEntry {
  number: number;
  date: string;
  text: string;
  due?: string | undefined;
}

export interface BoardCase {
  number: string;
  kind: BoardCaseKind;
  filed?: string | undefined;
  /** The Board's own status line — "Pending", "Terminated", "Consolidated/Child Case". */
  status?: string | undefined;
  statusDate?: string | undefined;
  parties: BoardParty[];
  docket: BoardDocketEntry[];
}

export type BoardCaseResult =
  | ({ outcome: "found" } & BoardCase)
  /** TTABVUE answered and holds no proceeding under this number. */
  | { outcome: "absent" }
  /** The request did not complete, or the page was not TTABVUE's. */
  | { outcome: "unavailable" };

const ROLE: Record<string, BoardParty["role"]> = {
  Plaintiff: "plaintiff",
  Defendant: "defendant",
};

/**
 * Reads a proceeding page. Returns undefined when the page does not carry the
 * proceeding header — which is what TTABVUE serves for a number it does not
 * hold, and what a maintenance page looks like too, so the caller decides
 * between `absent` and `unavailable` on `isTtabvuePage`.
 */
export function parseBoardCase(html: string, number: string): BoardCase | undefined {
  const kind = boardCaseKind(number);
  if (!kind || !isTtabvuePage(html)) return undefined;

  const lines = tidy(stripTags(html)).split("\n");
  const header = lines.findIndex((l) => new RegExp(`^Number:\\s*${number}\\b`).test(l));
  if (header < 0) return undefined;

  const headLine = lines[header] ?? "";
  const statusLine = lines.slice(header, header + 4).find((l) => /^Status:/.test(l)) ?? "";
  const status = /^Status:\s*(.*?)\s*(?:Status Date:|$)/.exec(statusLine)?.[1] || undefined;

  const parties: BoardParty[] = [];
  const docket: BoardDocketEntry[] = [];
  let party: BoardParty | undefined;
  let mark: BoardMark | undefined;
  let inDocket = false;

  for (const line of lines.slice(header + 1)) {
    if (/^Results as of/.test(line)) break;

    if (line === "Prosecution History") {
      inDocket = true;
      party = undefined;
      continue;
    }

    if (inDocket) {
      const row = /^(\d+)\s+(\d{2}\/\d{2}\/\d{4})\s+(.*?)(?:\s+(\d{2}\/\d{2}\/\d{4}))?$/.exec(line);
      if (row?.[1] && row[2] && row[3]) {
        docket.push({
          number: Number(row[1]),
          date: isoDate(row[2])!,
          text: row[3],
          ...(row[4] ? { due: isoDate(row[4]) } : {}),
        });
      }
      continue;
    }

    const role = ROLE[line];
    if (role) {
      party = { role, name: "", marks: [] };
      parties.push(party);
      mark = undefined;
      continue;
    }
    if (!party) continue;

    const name = /^Name:\s*(.+)$/.exec(line)?.[1];
    if (name && !party.name) {
      party.name = name;
      continue;
    }

    const serial = /^Serial #:\s*(\d{7,8})(?:.*Registration #:\s*(\d+))?/.exec(line);
    if (serial?.[1]) {
      mark = { serial: serial[1], ...(serial[2] ? { registration: serial[2] } : {}) };
      party.marks.push(mark);
      continue;
    }

    const appStatus = /^Application Status:\s*(.+)$/.exec(line)?.[1];
    if (appStatus && mark) {
      mark.status = appStatus;
      continue;
    }
    const words = /^Mark:\s*(.+)$/.exec(line)?.[1];
    if (words && mark) mark.words = words;
  }

  return {
    number,
    kind,
    filed: isoDate(/Filing Date:\s*(\S+)/.exec(headLine)?.[1] ?? ""),
    status,
    statusDate: isoDate(/Status Date:\s*(\S+)/.exec(statusLine)?.[1] ?? ""),
    parties: parties.filter((p) => p.name),
    // Oldest first, the order a reader follows a file in.
    docket: docket.sort((a, b) => a.number - b.number),
  };
}

/**
 * TTABVUE ANSWERS A NUMBER IT DOES NOT HOLD WITH THE SAME PAGE, EMPTIED. The
 * header still reads `Number: 91999999` with a blank filing date, no parties
 * and no docket — so "the header parsed" is not "the proceeding exists".
 */
export const isEmptyBoardCase = (c: BoardCase): boolean =>
  !c.filed && c.parties.length === 0 && c.docket.length === 0;

/* ---------- what the page says ---------- */

const namesOf = (c: BoardCase, role: BoardParty["role"]) =>
  c.parties.filter((p) => p.role === role).map((p) => p.name);

/** "A", "A and B", "A, B and 2 others". */
export function listNames(names: string[]): string {
  const unique = [...new Set(names)];
  if (unique.length <= 2) return unique.join(" and ");
  return `${unique.slice(0, 2).join(", ")} and ${unique.length - 2} other${unique.length > 3 ? "s" : ""}`;
}

/** The marks the defendant holds — what an opposition or cancellation is ABOUT. */
export const marksInIssue = (c: BoardCase): BoardMark[] =>
  c.parties.filter((p) => p.role === "defendant").flatMap((p) => p.marks);

/**
 * `Maplebear Inc. v. InQuest LLC` — the Board's own caption order, plaintiff
 * first. Without both names the number stands alone rather than half a caption.
 */
export function boardCaption(c: BoardCase): string | undefined {
  const plaintiff = namesOf(c, "plaintiff");
  const defendant = namesOf(c, "defendant");
  if (!plaintiff.length || !defendant.length) return undefined;
  return `${listNames(plaintiff)} v. ${listNames(defendant)}`;
}

const KIND_WORD: Record<BoardCaseKind, string> = {
  opposition: "Opposition",
  cancellation: "Cancellation",
};

/**
 * `Maplebear Inc. v. InQuest LLC — Trademark Opposition No. 91304933 (INSTAPROMPT)`.
 * The caption and the number are the two ways anybody searches for one.
 */
export function boardTitle(c: BoardCase): string {
  const caption = boardCaption(c);
  const words = [...new Set(marksInIssue(c).flatMap((m) => m.words ?? []))];
  const subject = words.length ? ` (${listNames(words)})` : "";
  const label = `Trademark ${KIND_WORD[c.kind]} No. ${c.number}${subject}`;
  return caption ? `${caption} — ${label}` : label;
}

/**
 * One sentence of what the Board records. Filed by, filed against, the marks,
 * the status — and never who is right, who will win, or why anybody filed.
 */
export function boardDescription(c: BoardCase, formatDate: (iso: string) => string): string {
  const plaintiff = listNames(namesOf(c, "plaintiff"));
  const defendant = listNames(namesOf(c, "defendant"));
  const words = listNames([...new Set(marksInIssue(c).flatMap((m) => m.words ?? []))]);
  const verb = c.kind === "opposition" ? "opposes registration of" : "seeks cancellation of";
  const filed = c.filed ? ` Filed ${formatDate(c.filed)}.` : "";
  const status = c.status ? ` The Board lists it as ${c.status.toLowerCase()}.` : "";

  if (plaintiff && words) {
    return `${KIND_WORD[c.kind]} ${c.number} before the US Trademark Trial and Appeal Board: ${plaintiff} ${verb} ${words}${
      defendant ? `, whose owner of record is ${defendant}` : ""
    }.${filed}${status}`;
  }
  return `${KIND_WORD[c.kind]} ${c.number} before the US Trademark Trial and Appeal Board.${filed}${status}`;
}

/** Whether the Board still has it open. Its own word, never inferred from dates. */
export const boardPending = (c: BoardCase): boolean | undefined =>
  c.status ? /pending/i.test(c.status) && !/terminated/i.test(c.status) : undefined;

/** A caption as a URL segment: `maplebear-inc-v-inquest-llc`. */
export function caseSlug(caption: string | undefined): string {
  if (!caption) return "";
  return caption
    .toLowerCase()
    .replace(/\bv\.\s/g, "v ")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

export const boardCasePath = (c: Pick<BoardCase, "number"> & Partial<BoardCase>): string => {
  const slug = c.parties ? caseSlug(boardCaption(c as BoardCase)) : "";
  return slug ? `/case/ttab/${c.number}/${slug}` : `/case/ttab/${c.number}`;
};

/** The caveat every Board page carries. Never empty. */
export const BOARD_LIMITS = [
  "These are filings and the Board's own docket entries, not outcomes on the merits. A proceeding being filed says nothing about whether it will succeed.",
  "Party names are as the Board records them; a recorded party is not a finding about who owns a right.",
];
