/**
 * Entity resolution asks the user one question — which of these companies did
 * you mean — and it used to ask it with nineteen identical cards.
 *
 * Ranking them is presentational, but two ways of getting it wrong are not.
 * Dropping a candidate would leave a real IP holder unreachable with nothing on
 * screen saying so. Promoting the wrong one would push a reader toward an entity
 * prop chose for them, which is exactly the combining of unrelated entities the
 * domain invariants forbid. Both are pinned here.
 */
import { describe, expect, it } from "vitest";
import type { Candidate } from "@/domain/types";
import { LEAD_LIMIT, partitionCandidates, readCompanySearch, restLabel } from "./candidate-view";

const candidate = (id: string, matchStrength: Candidate["matchStrength"]): Candidate => ({
  entityId: `usp:${id}`,
  title: id,
  entityTypeLabel: "Trademark owner",
  jurisdiction: "United States",
  aliases: [],
  summary: "s",
  recordHint: "3 US trademark records",
  matchStrength,
  matchReason: "r",
  kind: "legal-entity",
});

/** The shape a one-word brand search actually returns: one exact, many not. */
const brandSearch = [
  candidate("weak-a", "low"),
  candidate("weak-b", "low"),
  candidate("exact", "high"),
  candidate("weak-c", "low"),
];

describe("partitionCandidates", () => {
  it("loses no candidate, in any arrangement", () => {
    // The load-bearing one. A weak match is still a real IP holder, and a
    // candidate that falls out of both tiers is unreachable with nothing
    // on screen saying it existed.
    const inputs = [
      brandSearch,
      [],
      [candidate("only", "low")],
      Array.from({ length: 19 }, (_, i) => candidate(`c-${i}`, "low")),
      Array.from({ length: 4 }, (_, i) => candidate(`c-${i}`, "high")),
    ];

    for (const input of inputs) {
      const { lead, rest } = partitionCandidates(input);
      const ids = [...lead, ...rest].map((c) => c.entityId);

      expect(ids.slice().sort()).toEqual(input.map((c) => c.entityId).sort());
      expect(new Set(ids).size, "a candidate appears in both tiers").toBe(ids.length);
    }
  });

  it("leads with the exact owner-name match wherever the register ranked it", () => {
    // The registers order by how much IP each owner holds, so the company the
    // reader searched for can arrive third. Match strength is a fact about the
    // owner string, not a similarity score, which is what makes it safe to
    // reorder on.
    const { lead, rest } = partitionCandidates(brandSearch);

    expect(lead.map((c) => c.entityId)).toEqual(["usp:exact"]);
    expect(rest).toHaveLength(3);
  });

  it("leads with every strong match, not just the first", () => {
    const { lead } = partitionCandidates([
      candidate("weak", "low"),
      candidate("exact", "high"),
      candidate("prefix", "medium"),
    ]);

    expect(lead.map((c) => c.entityId)).toEqual(["usp:exact", "usp:prefix"]);
  });

  it("preserves the registers' own ranking inside a tier", () => {
    // Within one strength, order is by how much IP each owner actually holds —
    // the registers' count, which prop has no business re-sorting.
    const ordered = ["a", "b", "c", "d"].map((id) => candidate(id, "low"));
    const { lead, rest } = partitionCandidates(ordered);

    expect([...lead, ...rest].map((c) => c.title)).toEqual(["a", "b", "c", "d"]);
  });

  it("shows a handful when the query is genuinely ambiguous", () => {
    // Several unrelated companies share a name and none is an exact match, so
    // there is no correct card to promote. A wall is not the answer either.
    const many = Array.from({ length: 19 }, (_, i) => candidate(`c-${i}`, "low"));
    const { lead, rest } = partitionCandidates(many);

    expect(lead).toHaveLength(LEAD_LIMIT);
    expect(rest).toHaveLength(19 - LEAD_LIMIT);
  });

  it("never folds a strong match away, however many there are", () => {
    const strong = Array.from({ length: LEAD_LIMIT + 3 }, (_, i) => candidate(`c-${i}`, "high"));
    const { lead, rest } = partitionCandidates(strong);

    expect(lead).toHaveLength(strong.length);
    expect(rest).toEqual([]);
  });

  it("does not mutate the array it was given", () => {
    const input = [...brandSearch];
    partitionCandidates(input);
    expect(input.map((c) => c.entityId)).toEqual(brandSearch.map((c) => c.entityId));
  });
});

describe("restLabel", () => {
  it("counts what is folded and repeats the query it matched", () => {
    // Folding is only honest while the control says what is inside it.
    expect(restLabel(18, "Instagram")).toBe("18 other owners mention “Instagram”");
    expect(restLabel(1, "Halcyon")).toBe("1 other owner mentions “Halcyon”");
  });
});

/*
  A COMPANY SEARCH, AND THE ONE THAT MUST NOT BECOME ONE.

  Typing "Helion Energy, Inc." led with the mark landscape and announced "No US
  mark has this name" — correct, and the answer to a question nobody asked,
  with the company in a card below it holding 30 patent applications and 4
  trademark records. The fix redirects to that company; the risk is redirecting
  a BRAND search, which would undo the oldest correction on this screen.
*/
describe("readCompanySearch", () => {
  const strong = [candidate("usp:helion energy", "high")];

  it("is a company search when a legal form was typed", () => {
    const reading = readCompanySearch(true, undefined, strong);
    expect(reading.companySearch).toBe(true);
    expect(reading.owner).toBe(strong[0]);
  });

  it("is a company search when no mark reads the term", () => {
    const reading = readCompanySearch(false, 0, strong);
    expect(reading.companySearch).toBe(true);
    expect(reading.owner).toBe(strong[0]);
  });

  /*
    THE CASE THIS MUST NOT BREAK. "Instagram" resolves to exactly one strong
    owner AND 35 US marks read it — a brand word is a question about the mark,
    and sending it to a company profile is the failure § Searching a term, not
    a company exists to prevent.
  */
  it("is NOT a company search for a brand word that marks do read", () => {
    const reading = readCompanySearch(false, 35, strong);
    expect(reading.companySearch).toBe(false);
    expect(reading.owner).toBeUndefined();
  });

  /*
    AN UNFINISHED WALK IS NOT AN EMPTY ONE. `markCount` is undefined while the
    landscape is still paging, and reading that as "no marks" would redirect
    every search a moment before its own answer arrived.
  */
  it("waits for the landscape rather than reading a pending walk as empty", () => {
    const reading = readCompanySearch(false, undefined, strong);
    expect(reading.companySearch).toBe(false);
    expect(reading.owner).toBeUndefined();
  });

  /* Two companies is a choice, and invariant 8 forbids Bird making it. */
  it("opens nothing when two companies matched exactly", () => {
    const two = [candidate("usp:one", "high"), candidate("usp:two", "high")];
    const reading = readCompanySearch(true, 0, two);
    expect(reading.companySearch).toBe(true);
    expect(reading.owner).toBeUndefined();
  });

  it("opens nothing when the only matches are partial", () => {
    const weak = [candidate("usp:one", "medium"), candidate("usp:two", "low")];
    expect(readCompanySearch(true, 0, weak).owner).toBeUndefined();
  });

  it("opens nothing when nothing matched at all", () => {
    expect(readCompanySearch(true, 0, []).owner).toBeUndefined();
  });
});
