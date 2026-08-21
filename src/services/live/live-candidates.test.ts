/**
 * Candidate resolution decides which company a user is shown records for, so a
 * mistake here attributes one company's IP to another. The cases that matter:
 * a company in both registers must be ONE candidate, and companies that merely
 * share a word must stay apart.
 */
import { describe, expect, it } from "vitest";
import { mergeOwnerGroups, toLiveCandidates } from "./live-candidates";
import type { TrademarkOwnerGroup } from "./markbase";
import { groupTrademarkOwners } from "./markbase";
import type { ApplicantGroup } from "./uspto-patents";
import { isLiveEntityId } from "./uspto-patents";
import { normalizeOwnerName } from "../normalize";

const patentGroup = (displayName: string, applications: number): ApplicantGroup => ({
  key: normalizeOwnerName(displayName),
  displayName,
  variants: [displayName],
  applications,
});

const markGroup = (displayName: string, marks: number): TrademarkOwnerGroup => ({
  key: normalizeOwnerName(displayName),
  displayName,
  variants: [displayName],
  marks,
});

describe("merging candidates across registers", () => {
  it("collapses a company present in both registers into one candidate", () => {
    const merged = mergeOwnerGroups(
      [patentGroup("Halcyon Tech, Inc.", 24)],
      [markGroup("HALCYON TECH, INC.", 15)],
    );

    expect(merged).toHaveLength(1);
    expect(merged[0]!.patents).toBe(24);
    expect(merged[0]!.trademarks).toBe(15);
    // Both spellings preserved — the variance is the point, not noise.
    expect(merged[0]!.variants).toHaveLength(2);
  });

  it("keeps companies that merely share a word apart", () => {
    const merged = mergeOwnerGroups(
      [patentGroup("Halcyon Tech, Inc.", 24)],
      [markGroup("Halcyon Technologies, LLC", 3), markGroup("Halcyon Brewing Co.", 2)],
    );

    expect(merged).toHaveLength(3);
    expect(new Set(merged.map((g) => g.key)).size).toBe(3);
  });

  it("surfaces a trademark-only company, which patents alone could never find", () => {
    // The gap this exists to close: most companies hold marks and no patents.
    const merged = mergeOwnerGroups([], [markGroup("Instagram, LLC", 12)]);

    expect(merged).toHaveLength(1);
    expect(merged[0]!.patents).toBe(0);

    const [candidate] = toLiveCandidates(merged, "Instagram");
    expect(candidate!.entityTypeLabel).toBe("Trademark owner");
    expect(candidate!.recordHint).toBe("12 US trademark records");
    // No mention of patents at all — zero must not read as "checked and none".
    expect(candidate!.recordHint).not.toMatch(/patent/i);
  });

  it("ranks by how much IP an owner actually holds", () => {
    const merged = mergeOwnerGroups(
      [patentGroup("Small Co", 1)],
      [markGroup("Big Co", 40), markGroup("Medium Co", 5)],
    );
    expect(merged.map((g) => g.displayName)).toEqual(["Big Co", "Medium Co", "Small Co"]);
  });

  it("gives every candidate a live, round-trippable entity id", () => {
    const merged = mergeOwnerGroups(
      [patentGroup("Halcyon Tech, Inc.", 24)],
      [markGroup("Instagram, LLC", 12)],
    );

    for (const candidate of toLiveCandidates(merged, "x")) {
      expect(isLiveEntityId(candidate.entityId)).toBe(true);
      // The profile lookup slices the key back off this id, so it must survive.
      expect(candidate.entityId).toContain(normalizeOwnerName(candidate.title));
    }
  });

  it("labels a company found in both registers as both", () => {
    const merged = mergeOwnerGroups([patentGroup("Both Co", 2)], [markGroup("Both Co", 3)]);
    const [candidate] = toLiveCandidates(merged, "Both Co");

    expect(candidate!.entityTypeLabel).toBe("Patent applicant & trademark owner");
    expect(candidate!.recordHint).toBe("2 US patent applications · 3 US trademark records");
    expect(candidate!.matchStrength).toBe("high");
  });

  it("counts a mark once when it matches both the owner and mark search", () => {
    // Searching "Halcyon" hits the owner "Halcyon Tech, Inc." AND the mark
    // "HALCYON" it owns. Counting that serial twice would inflate the card.
    const rows = [
      { serial_number: "97194516", word_mark: "HALCYON", owner_name: "Halcyon Tech, Inc." },
      {
        serial_number: "99339282",
        word_mark: "RANSOMWARE DEFEATED",
        owner_name: "Halcyon Tech, Inc.",
      },
    ];
    const groups = groupTrademarkOwners({ hits: rows });

    expect(groups).toHaveLength(1);
    expect(groups[0]!.marks).toBe(2);
  });

  it("ignores rows with no serial number when counting owners", () => {
    const groups = groupTrademarkOwners({
      hits: [
        { serial_number: "1", word_mark: "A", owner_name: "Real Co" },
        { word_mark: "B", owner_name: "Real Co" },
      ],
    });
    expect(groups[0]!.marks).toBe(1);
  });
});
