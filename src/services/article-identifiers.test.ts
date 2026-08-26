/**
 * The identifiers an article cites, against a REAL captured page.
 *
 * The fixture is a slice of Bloomberg Law's own story on the JPMorgan Chase
 * suit — the page that produced this feature — trimmed around the citation and
 * kept as the markup it actually served, script tag and all. § Test fixtures:
 * an idealised page would agree with whatever the parser happens to do, and the
 * whole risk here is a parser reading a page nobody wrote for it.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  MAX_IDENTIFIERS,
  citedHolders,
  isVerifiable,
  readCitedIdentifiers,
  textFromHtml,
  type CitedIdentifier,
} from "./article-identifiers";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const page = readFileSync(
  path.join(
    path.dirname(fileURLToPath(import.meta.url)),
    "__fixtures__/article-patent-citation.html",
  ),
  "utf8",
);

describe("a real article", () => {
  /*
   * THE ONE FACT THE READER CAME FOR. Pasting this story, prop offered
   * `jpmorgan`, `chase`, `banking`, `law`, `accused`, `account`, `security` —
   * the words in the ADDRESS — and the patent it is about was in none of them.
   */
  it("finds the patent it cites, and nothing else", () => {
    const cited = readCitedIdentifiers(textFromHtml(page));
    expect(cited).toEqual([{ kind: "patent", number: "RE47533", printed: "RE47,533" }]);
  });

  it("strips the markup it was served", () => {
    const text = textFromHtml(page);
    expect(text).not.toMatch(/<script|<\/p>|&nbsp;/i);
    expect(text).toContain("RE47,533");
  });
});

describe("readCitedIdentifiers", () => {
  /*
   * ONLY AN EXPLICIT CITATION COUNTS. An article is full of bare numbers —
   * dollar amounts, case numbers, dockets, dates — and any of them would parse
   * as a serial. Requiring the register's own vocabulary is what keeps a price
   * out of the patent panel.
   */
  it("takes nothing from a bare number", () => {
    expect(readCitedIdentifiers("The jury awarded 88888888 dollars in 2019.")).toEqual([]);
    expect(readCitedIdentifiers("Case 1:24-cv-01234 was filed. RE47,533")).toEqual([]);
    expect(readCitedIdentifiers("")).toEqual([]);
  });

  it("reads the forms a filing and a story actually print", () => {
    const cited = readCitedIdentifiers(
      "asserting U.S. Patent No. RE47,533 and Patent No. 11,000,000, and Serial No. 88888888.",
    );
    expect(cited.map((c) => `${c.kind}:${c.number}`)).toEqual([
      "patent:RE47533",
      "patent:11000000",
      "serial:88888888",
    ]);
  });

  it("keeps the spelling the article used, so a reader can match it", () => {
    expect(readCitedIdentifiers("US Patent No. RE47,533")[0]?.printed).toBe("RE47,533");
  });

  it("says a thing once however often it is cited", () => {
    const text = "Patent No. RE47,533 … the RE47,533 patent … U.S. Patent No. RE47,533 again.";
    expect(readCitedIdentifiers(text)).toHaveLength(1);
  });

  /*
   * A REGISTRATION NUMBER IS MATCHED IN ORDER TO BE EXCLUDED. prop cannot look
   * a mark up by one — the index offers no such lookup — so it can never be
   * confirmed and never reaches a screen. Matching it deliberately is what
   * stops it being swept up by the serial rule and shown as a serial, which is
   * a different mark or none at all.
   */
  it("never mistakes a registration number for a serial", () => {
    const cited = readCitedIdentifiers("Reg. No. 5123456 and Registration No. 1234567.");
    expect(cited.every((c) => c.kind === "registration")).toBe(true);
    expect(cited.some((c) => isVerifiable(c.kind))).toBe(false);
  });

  it("stops rather than truncating silently", () => {
    const many = Array.from({ length: 20 }, (_, i) => `Patent No. ${11000000 + i}`).join(", ");
    expect(readCitedIdentifiers(many)).toHaveLength(MAX_IDENTIFIERS);
  });

  /*
   * NOTHING HERE IS A NAME. The module extracts register handles and only
   * register handles — a party lifted out of prose is an assertion prop cannot
   * check, which is the whole bargain of reading the page at all.
   */
  it("takes no party out of the sentence around the number", () => {
    const cited = readCitedIdentifiers("AAA Internet Publishing Inc.'s US Patent No. RE47,533");
    expect(JSON.stringify(cited)).not.toMatch(/AAA|Internet|Publishing/);
  });
});

/*
 * THE HOLDER IS THE HALF THE FIRST VERSION LEFT OUT.
 *
 * A confirmed number proved a citation was real and still left the screen
 * unable to say whose patent it is — on a story whose whole subject is one
 * company suing another. The name comes from the REGISTER's answer to the cited
 * number, never from the article, which is what keeps it inside the bargain
 * this module sets out.
 */
describe("citedHolders", () => {
  const cite = (number: string, holder?: string): CitedIdentifier => ({
    kind: "patent",
    number,
    printed: number,
    ...(holder === undefined ? {} : { holder }),
  });

  it("names each company once, in the order it was cited", () => {
    expect(
      citedHolders([
        cite("RE47533", "AAA INTERNET PUBLISHING INC."),
        cite("11000000", "JPMORGAN CHASE BANK, N.A."),
      ]),
    ).toEqual(["AAA INTERNET PUBLISHING INC.", "JPMORGAN CHASE BANK, N.A."]);
  });

  /*
   * ONE COMPANY, TWO SPELLINGS, ONE NAME. A suit citing four of a plaintiff's
   * patents gets the register's casing back inconsistently, and printing both
   * would make one plaintiff look like two — the defect `owners` already paid
   * for once in the landscape. Invariant 5: the comparison is normalized and
   * the first-recorded spelling survives.
   */
  it("collapses one company spelled two ways, keeping the first spelling", () => {
    expect(
      citedHolders([
        cite("RE47533", "AAA INTERNET PUBLISHING INC."),
        cite("D900000", "Aaa Internet Publishing Inc."),
      ]),
    ).toEqual(["AAA INTERNET PUBLISHING INC."]);
  });

  /* An unnamed holder is left unnamed. There is nothing honest to put there. */
  it("says nothing about a number the register named no holder on", () => {
    expect(citedHolders([cite("RE47533"), cite("D900000", "  ")])).toEqual([]);
  });
});

/*
 * AND THE SCREENS MUST NOT SAY OTHERWISE.
 *
 * prop DOES open a pasted article now, for register numbers. Two sentences in
 * one panel said it did not — "prop does not open the page" above the chips and
 * "The article itself was not retrieved" below them — and fixing one of them
 * left a reader being told the opposite of what the panel above had just done.
 * A claim that was true when it was written is the kind that outlives its
 * truth quietly.
 */
describe("what the screens claim about it", () => {
  const files = ["src/components/prop/ArticlePick.tsx", "src/components/prop/ArticleCitations.tsx"];

  it.each(files)("%s does not claim the page is left unopened", (relative) => {
    const source = readFileSync(path.join(root, relative), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");
    expect(source).not.toMatch(/does not open the page|was not retrieved|never fetched/i);
  });
});
