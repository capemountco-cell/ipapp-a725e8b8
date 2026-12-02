import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  BOARD_LIMITS,
  boardCaption,
  boardCaseKind,
  boardCasePath,
  boardDescription,
  boardTitle,
  isEmptyBoardCase,
  listNames,
  marksInIssue,
  parseBoardCase,
} from "./ttab-proceeding";

const fixture = (name: string) =>
  readFileSync(path.join(__dirname, "__fixtures__", `ttabvue-proceeding-${name}.html`), "utf8");

const opposition = parseBoardCase(fixture("91304933"), "91304933")!;
const cancellation = parseBoardCase(fixture("92059874"), "92059874")!;

describe("which numbers are proceedings with a page", () => {
  it("is an opposition in the 91 series and a cancellation in the 92", () => {
    expect(boardCaseKind("91304933")).toBe("opposition");
    expect(boardCaseKind("92059874")).toBe("cancellation");
  });

  it("gives an extension of time no page — it is keyed by a serial", () => {
    expect(boardCaseKind("86323403")).toBeUndefined();
    expect(boardCaseKind("9130493")).toBeUndefined();
  });
});

describe("reading a live opposition (TTABVUE ?pno=91304933)", () => {
  it("reads the header the Board prints", () => {
    expect(opposition.kind).toBe("opposition");
    expect(opposition.filed).toBe("2026-02-04");
    expect(opposition.status).toBe("Consolidated/Child Case");
    expect(opposition.statusDate).toBe("2026-04-10");
  });

  it("reads each side and every mark it put in issue", () => {
    const defendant = opposition.parties.find((p) => p.role === "defendant")!;
    const plaintiff = opposition.parties.find((p) => p.role === "plaintiff")!;
    expect(defendant.name).toBe("InQuest LLC");
    expect(defendant.marks).toEqual([
      { serial: "97870704", words: "INSTAPROMPT", status: "OPPOSITION PENDING" },
    ]);
    expect(plaintiff.name).toBe("Maplebear Inc.");
    expect(plaintiff.marks).toHaveLength(16);
    expect(plaintiff.marks[0]).toMatchObject({
      serial: "86323403",
      registration: "4903628",
      words: "INSTACART",
    });
  });

  it("reads the Board's docket oldest first, with a due date split off", () => {
    expect(opposition.docket.map((e) => e.number)).toEqual([1, 2, 3, 4, 5]);
    expect(opposition.docket[1]).toEqual({
      number: 2,
      date: "2026-02-04",
      text: "NOTICE AND TRIAL DATES SENT; ANSWER DUE:",
      due: "2026-04-05",
    });
  });

  it("never reads correspondence — no address, email or phone survives the parse", () => {
    const json = JSON.stringify([opposition, cancellation]);
    expect(json).not.toMatch(/Correspondence|@|Phone|redacted/i);
  });
});

describe("a number the Board does not hold", () => {
  it("parses to an empty proceeding, which is absent rather than found", () => {
    const empty = parseBoardCase(fixture("none"), "91999999");
    expect(empty).toBeDefined();
    expect(isEmptyBoardCase(empty!)).toBe(true);
    expect(isEmptyBoardCase(opposition)).toBe(false);
  });

  it("is not read at all when the page is not TTABVUE's", () => {
    expect(parseBoardCase("<html>maintenance</html>", "91304933")).toBeUndefined();
  });
});

describe("what a Board page says", () => {
  it("is captioned plaintiff first, the Board's own order", () => {
    expect(boardCaption(opposition)).toBe("Maplebear Inc. v. InQuest LLC");
    expect(boardCaption(cancellation)).toBe("Maplebear, Inc. dba Instacart v. Instamart IP LLC");
  });

  it("is titled by caption, number and the mark in issue", () => {
    expect(boardTitle(opposition)).toBe(
      "Maplebear Inc. v. InQuest LLC — Trademark Opposition No. 91304933 (INSTAPROMPT)",
    );
    expect(marksInIssue(cancellation).map((m) => m.words)).toEqual(["INSTAMART"]);
  });

  it("describes what was filed and never who is right", () => {
    const text = boardDescription(cancellation, (d) => d);
    expect(text).toContain("seeks cancellation of INSTAMART");
    expect(text).toContain("whose owner of record is Instamart IP LLC");
    expect(text).not.toMatch(/infring|likely|win|lose|merit|should|confus/i);
  });

  it("has an address carrying the caption", () => {
    expect(boardCasePath(opposition)).toBe("/case/ttab/91304933/maplebear-inc-v-inquest-llc");
    expect(boardCasePath({ number: "91304933" })).toBe("/case/ttab/91304933");
  });

  it("bounds a long list of names", () => {
    expect(listNames(["A"])).toBe("A");
    expect(listNames(["A", "B"])).toBe("A and B");
    expect(listNames(["A", "B", "C", "D"])).toBe("A, B and 2 others");
  });

  it("always carries the caveat that a filing is not an outcome", () => {
    expect(BOARD_LIMITS.length).toBeGreaterThan(0);
    expect(BOARD_LIMITS[0]).toMatch(/not outcomes/);
  });
});
