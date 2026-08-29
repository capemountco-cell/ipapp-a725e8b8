/**
 * Asserted over LIVE CAPTURES of TTABVUE, per § Test fixtures.
 *
 * `ttabvue-86323403-all.html` is Maplebear's INSTACART registration — ten
 * proceedings across all three of the Board's types, with this mark on BOTH
 * sides of the list, which is the whole reason `sideOf` exists.
 * `-pending.html` is the same serial under `procstatus=Pending`, so the
 * open/closed split is real rather than written to satisfy the assertion. And
 * `-97268901-none.html` is the empty case, which matters most: TTABVUE answers
 * it with its own search form and no wording admitting it searched.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  answered,
  describeProceedings,
  limitsOf,
  ownerName,
  parseProceedings,
  readProceedings,
  searchUrl,
  sideOf,
  statedTotal,
} from "./ttab";

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = (name: string) =>
  readFileSync(path.join(here, "__fixtures__", `${name}.html`), "utf8");

const ALL = fixture("ttabvue-86323403-all");
const PENDING = fixture("ttabvue-86323403-pending");
const NONE = fixture("ttabvue-97268901-none");

const INSTACART = "86323403";

const readingFor = (html: string, serial: string, pendingHtml?: string) =>
  readProceedings(
    parseProceedings(html),
    serial,
    pendingHtml ? new Set(parseProceedings(pendingHtml).map((p) => p.number)) : undefined,
  );

describe("the TTABVUE query", () => {
  it("sends the two parameters without which the same URL renders the form", () => {
    // Probed live: `v?propno=86323403` alone answers 200 carrying the search
    // page. `qt=adv` and a `procstatus` are both required.
    const url = searchUrl(INSTACART, "All");
    expect(url).toContain("qt=adv");
    expect(url).toContain("procstatus=All");
    expect(url).toContain("propno=86323403");
  });

  it("searches by property number, never by free text", () => {
    // `qs=` is TTABVUE's "document contains all words" search and would match a
    // serial appearing anywhere in a record — a party's registration number,
    // another proceeding's property. `propno` is its own index.
    expect(searchUrl(INSTACART, "All")).toMatch(/[?&]qs=(&|$)/);
  });

  it("strips punctuation out of a serial before asking", () => {
    expect(searchUrl("86-323,403", "Pending")).toContain("propno=86323403");
  });
});

describe("reading a real result page", () => {
  it("finds every proceeding TTABVUE itself says it returned", () => {
    // Reconciled against the REGISTER'S own stated total, not against a number
    // written into this test — which is what makes it a check on the parser
    // rather than a restatement of it.
    expect(statedTotal(ALL)).toBe(10);
    expect(parseProceedings(ALL)).toHaveLength(statedTotal(ALL) ?? -1);
  });

  it("takes the full proceeding number and the type off the Board's own link", () => {
    const rows = parseProceedings(ALL);
    const opposition = rows.find((r) => r.number === "91304933");

    expect(opposition?.type).toBe("opposition");
    // Eight digits, not the six TSDR's own prosecution table truncates to.
    expect(opposition?.number).toHaveLength(8);
    for (const row of rows) expect(row.number).toMatch(/^\d{6,8}$/);
  });

  it("reads all three of the Board's types out of one page", () => {
    const kinds = new Set(parseProceedings(ALL).map((r) => r.type));
    expect(kinds).toContain("opposition");
    expect(kinds).toContain("cancellation");
    expect(kinds).toContain("extension");
  });

  it("converts the filing date to an ISO string", () => {
    // TTABVUE prints MM/DD/YYYY; everything downstream compares ISO strings,
    // which sort lexically exactly as they sort chronologically.
    const row = parseProceedings(ALL).find((r) => r.number === "91304933");
    expect(row?.filedOn).toBe("2026-02-04");
  });

  it("names both parties and the serials each one pleaded", () => {
    const row = parseProceedings(ALL).find((r) => r.number === "91283911");
    expect(row?.defendant?.names).toEqual(["Distacart Inc."]);
    expect(row?.defendant?.serials).toContain("97100350");
    expect(row?.plaintiff?.names.join(" ")).toContain("Maplebear");
    expect(row?.plaintiff?.serials).toContain(INSTACART);
  });

  it("keeps a side that pleaded no property at all", () => {
    // Instagram LLC and INSTAMART IP LLC took an extension of time to oppose
    // INSTACART in 2015 pleading nothing. An empty serial list is a real shape,
    // not a parse failure, and dropping the row would delete the only Board
    // record INSTACART has ever been on the receiving end of.
    const row = parseProceedings(ALL).find((r) => r.type === "extension");
    expect(row?.plaintiff?.serials).toHaveLength(0);
  });

  it("SPLITS CO-PARTIES rather than running them into one company", () => {
    /*
     * That same extension has TWO plaintiffs, and slicing the cell's text at
     * the first `Mark:` returned the single string "Instagram LLC INSTAMART IP
     * LLC" — a company that does not exist, printed on a record page and
     * handed to entity resolution as a search. TTABVUE puts each party in its
     * own anchor with the name in `pnam=`.
     */
    const row = parseProceedings(ALL).find((r) => r.type === "extension");
    expect(row?.plaintiff?.names).toEqual(["Instagram LLC", "INSTAMART IP LLC"]);
  });
});

describe("which side the mark is on", () => {
  /*
   * THE TWO SIDES ARE OPPOSITE FACTS AND ONE QUERY RETURNS BOTH. Reporting
   * them as one number would say INSTACART "has ten oppositions" — a mark in
   * trouble — when nine of the ten are its owner on the attack.
   */
  it("splits one result set into attacked and attacking", () => {
    const reading = readingFor(ALL, INSTACART);

    expect(reading.asDefendant).toBe(1);
    expect(reading.asPlaintiff).toBe(9);
    expect(reading.asDefendant + reading.asPlaintiff).toBe(reading.proceedings.length);
  });

  it("counts a mere extension of time apart from a real contest", () => {
    // INSTACART's one defendant-side record is an extension, so nothing was
    // ever actually filed against it. Folding the two together would report a
    // threat that was never made.
    const reading = readingFor(ALL, INSTACART);
    expect(reading.contested).toBe(0);
  });

  it("decides the side on the serial, never on the owner's name", () => {
    // TTABVUE prints "Maplebear Inc." and "Maplebear, Inc. dba Instacart" in
    // the same result set for the same company, so comparing owner strings
    // would put one company on both sides of its own proceeding.
    const rows = parseProceedings(ALL);
    const cancellation = rows.find((r) => r.number === "92059874");
    expect(cancellation?.plaintiff?.names.join(" ")).toContain("dba Instacart");
    expect(sideOf(cancellation!, INSTACART)).toBe("plaintiff");

    const opposition = rows.find((r) => r.number === "91287342");
    expect(opposition?.plaintiff?.names).toEqual(["Maplebear Inc."]);
    expect(sideOf(opposition!, INSTACART)).toBe("plaintiff");
  });

  it("refuses a side rather than guessing one", () => {
    const rows = parseProceedings(ALL);
    // A serial that is on neither party's property list gets no side at all.
    expect(sideOf(rows[0]!, "99999999")).toBe("unclear");
  });
});

describe("whether a proceeding is still open", () => {
  it("marks exactly the ones the Board still has pending", () => {
    expect(statedTotal(PENDING)).toBe(3);
    expect(parseProceedings(PENDING)).toHaveLength(statedTotal(PENDING) ?? -1);
    const reading = readingFor(ALL, INSTACART, PENDING);

    expect(reading.pendingKnown).toBe(true);
    expect(reading.proceedings.filter((p) => p.pending === true)).toHaveLength(3);
    expect(reading.proceedings.filter((p) => p.pending === false)).toHaveLength(7);
  });

  it("leaves it UNDETERMINED when the pending set was not read", () => {
    // § Live sources rule 6 where getting it wrong tells somebody a live fight
    // is over. `undefined` is a real value; `false` would be a claim.
    const reading = readingFor(ALL, INSTACART);
    expect(reading.pendingKnown).toBe(false);
    for (const p of reading.proceedings) expect(p.pending).toBeUndefined();
    expect(limitsOf(reading).join(" ")).toContain("still open was not checked");
  });
});

describe("an empty answer", () => {
  /*
   * TTABVUE ANSWERS "NONE" WITH ITS OWN SEARCH FORM. There is no "no results
   * found" wording anywhere on it, so absence of a table cannot mean "none"
   * without first establishing that TTABVUE is what answered.
   */
  it("is a real page with no results table", () => {
    expect(answered(NONE)).toBe(true);
    expect(statedTotal(NONE)).toBeUndefined();
    expect(parseProceedings(NONE)).toHaveLength(0);
  });

  it("is distinguishable from a response that is not TTABVUE's", () => {
    expect(answered("<html><body>502 Bad Gateway</body></html>")).toBe(false);
    expect(answered("")).toBe(false);
  });
});

describe("what the panel says", () => {
  it("NAMES THE SUBJECT OF EVERY CLAUSE, because the direction is the fact", () => {
    /*
     * This read "This mark drew 1 extension of time to oppose before the
     * Board. Its owner pleaded it in 9 proceedings against other marks" —
     * Board vocabulary throughout — and shown it, a reader took it to mean the
     * OPPOSITE: that the mark had been opposed nine times. Asserted as facts
     * rather than as phrases, because the copy has to be free to improve.
     */
    const line = describeProceedings(readingFor(ALL, INSTACART, PENDING));

    // What came AT this mark, and a request for time is not a challenge.
    expect(line).toContain("Nobody has challenged this mark");
    expect(line).toContain("asked for extra time");
    expect(line).toContain("9 other marks");
    // The incoming clause is read first.
    expect(line.indexOf("challenged this mark")).toBeLessThan(line.indexOf("used it to challenge"));
  });

  it("NAMES BOTH SIDES, which is what a reader opened the panel to learn", () => {
    /*
     * "1 other owner asked for extra time to object to it. This mark's owner
     * used it to challenge 9 other marks." was every fact and no answer: shown
     * it, a reader still had to open the rows to find out that the owner
     * asking for time was INSTAGRAM. Neither company was ever in doubt — a row
     * on this mark's own side IS its owner, and on a defendant-side row the
     * other party by construction is not.
     */
    const line = describeProceedings(readingFor(ALL, INSTACART, PENDING));

    expect(line).toContain("Instagram LLC");
    expect(line).toContain("INSTAMART IP LLC");
    expect(line).toContain("Maplebear Inc.");
  });

  it("prints one spelling of a company the Board spells two ways", () => {
    // TTABVUE prints "Maplebear Inc." and "Maplebear, Inc. dba Instacart" in a
    // single result set. Only the SPELLING was ever a choice, and it is settled
    // the way invariant 5 settles every other one: the normalized key, with the
    // commonest spelling kept.
    const reading = readingFor(ALL, INSTACART, PENDING);

    expect(ownerName(reading)).toBe("Maplebear Inc.");
    expect(describeProceedings(reading)).not.toContain("dba Instacart");
  });

  it("falls back to the plain noun when the Board published no name", () => {
    // § Live sources rule 6 in a sentence: an absent name is not a licence to
    // invent one, and the clause still has to say which side it is about.
    const rows = parseProceedings(ALL).map((row) => ({
      ...row,
      // The serials stay, so the SIDE is still decided; only the names go.
      plaintiff: row.plaintiff ? { ...row.plaintiff, names: [] } : undefined,
      defendant: row.defendant ? { ...row.defendant, names: [] } : undefined,
    }));
    const line = describeProceedings(readProceedings(rows, INSTACART, undefined));

    expect(line).toContain("1 other owner asked for extra time");
    expect(line).toContain("This mark's owner used it to challenge 9 other marks");
  });

  it("says plainly when nothing was filed against the mark", () => {
    const reading = readProceedings(parseProceedings(ALL), "99999999", undefined);
    expect(describeProceedings(reading)).toBe("Nobody has challenged this mark.");
  });

  it("never advises, predicts or judges an outcome", () => {
    for (const reading of [
      readingFor(ALL, INSTACART, PENDING),
      readingFor(ALL, INSTACART),
      readProceedings(parseProceedings(ALL), "99999999", undefined),
    ]) {
      const prose = [describeProceedings(reading), ...limitsOf(reading)].join(" ").toLowerCase();
      for (const banned of [
        "you should",
        "we recommend",
        "advise",
        "likely to",
        "risk",
        "strong",
        "weak",
        "won",
        "lost",
        "infring",
        "confusing",
      ]) {
        expect(prose, `"${banned}" is a conclusion Bird does not hold evidence for`).not.toContain(
          banned,
        );
      }
    }
  });

  it("always carries a caveat", () => {
    // `PortfolioReading`'s rule. Every line here is a FILING, and saying so is
    // what keeps "opposed" from reading as "beaten".
    for (const reading of [readingFor(ALL, INSTACART, PENDING), readingFor(ALL, INSTACART)]) {
      expect(limitsOf(reading).length).toBeGreaterThan(0);
      expect(limitsOf(reading)[0]).toContain("filings, not outcomes");
    }
  });

  it("counts what the rows show, exactly", () => {
    // § Quantification: every headline number equals what the list returns.
    const reading = readingFor(ALL, INSTACART, PENDING);
    expect(reading.proceedings.filter((p) => p.side === "defendant")).toHaveLength(
      reading.asDefendant,
    );
    expect(reading.proceedings.filter((p) => p.side === "plaintiff")).toHaveLength(
      reading.asPlaintiff,
    );
  });
});
