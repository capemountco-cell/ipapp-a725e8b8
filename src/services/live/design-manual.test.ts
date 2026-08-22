import { describe, expect, it } from "vitest";

import beaver from "./__fixtures__/manual-beaver.json";
import cap from "./__fixtures__/manual-baseball-cap.json";
import star from "./__fixtures__/manual-star.json";
import empty from "./__fixtures__/manual-nonexistentwordxyz.json";
import prefixed from "./__fixtures__/manual-03-09.json";
import numeral from "./__fixtures__/manual-numeral.json";
import bands from "./__fixtures__/manual-bands.json";
import quadrilateral from "./__fixtures__/manual-quadrilateral.json";

import type { ManualResponse, ResolvedElement } from "./design-manual";
import { codesFrom, parseManualHits, rankHits, stripMarkup } from "./design-manual";
import { describeCode } from "./design-codes";

const hits = (response: unknown, term: string) => parseManualHits(response as ManualResponse, term);

describe("stripMarkup", () => {
  it("removes the markup USPTO wraps matched terms in", () => {
    expect(stripMarkup("<em>Beavers</em>")).toBe("Beavers");
    expect(stripMarkup("  plain  ")).toBe("plain");
  });
});

describe("parseManualHits", () => {
  it("resolves a plain word to the code USPTO assigns it", () => {
    // The whole mechanism in one assertion: prop supplies "beaver", USPTO
    // supplies 03.09.02. prop never authors a code.
    const found = hits(beaver, "beaver");
    expect(found.map((h) => h.code)).toEqual(["03.09.02"]);
    expect(found[0]!.term).toBe("beaver");
  });

  it("reports the synonym that matched, not the scope note", () => {
    // A section lists every term it covers plus a long note. Showing the note
    // as the reason would bury why this code came back at all.
    expect(hits(beaver, "beaver")[0]!.matched).toBe("Beavers");
  });

  it("strips markup from the KEY, not only the values", () => {
    /*
     * The trap this exists for. USPTO puts `<em>` inside the response's keys —
     * a search for "03.09" returns the key "<em>03.09</em>.02". Trusting keys
     * yields codes with markup embedded, which then match no record at all, and
     * the failure is silent because an empty result is never an error.
     */
    const found = hits(prefixed, "03.09");
    expect(found.length).toBeGreaterThan(0);
    for (const hit of found) {
      expect(hit.code).not.toContain("<");
      expect(hit.code).toMatch(/^\d{2}\.\d{2}\.\d{2}$/);
    }
  });

  it("keeps only full sections, dropping category and division rows", () => {
    // Category and division rows arrive with their label split into single
    // characters, and are too broad to search a mark by regardless.
    const found = hits(prefixed, "03.09");
    expect(found.every((h) => h.code.split(".").length === 3)).toBe(true);
  });

  it("returns nothing for a word the manual does not know", () => {
    // A real, correct empty answer — not an error, and not a reason to guess.
    expect(hits(empty, "nonexistentwordxyz")).toEqual([]);
  });

  it("returns every code a broad word reaches", () => {
    const found = hits(star, "star");
    expect(found.length).toBeGreaterThan(4);
    expect(found.map((h) => h.code)).toContain("01.01.03");
  });

  it("finds a compound term", () => {
    expect(hits(cap, "baseball cap").map((h) => h.code)).toContain("09.05.01");
  });
});

describe("codesFrom", () => {
  const element = (
    term: string,
    confidence: ResolvedElement["confidence"],
    codes: string[],
  ): ResolvedElement => ({
    term,
    confidence,
    hits: codes.map((code) => ({ code, term, matched: term })),
  });

  it("deduplicates a code two terms both reached", () => {
    const codes = codesFrom([
      element("beaver", "certain", ["03.09.02"]),
      element("rodent", "likely", ["03.09.02"]),
    ]);
    expect(codes).toEqual(["03.09.02"]);
  });

  it("ranks a code two observations agree on above one uncertain term", () => {
    const codes = codesFrom([
      element("beaver", "certain", ["03.09.02"]),
      element("small mammal", "likely", ["03.09.02"]),
      element("cape", "possible", ["09.03.01"]),
    ]);
    expect(codes[0]).toBe("03.09.02");
  });

  it("weights a certain sighting above a possible one", () => {
    const codes = codesFrom([
      element("cape", "possible", ["09.03.01"]),
      element("beaver", "certain", ["03.09.02"]),
    ]);
    expect(codes).toEqual(["03.09.02", "09.03.01"]);
  });

  it("is empty when nothing resolved", () => {
    expect(codesFrom([element("cape", "certain", [])])).toEqual([]);
  });
});

/**
 * THE FAULT THAT MADE A LOGO SEARCH UNABLE TO FIND THE MARK IT WAS COPYING.
 *
 * A red numeral on an orange and green striped panel — a 7-Eleven knock-off —
 * was read correctly by the model and then classified under SMALL MAMMALS,
 * while the two codes USPTO actually put on 7-Eleven's own trapezoid were
 * retrieved from the manual and thrown away.
 *
 * Both come from the same place: the manual answers a FULL-TEXT search, its
 * order is not relevance, and prop took the first three hits. These tests run
 * against the manual's real responses, captured live.
 */
describe("rankHits", () => {
  // The reading a striped, numbered panel actually produces.
  const reading = new Map([
    ["numeral", hits(numeral, "numeral")],
    ["bands", hits(bands, "bands")],
    ["quadrilateral", hits(quadrilateral, "quadrilateral")],
  ]);

  const ranked = rankHits(reading, describeCode);
  const codesFor = (term: string) => (ranked.get(term) ?? []).map((h) => h.code);

  it("keeps the band codes USPTO put on the mark being copied", () => {
    /*
     * THE ASSERTION THIS WHOLE CHANGE EXISTS FOR. 7-Eleven's striped trapezoid
     * (serials 85334584 and 85334598) carries exactly three codes: 26.07.28,
     * 26.17.01 and 26.17.06. The manual returns the last two for "bands" —
     * SEVENTH and SIXTH, behind a rubber band, a watch band and a marching
     * band uniform. A cap of three kept the rubber band.
     */
    expect(codesFor("bands").slice(0, 6)).toContain("26.17.01");
    expect(codesFor("bands").slice(0, 6)).toContain("26.17.06");
  });

  it("puts the manual's own primary listings for a word first", () => {
    // USPTO writes its index head-first: "Bands, straight" IS the entry for
    // that word, while "Watch bands" and "A single line, band, bar or diagonal"
    // merely contain it.
    for (const hit of (ranked.get("bands") ?? []).slice(0, 6)) {
      expect(hit.code.startsWith("26.17")).toBe(true);
    }
  });

  it("demotes a sense of the word nothing else in the picture supports", () => {
    const order = codesFor("bands");
    // Rubber bands (20.01.25), watch bands (17.01.25) and band uniforms
    // (02.01.24). Each is a correct match for the WORD and wrong for the mark,
    // and only the rest of the reading can tell you so.
    for (const foreign of ["20.01.25", "17.01.25", "02.01.24"]) {
      expect(order.indexOf(foreign)).toBeGreaterThan(order.indexOf("26.17.01"));
    }
  });

  it("stops classifying a numeral under animals", () => {
    /*
     * `?query=numeral` answers `dsc` led by 27.01.02 — "Letters or numerals
     * forming representations of ANIMALS" — then 27.03.03, "animals forming
     * letters or numerals". Every entry in category 27 contains the word, so
     * all twenty match and the animal ones happen to come back first. Those two
     * were literally the first two codes prop derived for a convenience-store
     * logo.
     */
    const kept = codesFor("numeral").slice(0, 6);
    expect(kept).not.toContain("27.01.02");
    expect(kept).not.toContain("27.03.03");
  });

  it("scores agreement across terms, not within one", () => {
    // Category 26 is reached by all three terms; 20, 17 and 02 by one apiece,
    // each through a single odd synonym. That difference is the whole signal —
    // nothing inside the word "bands" separates rubber from horizontal.
    const straight = (ranked.get("bands") ?? []).find((h) => h.code === "26.17.01");
    const rubber = (ranked.get("bands") ?? []).find((h) => h.code === "20.01.25");
    expect(straight?.support).toBe(3);
    expect(rubber?.support).toBe(1);
  });

  it("credits a code whose USPTO name mentions something else prop saw", () => {
    // "Quadrilaterals with bars, bands and lines" — reached through "bands",
    // and naming the quadrilateral the same reading reported.
    const both = (ranked.get("bands") ?? []).find((h) => h.code === "26.13.12");
    expect(both?.corroborates).toBe("quadrilateral");
  });

  it("resolves the same reading identically every time", () => {
    // Ties break on the code, so a search is reproducible and a result can be
    // argued with. Two runs that disagree are two runs nobody can check.
    expect(JSON.stringify(rankHits(reading, describeCode).get("bands"))).toBe(
      JSON.stringify(ranked.get("bands")),
    );
  });

  it("leaves a term with one unambiguous answer alone", () => {
    const only = rankHits(new Map([["beaver", hits(beaver, "beaver")]]), describeCode);
    expect((only.get("beaver") ?? []).map((h) => h.code)).toEqual(["03.09.02"]);
  });
});
