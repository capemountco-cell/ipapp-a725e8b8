/**
 * Status resolution is where a trademark adapter is most likely to be quietly
 * wrong, and being wrong here means telling someone a live mark is dead.
 *
 * Codes under test are the ones that appear in real portfolios — captured from
 * live vendor responses for two companies, not chosen to suit the table.
 */
import { describe, expect, it } from "vitest";
import { bucketForStatus, normalizeStatus } from "../normalize";
import { TM_STATUS_CODES, resolveTrademarkStatusCode } from "./tm-status-codes";

/** Every code observed across the Halcyon Tech and Nike live responses. */
const OBSERVED = [
  "601",
  "602",
  "604",
  "606",
  "610",
  "622",
  "630",
  "640",
  "641",
  "654",
  "661",
  "681",
  "688",
  "700",
  "701",
  "702",
  "710",
  "711",
  "733",
  "783",
  "800",
  "900",
];

describe("trademark status codes", () => {
  it("resolves every code seen in real portfolios", () => {
    const unrecognised = OBSERVED.filter((c) => resolveTrademarkStatusCode(c).unrecognised);
    // 622 "Misassigned Serial Number" is genuinely indeterminate and is mapped
    // as such on purpose; anything else unrecognised means the table has a hole.
    expect(unrecognised).toEqual([]);
  });

  it("never reports an unresolved status as a dead right", () => {
    // The costly error. `undetermined` says "we could not tell"; `inactive`
    // asserts the right is gone.
    for (const code of ["999", "12345", "", undefined]) {
      const resolved = resolveTrademarkStatusCode(code);
      expect(resolved.status).toBe("unknown");
      expect(bucketForStatus(resolved.status)).toBe("undetermined");
      expect(bucketForStatus(resolved.status)).not.toBe("inactive");
    }
  });

  it("keeps live applications out of the inactive bucket", () => {
    // Each of these is a mark still in prosecution. Bucketing any as inactive
    // would understate a portfolio with rights that are very much alive.
    for (const code of ["630", "640", "641", "654", "661", "681", "688", "733", "783"]) {
      const { status } = resolveTrademarkStatusCode(code);
      expect(bucketForStatus(status), `code ${code}`).toBe("pending");
    }
  });

  /*
   * The withdrawal block, 689–694, is the worst trap in the whole table and it
   * shipped unmapped: 692 fell into the gap between the publication range
   * (…687) and the registration range (700…), so a real prosecution event
   * surfaced on screen as "not recognised".
   *
   * Every one of these pulls an application BACK into prosecution — out of
   * allowance, out of publication, out of registration. The right is alive. Two
   * of them contain a word that says the opposite.
   */
  it("keeps the 689–694 withdrawals in prosecution rather than killing them", () => {
    for (const code of ["689", "690", "692", "693", "694"]) {
      const resolved = resolveTrademarkStatusCode(code);
      expect(resolved.unrecognised, `code ${code}`).toBe(false);
      expect(bucketForStatus(resolved.status), `code ${code}`).toBe("pending");
    }
  });

  it("would have reported the withdrawals as dead rights without the code table", () => {
    // Prove the trap: "Withdrawn from publication" hits the WITHDRAWN rule and
    // "Notice of Allowance-Cancelled" hits the CANCELLED rule, and both of
    // those are terminal — so the keyword path buries a live application.
    for (const code of ["690", "692", "694"]) {
      const resolved = resolveTrademarkStatusCode(code);
      expect(bucketForStatus(normalizeStatus(resolved.label)), `code ${code} wording`).toBe(
        "inactive",
      );
      expect(bucketForStatus(resolved.status), `code ${code}`).toBe("pending");
    }
  });

  it("buckets registrations active and terminations inactive", () => {
    for (const code of ["700", "701", "702", "800"]) {
      expect(bucketForStatus(resolveTrademarkStatusCode(code).status), `code ${code}`).toBe(
        "active",
      );
    }
    for (const code of ["601", "602", "604", "606", "710", "711", "900"]) {
      expect(bucketForStatus(resolveTrademarkStatusCode(code).status), `code ${code}`).toBe(
        "inactive",
      );
    }
  });

  it("beats the keyword normalizer on the codes whose wording misleads", () => {
    // The reason codes map directly rather than through normalize.ts: for each
    // of these, the official wording sends the keyword rules somewhere else.
    const traps = [
      { code: "733", correct: "pending", viaWords: "granted" }, // "Fourth Extension — Granted"
      { code: "681", correct: "pending", viaWords: "registered" }, // "Publication/Registration review complete"
      { code: "783", correct: "pending", viaWords: "unknown" }, // "…Cancellation decided…"
    ] as const;

    for (const { code, correct, viaWords } of traps) {
      const resolved = resolveTrademarkStatusCode(code);
      expect(resolved.status, `code ${code}`).toBe(correct);
      // Prove the trap is real: the same words through the keyword rules differ.
      expect(normalizeStatus(resolved.label), `code ${code} wording`).toBe(viaWords);
      expect(normalizeStatus(resolved.label)).not.toBe(resolved.status);
    }
  });

  it("would have reported two pending marks as active without the code table", () => {
    // 733 and 681 are the dangerous pair — the wording puts a mark still in
    // prosecution into the ACTIVE bucket, overstating what the owner holds.
    for (const code of ["733", "681"]) {
      const resolved = resolveTrademarkStatusCode(code);
      expect(bucketForStatus(resolved.status), `code ${code}`).toBe("pending");
      expect(bucketForStatus(normalizeStatus(resolved.label)), `code ${code} wording`).toBe(
        "active",
      );
    }
  });

  it("labels a derived code as derived, and never invents USPTO wording", () => {
    const derived = resolveTrademarkStatusCode("643");
    expect(derived.derived).toBe(true);
    expect(derived.label).toContain("643");
    // A range match states the range, not a sentence nobody published.
    expect(derived.label).toMatch(/office action/);

    const exact = resolveTrademarkStatusCode("700");
    expect(exact.derived).toBe(false);
    expect(exact.label).toBe("Registered");
  });

  it("has no table entry that disagrees with its own range", () => {
    // A verified entry may legitimately differ from its range (688 is `allowed`
    // inside a `pending` range). What must not happen is a live/dead flip.
    const deadly = (s: string) => bucketForStatus(s as never) === "inactive";
    for (const [code, entry] of Object.entries(TM_STATUS_CODES)) {
      const viaRange = resolveTrademarkStatusCode(`${Number(code)}`);
      if (entry.status === "unknown") continue;
      expect(deadly(entry.status), `code ${code}`).toBe(deadly(viaRange.status));
    }
  });
});
