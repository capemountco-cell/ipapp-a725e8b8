import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  CASE_LIMITS,
  caseDescription,
  caseTitle,
  courtCasePath,
  daysBefore,
  fromDocket,
  fromParties,
  fromRow,
  fromSearchHit,
  orderedParties,
  recentSearchUrl,
  suitKind,
  toRow,
} from "./court-cases";

const root = path.resolve(__dirname, "../../..");

/*
  NOT A LIVE CAPTURE. These are shaped from CourtListener's published v4
  documentation, because a capture needs a token this suite does not hold —
  the same footing the EUIPO fixture stands on. Replace with captures once a
  token can reach the API (§ Test fixtures).
*/
const hit = {
  docket_id: 68123456,
  court_id: "cand",
  court: "District Court, N.D. California",
  court_citation_string: "N.D. Cal.",
  caseName: "Fizz Social Corp. v. Maplebear Inc.",
  docketNumber: "3:25-cv-01234",
  dateFiled: "2025-03-03",
  suitNature: "840 Trademark",
  cause: "15:1125 Trademark Infringement (Lanham Act)",
  assignedTo: "Jane Doe",
  party: ["Fizz Social Corp.", "Maplebear Inc."],
};

describe("which suits are IP suits", () => {
  it("reads the PACER code first", () => {
    expect(suitKind("840 Trademark")).toBe("trademark");
    expect(suitKind("830 Patent")).toBe("patent");
    expect(suitKind("835 Patent - Abbreviated New Drug Application(ANDA)")).toBe("patent");
    expect(suitKind("820 Copyright")).toBe("copyright");
  });

  it("refuses everything else", () => {
    expect(suitKind("190 Contract: Other")).toBeUndefined();
    expect(suitKind(undefined)).toBeUndefined();
  });
});

describe("the recent-filings search", () => {
  it("asks for dockets, IP natures of suit, a date floor and newest first — all in q", () => {
    const url = new URL(recentSearchUrl("2026-11-02"));
    expect(url.origin).toBe("https://www.courtlistener.com");
    expect(url.searchParams.get("type")).toBe("d");
    expect(url.searchParams.get("q")).toBe(
      "suitNature:(820 OR 830 OR 835 OR 840) AND dateFiled:[2026-11-02 TO *]",
    );
    expect(url.searchParams.get("order_by")).toBe("dateFiled desc");
  });

  it("counts days back from an instant it is handed", () => {
    expect(daysBefore(new Date("2026-12-02T12:00:00Z"), 30)).toBe("2026-11-02");
  });
});

describe("mapping what CourtListener returns", () => {
  it("maps a search hit", () => {
    const c = fromSearchHit(hit)!;
    expect(c).toMatchObject({
      docketId: "68123456",
      courtId: "cand",
      courtCitation: "N.D. Cal.",
      kind: "trademark",
      filed: "2025-03-03",
    });
  });

  it("drops a hit it could not make a page of, rather than inventing one", () => {
    expect(fromSearchHit({ ...hit, docket_id: undefined })).toBeUndefined();
    expect(fromSearchHit({ ...hit, caseName: "" })).toBeUndefined();
  });

  it("maps a docket, reading the court out of its hyperlink", () => {
    const d = fromDocket({
      id: 68123456,
      court: "https://www.courtlistener.com/api/rest/v4/courts/cand/",
      case_name: "Fizz Social Corp. v. Maplebear Inc.",
      date_filed: "2025-03-03",
      nature_of_suit: "840 Trademark",
      assigned_to_str: "Jane Doe",
    })!;
    expect(d.courtId).toBe("cand");
    expect(d.judge).toBe("Jane Doe");
  });

  it("keeps each party's recorded roles", () => {
    const parties = fromParties([
      { name: "Maplebear Inc.", party_types: [{ name: "Defendant" }] },
      { name: "Fizz Social Corp.", party_types: [{ name: "Plaintiff" }, { name: "Plaintiff" }] },
      { name: "" },
    ]);
    expect(parties).toEqual([
      { name: "Maplebear Inc.", roles: ["Defendant"] },
      { name: "Fizz Social Corp.", roles: ["Plaintiff"] },
    ]);
    expect(orderedParties(parties).map((p) => p.name)).toEqual([
      "Fizz Social Corp.",
      "Maplebear Inc.",
    ]);
  });
});

describe("what a case page says", () => {
  const c = fromSearchHit(hit)!;

  it("is titled the way people search for a lawsuit", () => {
    expect(caseTitle(c)).toBe(
      "Fizz Social Corp. v. Maplebear Inc. — Trademark Lawsuit, N.D. Cal. 2025",
    );
  });

  it("states docket facts and never what anybody alleged or who will win", () => {
    const text = caseDescription(c, (d) => d);
    expect(text).toContain("federal trademark case filed 2025-03-03");
    expect(text).toContain("docket 3:25-cv-01234");
    expect(text).not.toMatch(/alleg|likely|win|lose|merit|should|guilty|liable/i);
  });

  it("has an address carrying the caption", () => {
    expect(courtCasePath(c)).toBe("/case/cand/68123456/fizz-social-corp-v-maplebear-inc");
  });

  it("always carries the caveat that a filing is not a judgment", () => {
    expect(CASE_LIMITS[0]).toMatch(/not a judgment/);
  });
});

describe("the stored copy", () => {
  it("round-trips a case through a row", () => {
    const c = { ...fromSearchHit(hit)!, parties: [{ name: "A", roles: ["Plaintiff"] }] };
    const back = fromRow({ ...toRow(c, true) });
    expect(back.caseName).toBe(c.caseName);
    expect(back.parties).toEqual(c.parties);
    expect(back.partiesRetrieved).toBe(true);
  });

  it("never stores a search hit's bare names as retrieved parties", () => {
    const row = toRow(fromSearchHit(hit)!, false);
    expect(row.parties).toBeNull();
    expect(fromRow(row).partiesRetrieved).toBe(false);
  });

  it("is a table a visitor may read and nobody but the service role may write", () => {
    const sql = readFileSync(
      path.join(root, "supabase/migrations/0020_prop_court_cases.sql"),
      "utf8",
    );
    expect(sql).toContain("for select to anon, authenticated using (true)");
    expect(sql).toMatch(/revoke insert, update, delete[^;]*from anon, authenticated/);
    expect(sql).toContain("revoke all on public.prop_court_sync from anon, authenticated");
  });
});
