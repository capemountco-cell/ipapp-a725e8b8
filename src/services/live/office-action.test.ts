/**
 * Asserted over LIVE CAPTURES of TSDR, per § Test fixtures.
 *
 * TWO ERAS, BECAUSE TSDR SERVES THE LETTER TWO WAYS and each one broke a rule
 * written against the other:
 *
 * - **99648232** (I FRUITZ, 17 June 2026) is a recent letter, served as a PDF
 *   out of `cms`. It is the record this whole panel was built for.
 * - **88867949** (V, 16 February 2021) is a final refusal from an older
 *   filing, served page by page as HTML out of `ticrs`. Its issue list carries
 *   NO bullet glyph and it states a SIX-month period with no extension, so it
 *   is the case that proves the bullet rule and the Trademark Modernization
 *   Act branch are not tuned to one document.
 *
 * Captured rather than written, for the reason § Test fixtures gives: an
 * invariant asserted over data authored to satisfy it proves nothing.
 * Re-capture from the live pages when the shape changes; never hand-edit.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  htmlToLines,
  parseDocuments,
  pickActionDocument,
  readActionOutline,
} from "./office-action";
import { readPdfLines } from "./pdf-text";

const here = path.dirname(fileURLToPath(import.meta.url));
const text = (name: string): string => readFileSync(path.join(here, "__fixtures__", name), "utf8");
const bytes = (name: string): Uint8Array =>
  new Uint8Array(readFileSync(path.join(here, "__fixtures__", name)));

const VIEWER_NEW = text("documentviewer-99648232.html");
const VIEWER_OLD = text("documentviewer-88867949.html");

describe("the file manifest", () => {
  it("reads every document out of the viewer page", () => {
    const documents = parseDocuments(VIEWER_NEW);
    expect(documents).toHaveLength(7);
    expect(documents.map((d) => d.description)).toContain("Non-Final Action");
    // The manifest's own `displayDate` spells the month short with a stop.
    expect(documents.find((d) => d.description === "Non-Final Action")?.at).toBe("2026-06-17");
  });

  it("picks the letter by DATE, never the newest", () => {
    const documents = parseDocuments(VIEWER_OLD);
    // Two office actions in this file. Asking for the older one must not get
    // the newer one — the wrong letter under the right heading is a wrong
    // answer that reads exactly like a right one.
    expect(pickActionDocument(documents, "2021-02-16")?.url).toContain("OOA20210216101206");
    expect(pickActionDocument(documents, "2020-05-05")?.url).toContain("OOA20200505153103");
  });

  it("never picks the covering email", () => {
    // "Notice of Non-Final Office Action" sits on the same date as the letter
    // and says in its own body "This email is NOT the Office action."
    const picked = pickActionDocument(parseDocuments(VIEWER_NEW), "2026-06-17");
    expect(picked?.document.description).toBe("Non-Final Action");
    expect(picked?.format).toBe("pdf");
  });

  it("takes the HTML page where there is no PDF", () => {
    const picked = pickActionDocument(parseDocuments(VIEWER_OLD), "2021-02-16");
    expect(picked?.format).toBe("html");
    // Page ONE. Page two of this document is the covering email.
    expect(picked?.url).toMatch(/\/1\/webcontent$/);
  });

  it("has nothing to pick on a date with no action", () => {
    expect(pickActionDocument(parseDocuments(VIEWER_NEW), "2026-02-11")).toBeUndefined();
  });
});

describe("the letter, as a PDF", () => {
  it("recovers line structure, not a run of words", async () => {
    const lines = await readPdfLines(bytes("office-action-99648232.pdf"));
    // A heading is only a heading because it is on a line of its own.
    expect(lines).toContain("SUMMARY OF ISSUES:");
    expect(lines).toContain("DISCLAIMER REQUIRED");
    expect(lines).toContain("Issue date: June 17, 2026");
  });

  it("decodes WinAnsi's own range rather than dropping it", async () => {
    const lines = await readPdfLines(bytes("office-action-99648232.pdf"));
    const all = lines.join("\n");
    // Read as latin-1 these land on C1 controls and vanish, which is how
    // "applicant's" reads back as "applicants".
    expect(all).toContain("Applicant’s");
    expect(all).toContain("• Disclaimer Required");
    expect(all).toContain("SEARCH RESULTS – NO CONFLICTING MARKS FOUND");
  });

  it("reads nothing from something that is not a PDF", async () => {
    expect(await readPdfLines(new TextEncoder().encode("<html>not a pdf</html>"))).toEqual([]);
  });
});

describe("the outline", () => {
  it("quotes USPTO's own issue list and headings", async () => {
    const outline = readActionOutline(await readPdfLines(bytes("office-action-99648232.pdf")));
    expect(outline?.issues).toEqual(["Disclaimer Required"]);
    expect(outline?.sections).toEqual([
      "SEARCH RESULTS – NO CONFLICTING MARKS FOUND",
      "DISCLAIMER REQUIRED",
    ]);
    expect(outline?.issuedOn).toBe("2026-06-17");
  });

  it("keeps the statutes, which wrap across a line break", async () => {
    const outline = readActionOutline(await readPdfLines(bytes("office-action-99648232.pdf")));
    // USPTO sets the letter justified, so `15` ends one line and `U.S.C.`
    // opens the next. A rule that required a single space dropped BOTH
    // statutes and kept only the TMEP sections.
    expect(outline?.authorities).toContain("15 U.S.C. §1052(d)");
    expect(outline?.authorities).toContain("15 U.S.C. §§1052(e)(1), 1056(a)");
    expect(outline?.authorities).toContain("TMEP §§1213, 1213.03(a)");
  });

  it("never carries the examining attorney's argument", async () => {
    const outline = readActionOutline(await readPdfLines(bytes("office-action-99648232.pdf")));
    const everything = [...outline!.issues, ...outline!.sections, ...outline!.authorities].join(
      " ",
    );
    // This sentence is in the letter and is the reasoning about THIS mark.
    // § Out of scope: Bird quotes what was asked, never why.
    expect(everything).not.toContain("consuming public");
    expect(everything).not.toContain("merely describes");
  });

  it("takes the period the letter states, both sides of the Modernization Act", async () => {
    const recent = readActionOutline(await readPdfLines(bytes("office-action-99648232.pdf")));
    // Issued after 3 December 2022: three months, extendable once by three.
    expect(recent?.statedMonths).toBe(3);
    expect(recent?.statedExtensionMonths).toBe(3);

    const older = readActionOutline(htmlToLines(text("office-action-88867949.html")));
    // Issued before it: six months, and no extension exists to state.
    expect(older?.statedMonths).toBe(6);
    expect(older?.statedExtensionMonths).toBeUndefined();
  });

  it("reads an issue list that carries no bullet glyph", () => {
    // The whole older corpus writes the bullet in the markup rather than in
    // the text, so a rule keyed on the glyph reported every letter of that era
    // as having raised nothing.
    const outline = readActionOutline(htmlToLines(text("office-action-88867949.html")));
    expect(outline?.issues).toEqual(["Specimen Required"]);
    expect(outline?.sections).toEqual(["SPECIMEN REQUIRED"]);
    expect(outline?.issuedOn).toBe("2021-02-16");
  });

  it("drops the headings every letter carries", () => {
    const outline = readActionOutline(htmlToLines(text("office-action-88867949.html")));
    // Printed among the issues these would make every letter look alike.
    expect(outline?.sections).not.toContain("RESPONSE GUIDELINES");
    expect(outline?.sections).not.toContain("RESPONSE GUIDANCE");
    expect(outline?.sections).not.toContain("SUMMARY OF ISSUES");
  });

  it("is UNDEFINED for a document it did not really read", () => {
    // Never an outline with empty fields: a card printing no issues over a
    // letter that raised two is the confident wrong answer, and the caller
    // states an unread document as unread.
    expect(readActionOutline([])).toBeUndefined();
    expect(readActionOutline(["Some page", "with no summary heading"])).toBeUndefined();
  });
});
