/**
 * WHAT THE BOARD WAS ASKED ABOUT THIS MARK.
 *
 * A record page said what the register RECORDS and nothing about what was
 * CONTESTED. Serial 86323403 is Maplebear's INSTACART registration, and the
 * Trademark Trial and Appeal Board holds ten proceedings touching it: Instagram
 * LLC and INSTAMART IP LLC took extensions of time to oppose it in 2015, and
 * Maplebear has since pleaded it as the ground for eight oppositions and a
 * cancellation against INSTAMART, DISTACART, INSTASHIP, INSTADELIVERY and
 * others. Every one of those is a public record with a number, a date and two
 * named parties, and Bird showed none of it.
 *
 * It is the most decision-relevant thing the register holds about a name after
 * the status itself. "This mark is registered" and "this mark is registered and
 * its owner has attacked nine neighbours with it" are different answers to
 * "is this name safe to use", and only the second one tells you what kind of
 * owner you would be standing next to.
 *
 * WHICH SIDE A MARK IS ON IS THE WHOLE FACT, AND THE TWO ARE OPPOSITES.
 * `propno` matches a serial as a property of EITHER party, so the same query
 * returns "this mark was attacked" and "this mark was the weapon" in one list.
 * Reporting them as one number would say INSTACART "has ten oppositions", which
 * reads as a mark in trouble when nine of the ten are its owner on the attack.
 * `ProceedingSide` is that split and nothing here ever merges it.
 *
 * IT IS THE REGISTER'S OWN SYSTEM, RETRIEVED BY A SERIAL BIRD ALREADY CITES.
 * TTABVUE is USPTO's, it is server-rendered, and it takes no credential —
 * probed live, the same keyless surface a mark's drawing and its status view
 * come from. Nothing here reads prose: it takes a proceeding number, a type
 * code, a date and party names out of a three-column table, which is the same
 * bargain § What the file says was asked already strikes against the same
 * authority. The page is fetched, parsed and dropped.
 *
 * NOTHING HERE SAYS WHO WON, OR WHO SHOULD HAVE. Whether a mark was confusingly
 * similar is a multi-factor legal test on evidence Bird does not hold, and
 * § Out of scope forbids it as it forbids a registrability opinion. What is
 * stated is that a proceeding of a named kind exists, when it was filed, who
 * the register records on each side, and whether the Board still has it open.
 *
 * This module is PURE — the query, the parse, the vocabulary and the sentences.
 * `ttab.server.ts` makes the requests.
 */

import { normalizeOwnerName } from "../normalize";

/**
 * The Board's own type codes, taken off its own links.
 *
 * They arrive as `pty=` on the proceeding link in every row, so there is
 * nothing to derive and nothing to guess. THE ALTERNATIVE WAS RECONSTRUCTION
 * AND IT WOULD HAVE BEEN WRONG: a proceeding number carries its kind in a
 * two-digit prefix (91 opposition, 92 cancellation), and TSDR's own prosecution
 * table prints that number TRUNCATED TO ITS LAST SIX DIGITS — `304933` for
 * proceeding `91304933` — so the prefix is exactly the part it drops. Bird
 * would have had to put it back from the row's wording, and the wording is
 * worse than useless: measured on serial 97870704, USPTO writes the event as
 * `OPPOSITION INSTITUTED NO. 999999`, a placeholder, beside the real number in
 * the next column.
 */
export type ProceedingType = "opposition" | "cancellation" | "extension" | "other";

const TYPES: Record<string, ProceedingType> = {
  OPP: "opposition",
  CAN: "cancellation",
  EXT: "extension",
};

/**
 * What each kind IS, in a reader's terms rather than the Board's.
 *
 * An EXTENSION is the one worth naming carefully. It is not an opposition: it
 * is somebody reserving the right to file one, and most are never followed by a
 * complaint. Printing it as an opposition would report a threat that was never
 * made — and printing it as nothing would drop the only Board record INSTACART
 * itself has ever been on the receiving end of.
 */
export const TYPE_LABEL: Record<ProceedingType, string> = {
  opposition: "Opposition",
  cancellation: "Cancellation",
  extension: "Extension of time to oppose",
  other: "Board proceeding",
};

/**
 * WHAT THE OTHER PARTY DID, IN TWO WORDS, ON EVERY ROW.
 *
 * The rows carried a bare party name and nothing else, so "BobWeiss" and
 * "Stupid Cancer, Inc." rendered identically — and one of those attacked
 * INSTAGRAM while the other was attacked BY it. The only thing separating them
 * was the group heading, which scrolls away: on a mark with 24 proceedings in
 * one group and 1 in the other, a reader who has scrolled ten rows has no way
 * left to tell offence from defence.
 *
 * The preposition IS the distinction, and it is per-row information rather
 * than the heading repeated: the party changes every row, and their role is
 * what makes the name mean anything. It holds for every type without a table —
 * on the defendant side the other party is whoever came at this mark, and on
 * the plaintiff side it is whoever this mark was pointed at.
 */
export const partyRole = (side: ProceedingSide): string =>
  side === "defendant" ? "Filed by" : "Filed against";

/**
 * Which side of the proceeding this mark is on.
 *
 * `defendant` is the mark under attack — it was opposed, or a cancellation was
 * petitioned against it. `plaintiff` is the mark used as the GROUND for
 * attacking somebody else. A mark can be neither, when the serial matched a
 * proceeding it is not actually a property of, and `unclear` is what that gets:
 * see `readProceedings`.
 */
export type ProceedingSide = "defendant" | "plaintiff" | "unclear";

/**
 * ONE SIDE OF A PROCEEDING, WHICH IS A LIST OF PARTIES AND NOT A PARTY.
 *
 * This was a single `name` string and it printed "Instagram LLC INSTAMART IP
 * LLC" as one company — the two plaintiffs who took an extension of time to
 * oppose INSTACART in 2015, run together with no separator, on the one Board
 * record INSTACART has ever been on the receiving end of. Worse than ugly: the
 * name is handed to entity resolution as a search, so Bird would have gone
 * looking for a company that does not exist.
 *
 * TTABVUE puts each party in its own anchor with its name in `pnam=`, so the
 * split needs no heuristic about where one company's name ends.
 */
export interface TtabSide {
  /** Each party as TTABVUE records it. Never normalized for display. */
  names: string[];
  /** The serials this side pleaded or is defending, as printed. */
  serials: string[];
}

export interface TtabProceeding {
  /** The full Board number, e.g. `91304933`. */
  number: string;
  type: ProceedingType;
  /** `YYYY-MM-DD`, converted from TTABVUE's `MM/DD/YYYY`. */
  filedOn: string | undefined;
  side: ProceedingSide;
  defendant: TtabSide | undefined;
  plaintiff: TtabSide | undefined;
  /**
   * Whether the Board still has it open.
   *
   * `undefined` is a real value and means the pending set was not read — never
   * "terminated". § Live sources rule 6 on a panel where the difference decides
   * whether somebody thinks a fight is over.
   */
  pending: boolean | undefined;
}

export interface TtabReading {
  proceedings: TtabProceeding[];
  /** This mark attacked, by side. Counted here so no screen counts them. */
  asDefendant: number;
  asPlaintiff: number;
  /** Of `asDefendant`, how many are oppositions or cancellations rather than
   * mere extensions of time. The number a reader actually reacts to. */
  contested: number;
  pendingKnown: boolean;
}

export type TtabResult =
  | ({ outcome: "found" } & TtabReading)
  /** TTABVUE answered and holds no proceeding for this serial. */
  | { outcome: "absent" }
  /** The request did not complete. Never printed as "no proceedings". */
  | { outcome: "unavailable" };

/** TTABVUE's own search, by property number. `qt=adv` and a status are both
 * required — without them the same URL renders the empty form. */
export const searchUrl = (serial: string, status: "All" | "Pending"): string =>
  "https://ttabvue.uspto.gov/ttabvue/v?qt=adv" +
  `&procstatus=${status}` +
  "&pno=&qs=" +
  `&propno=${encodeURIComponent(serial.replace(/\D/g, ""))}`;

/**
 * AN EMPTY RESULT IS TTABVUE'S SEARCH FORM, WHICH IS THE TRAP ON THIS SOURCE.
 *
 * A serial with no proceedings does not answer "no results found" — it answers
 * `200` carrying the search page again, with no table and no wording admitting
 * it searched. So absence of a results table cannot mean "none" on its own: a
 * redirect, a maintenance page or a proxy notice would look identical, and
 * telling somebody their mark has never been opposed because a request went
 * somewhere unexpected is § Live sources rule 6 broken in the most damaging
 * place on the panel.
 *
 * The page is therefore FINGERPRINTED first. Only a page that is recognisably
 * TTABVUE's may be read as an answer at all; anything else is unavailable.
 */
export const isTtabvuePage = (html: string): boolean => /TTABVUE/i.test(html);

const RESULTS_MARKER = "Number of results";

export const stripTags = (html: string): string =>
  html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");

export const tidy = (text: string): string =>
  text
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");

/** TTABVUE prints `MM/DD/YYYY`; everything downstream compares ISO strings. */
export const isoDate = (text: string): string | undefined => {
  const m = /(\d{2})\/(\d{2})\/(\d{4})/.exec(text);
  if (!m?.[1] || !m[2] || !m[3]) return undefined;
  return `${m[3]}-${m[1]}-${m[2]}`;
};

/**
 * A side is a list of party links followed by that side's properties.
 *
 * THE NAMES COME OFF `pnam=`, NOT OUT OF THE TEXT. TTABVUE wraps each party in
 * its own anchor whose query carries the party's name as the register spells
 * it, so two co-plaintiffs are two anchors and there is no heuristic needed
 * about where one company's name ends and the next begins. Slicing the cell's
 * text at the first `Mark:` — which is what this did — produced the single
 * string "Instagram LLC INSTAMART IP LLC".
 *
 * A side with no property at all is real and common: Instagram LLC and
 * INSTAMART IP LLC took their extension against INSTACART pleading nothing. An
 * empty serial list is not a parse failure.
 */
const readSide = (cell: string): TtabSide | undefined => {
  const names = [...cell.matchAll(/<a[^>]*href="[^"]*[?&]pnam=([^"&]*)"[^>]*>/g)]
    .map((m) => {
      try {
        return decodeURIComponent((m[1] ?? "").replace(/\+/g, " "))
          .replace(/\s+/g, " ")
          .trim();
      } catch {
        // A malformed escape is the register's, not a reason to lose the row.
        return "";
      }
    })
    .filter(Boolean);

  const text = tidy(stripTags(cell));
  const serials = [...text.matchAll(/S#:\s*(\d{7,8})/g)].flatMap((m) => m[1] ?? []);

  if (!names.length && !serials.length) return undefined;
  return { names: [...new Set(names)], serials };
};

/**
 * TTABVUE'S OWN COUNT, WHICH IS A TRUE DENOMINATOR.
 *
 * It prints "Number of results:" and the figure in separate spans, so it is
 * read out of the markup rather than matched as a phrase. Bird has this on
 * almost no source — Markbase saturates at exactly 1000 — so where a register
 * states how many exist, that is a fact rather than an inference, and a parse
 * that returns a different number of rows is a parse that lost some.
 */
export function statedTotal(html: string): number | undefined {
  const m = /Number of results:\s*<\/span>\s*<span[^>]*>\s*(\d+)/i.exec(html);
  return m?.[1] === undefined ? undefined : Number(m[1]);
}

/**
 * Every proceeding row on a TTABVUE result page.
 *
 * The rows are three sibling `p1`/`p2` cells: the number and date, the
 * defendant, the plaintiff. Matched as a triple rather than cell by cell,
 * because TTABVUE nests layout tables inside each cell and a flat scan for
 * `<td class="p1">` would walk into them.
 */
export function parseProceedings(html: string): Array<Omit<TtabProceeding, "side" | "pending">> {
  const at = html.indexOf(RESULTS_MARKER);
  if (at === -1) return [];

  const body = html.slice(at);
  const triples = [
    ...body.matchAll(
      /<td class="p[12]"[^>]*>([\s\S]*?)<\/td>\s*<td class="p[12]"[^>]*>([\s\S]*?)<\/td>\s*<td class="p[12]"[^>]*>([\s\S]*?)<\/td>/g,
    ),
  ];

  const out: Array<Omit<TtabProceeding, "side" | "pending">> = [];
  for (const match of triples) {
    const head = match[1] ?? "";
    const link = /pno=(\d+)&(?:amp;)?pty=([A-Z]+)/.exec(head);
    const number = link?.[1];
    if (!number) continue;
    out.push({
      number,
      type: TYPES[link?.[2] ?? ""] ?? "other",
      filedOn: isoDate(stripTags(head)),
      defendant: readSide(match[2] ?? ""),
      plaintiff: readSide(match[3] ?? ""),
    });
  }
  return out;
}

/**
 * Whether TTABVUE answered at all.
 *
 * Separated from the parse because the two failures are different: a page that
 * is TTABVUE's with no table is a real "none", and a page that is not TTABVUE's
 * is a request that went astray.
 */
export const answered = (html: string): boolean => isTtabvuePage(html);

/**
 * Which side this serial is on, decided by the register's own property lists.
 *
 * NOT BY POSITION, AND NOT BY THE OWNER'S NAME. Comparing owner strings would
 * put "Maplebear Inc." and "Maplebear, Inc. dba Instacart" on opposite sides of
 * their own proceeding — TTABVUE prints both spellings, in the same result set,
 * for the same company. The serial is exact and is the thing that was searched
 * for.
 *
 * A serial on NEITHER list is `unclear` rather than assigned. TTABVUE's
 * `propno` is its own index, so a row can come back whose printed properties do
 * not include the number searched; guessing a side there would state the one
 * fact this panel exists for on no evidence.
 */
export const sideOf = (proceeding: Omit<TtabProceeding, "side" | "pending">, serial: string) => {
  const clean = serial.replace(/\D/g, "");
  if (proceeding.defendant?.serials.includes(clean)) return "defendant" as const;
  if (proceeding.plaintiff?.serials.includes(clean)) return "plaintiff" as const;
  return "unclear" as const;
};

/**
 * Assemble the reading.
 *
 * `pendingNumbers` is the set TTABVUE returned under `procstatus=Pending`, or
 * `undefined` when that second request was not made or did not complete — in
 * which case every proceeding's `pending` stays `undefined` and the panel says
 * so, rather than every one of them reading as closed.
 */
export function readProceedings(
  rows: Array<Omit<TtabProceeding, "side" | "pending">>,
  serial: string,
  pendingNumbers: Set<string> | undefined,
): TtabReading {
  const proceedings = rows.map((row) => ({
    ...row,
    side: sideOf(row, serial),
    pending: pendingNumbers ? pendingNumbers.has(row.number) : undefined,
  }));

  const asDefendant = proceedings.filter((p) => p.side === "defendant").length;
  return {
    proceedings,
    asDefendant,
    asPlaintiff: proceedings.filter((p) => p.side === "plaintiff").length,
    contested: proceedings.filter(
      (p) => p.side === "defendant" && (p.type === "opposition" || p.type === "cancellation"),
    ).length,
    pendingKnown: pendingNumbers !== undefined,
  };
}

const plural = (n: number, one: string, many: string) => `${String(n)} ${n === 1 ? one : many}`;

/**
 * De-duplicate party names on the normalized key, keeping the FIRST spelling.
 *
 * The rule `citedHolders`, `collapseRepeatedName` and the landscape's `owners`
 * map all already follow, and for the reason this source makes unmissable:
 * TTABVUE prints "Maplebear Inc." and "Maplebear, Inc. dba Instacart" for one
 * company inside a single result set, so printing both would make one party
 * look like two.
 */
const collapse = (names: string[]): string[] => {
  const seen = new Map<string, string>();
  for (const name of names) {
    const key = normalizeOwnerName(name);
    if (key && !seen.has(key)) seen.set(key, name);
  }
  return [...seen.values()];
};

/**
 * WHO HOLDS THIS MARK, AND IT IS NOT AN INFERENCE.
 *
 * Every row on this mark's OWN side is this mark's owner by construction —
 * they either pleaded this serial or are defending it — so WHICH company it is
 * was never in question and only the SPELLING is. An earlier version required
 * every row to agree and therefore named nobody at all, which was the wrong
 * kind of caution: it returned nothing for Maplebear because one row of ten
 * says "dba Instacart", and a reader was left with "this mark's owner" on a
 * panel whose whole subject is who came at whom.
 *
 * The commonest spelling wins, ties to the first recorded — `visibleAliases`'
 * rule and invariant 5's. Undefined only when the Board published no name on
 * this mark's side at all, and the sentence then falls back to the plain noun.
 */
export function ownerName(reading: TtabReading): string | undefined {
  const counts = new Map<string, { name: string; n: number }>();
  for (const p of reading.proceedings) {
    const mine =
      p.side === "plaintiff" ? p.plaintiff : p.side === "defendant" ? p.defendant : undefined;
    const name = mine?.names[0];
    if (!name) continue;
    const key = normalizeOwnerName(name);
    if (!key) continue;
    const at = counts.get(key);
    if (at) at.n += 1;
    else counts.set(key, { name, n: 1 });
  }
  let best: { name: string; n: number } | undefined;
  for (const entry of counts.values()) if (!best || entry.n > best.n) best = entry;
  return best?.name;
}

/**
 * Who came AT this mark on the rows matching `want`, collapsed to one name a
 * company. Only defendant-side rows have an attacker, which is what makes this
 * safe: on those rows the OTHER side is by construction not this mark's owner.
 */
const otherNames = (reading: TtabReading, want: (p: TtabProceeding) => boolean): string[] =>
  collapse(
    reading.proceedings
      .filter((p) => p.side === "defendant" && want(p))
      .flatMap((p) => p.plaintiff?.names ?? []),
  );

const attacking = (p: TtabProceeding) => p.type === "opposition" || p.type === "cancellation";

/**
 * A readable list, because a sentence cannot hold twenty companies.
 *
 * Two names are printed in full; past that it names two and counts the rest,
 * so nothing is silently dropped and the rows below still hold every one.
 */
const listNames = (names: string[], max = 2): string | undefined => {
  if (names.length === 0) return undefined;
  if (names.length === 1) return names[0];
  if (names.length <= max)
    return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]!}`;
  return `${names.slice(0, max).join(", ")} and ${plural(names.length - max, "other", "others")}`;
};

/**
 * The lead sentence, and it is the answer somebody opened this panel for.
 *
 * TWO CLAUSES BECAUSE THERE ARE TWO FACTS, and they are stated in the order a
 * reader cares about: what happened TO this mark first, what its owner did with
 * it second.
 *
 * It describes and never advises. "This mark was opposed once" is a public
 * record; "you should expect to be opposed" is a prediction on evidence Bird
 * does not hold.
 */
export function describeProceedings(reading: TtabReading): string {
  const parts: string[] = [];

  /*
    THE DIRECTION IS THE WHOLE FACT, SO EVERY CLAUSE NAMES ITS SUBJECT.

    This read "This mark drew 1 extension of time to oppose before the Board.
    Its owner pleaded it in 9 proceedings against other marks." — the
    register's own phrasing, and shown it, a reader took it to mean the
    OPPOSITE: that the mark had been opposed nine times. "Drew", "pleaded" and
    "proceedings" are all Board vocabulary, and the one sentence a reader takes
    the direction from is the last place to use it.

    AND IT NAMES BOTH SIDES, WHICH REVERSES A REFUSAL HELD HERE. The clauses
    said "other owner" and "this mark's owner", on the argument that TTABVUE
    prints one company two ways in a single result set and picking a spelling
    is a heuristic. That confused two questions. WHICH company is not in doubt
    on either side — every row on this mark's own side is its owner by
    construction, and on a defendant-side row the other party is by
    construction not — so only the SPELLING was ever a choice, and this
    codebase settles a spelling the same way everywhere: the normalized key,
    first recorded wins. What the refusal actually cost was the answer: shown
    "1 other owner asked for extra time to object to it", a reader still had to
    open the rows to learn it was Instagram.

    A CHALLENGE AND A REQUEST FOR MORE TIME ARE NOT THE SAME EVENT, and this is
    where a reader takes that difference from too. An extension of time to
    oppose is somebody reserving the right to object, and most are never
    followed by a complaint — INSTACART's single defendant-side row is one, so
    counting it as an objection would report a challenge that was never made.

    THE INCOMING CLAUSES NAME PARTIES AND CARRY NO COUNT, because a party and a
    row count are different numbers: two companies took ONE extension together
    against INSTACART, and any figure printed beside their names would disagree
    with one of them. The group headings and the rows below carry the counts.
    The outgoing clause is the other way round — twenty-four names would be
    noise where the figure is the fact — so it counts and does not list.
  */
  const challengers = listNames(otherNames(reading, attacking));
  parts.push(
    reading.contested === 0
      ? "Nobody has challenged this mark."
      : `${challengers ?? plural(reading.contested, "other owner", "other owners")} challenged this mark.`,
  );

  const watching = reading.asDefendant - reading.contested;
  if (watching > 0) {
    const waiting = listNames(otherNames(reading, (p) => !attacking(p)));
    parts.push(
      `${waiting ?? plural(watching, "other owner", "other owners")} asked for extra time to object to it.`,
    );
  }

  if (reading.asPlaintiff > 0) {
    parts.push(
      `${ownerName(reading) ?? "This mark's owner"} used it to challenge ${plural(reading.asPlaintiff, "other mark", "other marks")}.`,
    );
  }

  return parts.join(" ");
}

/**
 * The caveat, which is never empty — `PortfolioReading`'s rule, arriving here.
 *
 * A panel listing Board proceedings is one somebody is weighing a real decision
 * on, and every line of it is a filing rather than an outcome. Saying so is
 * what keeps "opposed" from reading as "beaten".
 */
export function limitsOf(reading: TtabReading): string[] {
  const limits = [
    "These are filings, not outcomes. The Board's decision on a proceeding is not read here.",
  ];
  if (!reading.pendingKnown) {
    limits.push("Whether each proceeding is still open was not checked.");
  }
  if (reading.proceedings.some((p) => p.side === "unclear")) {
    limits.push(
      "A proceeding whose published properties do not name this serial is listed without a side.",
    );
  }
  return limits;
}
