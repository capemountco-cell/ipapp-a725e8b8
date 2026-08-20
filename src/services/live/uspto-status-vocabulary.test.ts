/**
 * Pins status normalization against the REAL USPTO vocabulary.
 *
 * The seeded dataset uses tidy status strings that a keyword matcher handles
 * easily. The live register does not: it says "RO PROCESSING COMPLETED-PLACED
 * IN STORAGE", "Awaiting TC Resp., Issue Fee Not Paid" and
 * "Publications -- Issue Fee Payment Verified".
 *
 * Every unmatched status falls to `unknown`, which buckets as inactive — so a
 * gap here silently reports live, prosecuting applications as dead rights and
 * understates a portfolio. The fixture is the actual vocabulary captured from
 * the live API, so this test fails if a rule regresses.
 */
import { describe, expect, it } from "vitest";
import fixture from "./__fixtures__/uspto-patent-statuses.json";
import { bucketForStatus, normalizeStatus } from "../normalize";
import type { AssetStatus } from "@/domain/types";

const statuses = fixture.statuses as Array<{ value: string; count: number }>;

/**
 * What each real status must normalize to. Reasoning for the non-obvious ones:
 *
 * - A rejection (final or otherwise) is PENDING: the applicant can still
 *   respond or appeal, so the right is alive.
 * - "Issue fee" states are ALLOWED: the application is past allowance and
 *   awaiting issue. Calling them granted would claim a patent that has not
 *   issued; calling them merely pending would understate them.
 * - PCT / receiving-office states are PENDING: an international application in
 *   progress is neither granted nor dead.
 * - "Provisional Application Expired" is EXPIRED and correctly inactive — a
 *   provisional lapses by design after 12 months.
 */
const EXPECTED: Record<string, AssetStatus> = {
  "Patented Case": "granted",
  "RO PROCESSING COMPLETED-PLACED IN STORAGE": "pending",
  "Provisional Application Expired": "expired",
  "Abandoned  --  Failure to Respond to an Office Action": "abandoned",
  "Docketed New Case - Ready for Examination": "pending",
  "Non Final Action Mailed": "pending",
  "Patent Expired Due to NonPayment of Maintenance Fees Under 37 CFR 1.362": "expired",
  "Response to Non-Final Office Action Entered and Forwarded to Examiner": "pending",
  "Notice of Allowance Mailed -- Application Received in Office of Publications": "allowed",
  "Final Rejection Mailed": "pending",
  "PCT - IPER (International Preliminary Examination Report) 409-416 Mailed": "pending",
  "Abandoned  --  Incomplete Application (Pre-examination)": "abandoned",
  "Abandoned  --  Failure to Pay Issue Fee": "abandoned",
  "Publications -- Issue Fee Payment Verified": "allowed",
  "Abandoned  --  After Examiner's Answer or Board of Appeals Decision": "abandoned",
  "Publications -- Issue Fee Payment Received": "allowed",
  "Expressly Abandoned  --  During Publication Process": "abandoned",
  "Advisory Action Mailed": "pending",
  "Expressly Abandoned  --  During Examination": "abandoned",
  "Notice of Appeal Filed": "pending",
  "On Appeal -- Awaiting Decision by the Board of Appeals": "pending",
  "PCT - International Search Report Mailed to IB": "pending",
  "Allowed -- Notice of Allowance Not Yet Mailed": "allowed",
  "Application Dispatched from Preexam, Not Yet Docketed": "pending",
  "Awaiting TC Resp., Issue Fee Not Paid": "allowed",
  "Board of Appeals Decision Rendered": "pending",
  "Non Final Action Counted, Not Yet Mailed": "pending",
  "Response after Final Action Forwarded to Examiner": "pending",
  "Abandonment for Failure to Correct Drawings/Oath/NonPub Request": "abandoned",
  "Appeal Brief (or Supplemental Brief) Entered and Forwarded to Examiner": "pending",
  "Application Undergoing Preexam Processing": "pending",
  "PCT - Dispatch to TC Chapter I case": "pending",
  "Sent to Classification contractor": "pending",
};

describe("USPTO patent status vocabulary", () => {
  it("covers the whole captured vocabulary, so the fixture cannot drift unnoticed", () => {
    expect(statuses.length).toBeGreaterThan(30);
    for (const { value } of statuses) {
      expect(EXPECTED, `no expectation recorded for "${value}"`).toHaveProperty(value);
    }
  });

  it.each(statuses.map((s) => [s.value] as const))("normalizes %s", (value) => {
    expect(normalizeStatus(value)).toBe(EXPECTED[value]);
  });

  it("leaves nothing in the live vocabulary as unknown", () => {
    const unknown = statuses.filter((s) => normalizeStatus(s.value) === "unknown");
    expect(
      unknown.map((s) => s.value),
      "unknown buckets as inactive, so these would be reported as dead rights",
    ).toEqual([]);
  });

  it("never reports a prosecuting application as inactive", () => {
    // The expensive mistake: an alive application counted as a dead right.
    const alive = statuses.filter((s) => {
      const expected = EXPECTED[s.value];
      return expected === "pending" || expected === "allowed";
    });
    expect(alive.length).toBeGreaterThan(10);
    for (const { value } of alive) {
      expect(bucketForStatus(normalizeStatus(value)), value).toBe("pending");
    }
  });

  it("never reports a dead right as active", () => {
    const dead = statuses.filter((s) => {
      const expected = EXPECTED[s.value];
      return expected === "abandoned" || expected === "expired" || expected === "cancelled";
    });
    expect(dead.length).toBeGreaterThan(5);
    for (const { value } of dead) {
      expect(bucketForStatus(normalizeStatus(value)), value).toBe("inactive");
    }
  });

  it("treats a rejection as still pending, not abandoned", () => {
    // A final rejection is appealable; reporting it dead understates the
    // portfolio and could mislead a decision about a competitor's position.
    expect(normalizeStatus("Final Rejection Mailed")).toBe("pending");
    expect(normalizeStatus("Non Final Action Mailed")).toBe("pending");
    expect(normalizeStatus("Advisory Action Mailed")).toBe("pending");
  });

  it("distinguishes allowed-and-awaiting-issue from granted", () => {
    // Claiming a patent that has not issued would be a false positive.
    for (const value of [
      "Notice of Allowance Mailed -- Application Received in Office of Publications",
      "Publications -- Issue Fee Payment Verified",
      "Allowed -- Notice of Allowance Not Yet Mailed",
    ]) {
      expect(normalizeStatus(value)).toBe("allowed");
      expect(bucketForStatus(normalizeStatus(value))).not.toBe("active");
    }
    expect(normalizeStatus("Patented Case")).toBe("granted");
    expect(bucketForStatus(normalizeStatus("Patented Case"))).toBe("active");
  });
});
