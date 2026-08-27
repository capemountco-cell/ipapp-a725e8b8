import { describe, expect, it } from "vitest";
import {
  canonicalAdds,
  collapseRepeatedName,
  dayBucket,
  exactTime,
  groupByDay,
  relativeTime,
  shortDate,
  visibleAliases,
  statusAdds,
  shortenTyped,
} from "./display";
import type { EntityAlias } from "@/domain/types";

/* A fixed instant, so every rule below is asserted rather than observed. */
const NOW = new Date(2026, 7, 23, 15, 0, 0); // 23 Aug 2026, 15:00 local
const at = (y: number, m: number, d: number, h = 12, min = 0, sec = 0) =>
  new Date(y, m, d, h, min, sec).toISOString();

describe("dayBucket", () => {
  it("files the same calendar day under today, whatever the hour", () => {
    expect(dayBucket(at(2026, 7, 23, 0, 1), NOW)).toBe("today");
    expect(dayBucket(at(2026, 7, 23, 23, 59), NOW)).toBe("today");
  });

  it("files the previous calendar day under yesterday, not 24 hours", () => {
    // 16 hours earlier, but a different day — a reader reads days.
    expect(dayBucket(at(2026, 7, 22, 23, 0), NOW)).toBe("yesterday");
  });

  it("files anything older under earlier", () => {
    expect(dayBucket(at(2026, 7, 21), NOW)).toBe("earlier");
    expect(dayBucket(at(2025, 0, 1), NOW)).toBe("earlier");
  });

  it("treats a clock-skewed future stamp as today rather than crashing", () => {
    expect(dayBucket(at(2026, 7, 25), NOW)).toBe("today");
  });
});

describe("groupByDay", () => {
  /* The eight rows from the shipped screen, newest first, as the store holds them. */
  const rows = [
    { id: "media-temple", at: at(2026, 7, 23, 11) },
    { id: "pixate", at: at(2026, 7, 23, 10) },
    { id: "pixatel", at: at(2026, 7, 23, 9) },
    { id: "staytooned", at: at(2026, 7, 22, 16) },
    { id: "godaddy", at: at(2026, 7, 22, 15) },
    { id: "halcyon-tech", at: at(2026, 7, 21, 18) },
    { id: "yolo", at: at(2026, 7, 21, 12) },
    { id: "halcyon-technologies", at: at(2026, 7, 21, 9) },
  ];

  it("splits into today / yesterday / earlier and keeps the store's order", () => {
    expect(
      groupByDay(rows, NOW).map(([bucket, rowsIn]) => [bucket, rowsIn.map((r) => r.id)]),
    ).toEqual([
      ["today", ["media-temple", "pixate", "pixatel"]],
      ["yesterday", ["staytooned", "godaddy"]],
      ["earlier", ["halcyon-tech", "yolo", "halcyon-technologies"]],
    ]);
  });

  it("omits an empty bucket so no heading sits over nothing", () => {
    const onlyOld = rows.filter((r) => r.id.startsWith("halcyon") || r.id === "yolo");
    expect(groupByDay(onlyOld, NOW).map(([bucket]) => bucket)).toEqual(["earlier"]);
    expect(groupByDay([], NOW)).toEqual([]);
  });
});

describe("shortDate", () => {
  it("omits the current year and states any other", () => {
    expect(shortDate(at(2026, 7, 21), NOW)).toBe("Aug 21");
    expect(shortDate(at(2025, 7, 21), NOW)).toBe("Aug 21, 2025");
  });
});

describe("relativeTime", () => {
  it("counts minutes, then hours, then days", () => {
    expect(relativeTime(at(2026, 7, 23, 14, 46), NOW)).toBe("14 minutes ago");
    expect(relativeTime(at(2026, 7, 23, 14, 59, 30), NOW)).toBe("moments ago");
    expect(relativeTime(at(2026, 7, 22, 21, 0), NOW)).toBe("18 hours ago");
    expect(relativeTime(at(2026, 7, 21, 15, 0), NOW)).toBe("2 days ago");
  });

  it("says yesterday rather than a rounded hour count across a day boundary", () => {
    expect(relativeTime(at(2026, 7, 22, 10, 0), NOW)).toBe("yesterday");
  });

  it("singularises", () => {
    expect(relativeTime(at(2026, 7, 23, 14, 59), NOW)).toBe("1 minute ago");
    expect(relativeTime(at(2026, 7, 23, 14, 0), NOW)).toBe("1 hour ago");
  });

  it("falls back to a date once a week has passed", () => {
    expect(relativeTime(at(2026, 7, 10), NOW)).toBe("Aug 10");
  });

  it("never reports a future stamp as a negative age", () => {
    expect(relativeTime(at(2026, 7, 23, 15, 30), NOW)).toBe("just now");
  });
});

describe("exactTime", () => {
  it("keeps a full stamp for the title the relative form hides", () => {
    expect(exactTime(at(2026, 7, 22, 21, 5))).toContain("2026");
  });
});

describe("canonicalAdds", () => {
  it("is false when the canonical name only respells the display name", () => {
    // The header printed both of these, one under the other.
    expect(canonicalAdds("GoDaddy Media Temple Inc.", "GoDaddy Media Temple Inc.")).toBe(false);
    expect(canonicalAdds("GoDaddy Media Temple Inc.", "GODADDY MEDIA TEMPLE, INC.")).toBe(false);
  });

  it("is true when the canonical name is a different company name", () => {
    expect(canonicalAdds("Media Temple", "GoDaddy Media Temple Inc.")).toBe(true);
  });
});

describe("visibleAliases", () => {
  const legal = (value: string): EntityAlias => ({ value, kind: "legal" });

  it("collapses the register's two spellings of one alias onto its first", () => {
    const result = visibleAliases("GoDaddy Media Temple Inc.", [
      legal("Media Temple, Inc."),
      legal("MEDIA TEMPLE, INC."),
    ]);
    // Source-native spelling survives — invariant 6 — so it is the first
    // recorded one and not a normalized reconstruction.
    expect(result.values).toEqual(["Media Temple, Inc."]);
    expect(result.sharedKind).toBe("legal");
  });

  it("drops an alias that only repeats the entity's own name", () => {
    expect(
      visibleAliases("Halcyon Tech, Inc.", [legal("HALCYON TECH INC"), legal("Halcyon Labs")])
        .values,
    ).toEqual(["Halcyon Labs"]);
  });

  it("reports no shared kind when the kinds differ, so the caller tags them", () => {
    const result = visibleAliases("Alphabet Inc.", [
      { value: "Google LLC", kind: "former" },
      { value: "Nest Labs", kind: "brand" },
    ]);
    expect(result.values).toEqual(["Google LLC", "Nest Labs"]);
    expect(result.sharedKind).toBeUndefined();
  });

  /*
    `normalizeOwnerName` strips legal forms, so "Google Inc." and "Google" are
    ONE alias to it and the display collapses them. That is the behaviour this
    module wants — a reader gains nothing from seeing a name printed twice with
    and without its suffix — and it is asserted rather than assumed because it
    is the normalizer's rule, not this module's, and it could change there.
  */
  it("collapses an alias that differs from another only by its legal form", () => {
    const result = visibleAliases("Alphabet Inc.", [
      { value: "Google Inc.", kind: "former" },
      { value: "Google", kind: "brand" },
    ]);
    expect(result.values).toEqual(["Google Inc."]);
    expect(result.sharedKind).toBe("former");
  });

  it("is empty rather than undefined when nothing survives", () => {
    expect(visibleAliases("Pixate, Inc.", [legal("PIXATE INC")])).toEqual({
      values: [],
      sharedKind: undefined,
    });
  });
});

/**
 * A name the REGISTER printed twice, not one prop's layout repeated.
 *
 * USPTO's applicant field carries the doubling, and prop passed it through to
 * a back link and a button that both read "APPLE INC. APPLE INC.".
 */
describe("collapseRepeatedName", () => {
  it("collapses a name the register doubled", () => {
    expect(collapseRepeatedName("APPLE INC. APPLE INC.")).toBe("APPLE INC.");
    expect(collapseRepeatedName("Microsoft Corporation Microsoft Corporation")).toBe(
      "Microsoft Corporation",
    );
  });

  it("compares the halves normalized, and keeps the FIRST spelling", () => {
    // One doubling in two spellings. Invariant 6: what survives is a string
    // some register actually printed, not a normalized reconstruction.
    expect(collapseRepeatedName("Apple Inc. APPLE INC.")).toBe("Apple Inc.");
  });

  it("leaves a real name alone", () => {
    expect(collapseRepeatedName("Halcyon Tech, Inc.")).toBe("Halcyon Tech, Inc.");
    expect(collapseRepeatedName("Deux Deux Ltd")).toBe("Deux Deux Ltd");
    // Two words that happen to repeat is a plausible brand, so it is not
    // touched — at least two words a side is what makes this safe.
    expect(collapseRepeatedName("Hubba Hubba")).toBe("Hubba Hubba");
  });

  it("does not collapse two DIFFERENT companies that happen to sit together", () => {
    expect(collapseRepeatedName("Apple Inc. Beats Electronics")).toBe(
      "Apple Inc. Beats Electronics",
    );
  });

  it("trims without otherwise changing the value", () => {
    expect(collapseRepeatedName("  Halcyon Tech, Inc.  ")).toBe("Halcyon Tech, Inc.");
    expect(collapseRepeatedName("")).toBe("");
  });
});

describe("what the register's wording adds to the pill", () => {
  /*
   * EVERY RECORD SURFACE SAID ITS STATUS TWICE AND A LANDSCAPE ROW SAID IT
   * THREE TIMES. The pill is the summary; this decides whether the register's
   * own string is a second fact or the same one again.
   */
  it("drops a wording that is only the pill's own word", () => {
    expect(statusAdds("Registered", "registered")).toBeUndefined();
    expect(statusAdds("  ABANDONED ", "abandoned")).toBeUndefined();
  });

  it("keeps the qualifier when the register adds one", () => {
    expect(statusAdds("Abandoned — Failure to Respond", "abandoned")).toBe("Failure to Respond");
    expect(statusAdds("Cancelled - Section 8", "cancelled")).toBe("Section 8");
  });

  it("keeps the register's own casing, because Bird did not write it", () => {
    // Display may collapse a repetition; it may not restyle a register value.
    expect(statusAdds("Abandoned — Failure to Respond", "abandoned")).not.toBe(
      "failure to respond",
    );
  });

  it("keeps a wording that shares no lead with the pill", () => {
    // The two USPTO phrasings that defeat keyword matching, and the reason the
    // second line exists at all.
    expect(statusAdds("Renewed Post Reg.", "registered")).toBe("Renewed Post Reg.");
    expect(statusAdds("Section 8 and 15 — Accepted and acknowledged", "registered")).toBe(
      "Section 8 and 15 — Accepted and acknowledged",
    );
  });

  it("does not chop a word that merely starts the same way", () => {
    // "Abandonment notice" is its own sentence, not "Abandoned" plus a
    // qualifier — stripping the lead would leave "ment notice".
    expect(statusAdds("Abandonment notice mailed", "abandoned")).toBe("Abandonment notice mailed");
  });

  it("returns nothing for a record the register left blank", () => {
    expect(statusAdds(undefined, "registered")).toBeUndefined();
    expect(statusAdds("   ", "registered")).toBeUndefined();
  });
});

describe("shortenTyped", () => {
  it("drops the scheme from an address", () => {
    // A history row has one line, and eight characters every URL carries were
    // pushing the path that identifies it off the end.
    expect(shortenTyped("https://news.bloomberglaw.com/ip-law/jpmorgan")).toBe(
      "news.bloomberglaw.com/ip-law/jpmorgan",
    );
    expect(shortenTyped("http://example.com/")).toBe("example.com");
  });

  it("leaves anything that is not an address alone", () => {
    expect(shortenTyped("Helion Energy, Inc.")).toBe("Helion Energy, Inc.");
    expect(shortenTyped("RE47,533")).toBe("RE47,533");
    // Not a scheme, so not touched — a mark may legitimately contain a slash.
    expect(shortenTyped("AC/DC")).toBe("AC/DC");
  });
});
