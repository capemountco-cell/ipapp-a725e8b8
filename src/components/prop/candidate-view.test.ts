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
import { LEAD_LIMIT, partitionCandidates, restLabel } from "./candidate-view";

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
