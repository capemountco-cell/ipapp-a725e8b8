import { describe, expect, it } from "vitest";

import beaver from "./__fixtures__/manual-beaver.json";
import cap from "./__fixtures__/manual-baseball-cap.json";
import star from "./__fixtures__/manual-star.json";
import empty from "./__fixtures__/manual-nonexistentwordxyz.json";
import prefixed from "./__fixtures__/manual-03-09.json";

import type { ManualResponse, ResolvedElement } from "./design-manual";
import { codesFrom, parseManualHits, stripMarkup } from "./design-manual";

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
