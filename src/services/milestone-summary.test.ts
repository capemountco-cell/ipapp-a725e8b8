import { describe, expect, it } from "vitest";
import { TM_STATUS_CODES } from "./live/tm-status-codes";
import { CODES, GENERIC_MILESTONE, milestoneSummary } from "./milestone-summary";

describe("milestoneSummary", () => {
  it("keys on the register's own code before its wording", () => {
    // The code is what USPTO's own procedure is keyed on — invariant 6, and the
    // reason `nativeStatusCode` is carried at all. 686 is the publication code;
    // the first draft of this file had it as 681 and summarised a published
    // mark as somebody asking for more time to oppose it.
    const s = milestoneSummary("686", "Published for Opposition");
    expect(s).toContain("30 days");
    expect(s).toContain("37 CFR 2.101");
  });

  it("only claims codes the status table already defines", () => {
    /*
      THE GUARD THAT WOULD HAVE CAUGHT THE FIRST DRAFT. Every summary here is
      keyed on a USPTO status code, and `tm-status-codes.ts` is the one place
      that says what a code MEANS — verified against the register, and the
      module every status label in the product already resolves through.
      Authoring a second, remembered opinion about the same numbers is
      invariant 5 broken, and it shipped 681 and 686 swapped.
    */
    for (const code of Object.keys(CODES)) {
      expect(TM_STATUS_CODES[code], `status code ${code} is not in the status table`).toBeDefined();
    }
  });

  it("falls back to the wording when no code was published", () => {
    const s = milestoneSummary(undefined, "OPPOSITION INSTITUTED");
    expect(s).toContain("40 days");
    expect(s).toContain("37 CFR 2.106");
  });

  it("reads a final refusal before a plain one", () => {
    // Order matters: an ordinary response no longer moves a finally-refused
    // file, so offering that route would be the wrong answer confidently given.
    expect(milestoneSummary(undefined, "FINAL REFUSAL E-MAILED")).toContain("37 CFR 2.63(b)");
  });

  it("reads an extension of time before the opposition it precedes", () => {
    const s = milestoneSummary(undefined, "EXTENSION OF TIME TO OPPOSE FILED");
    expect(s).toContain("37 CFR 2.102");
    expect(s).not.toContain("40 days");
  });

  it("says only what is certain when it recognises neither", () => {
    expect(milestoneSummary("99999", "SOMETHING THE REGISTER INVENTED")).toBe(GENERIC_MILESTONE);
  });

  it("never names the register Bird retrieved from", () => {
    /*
      The line this replaces was "Status change recorded by uspto-tsdr." — a
      fact about the retrieval on a screen about somebody's mark. A reader
      cannot act on which system answered. § What a reader is never told.
    */
    const every = [
      milestoneSummary("681", ""),
      milestoneSummary("653", ""),
      milestoneSummary(undefined, "OPPOSITION INSTITUTED"),
      GENERIC_MILESTONE,
    ];
    for (const line of every) {
      expect(line).not.toMatch(/uspto-tsdr|markbase|recorded by/i);
    }
  });

  it("describes procedure and never advises", () => {
    // § Out of scope: what to do about a status is a legal decision on evidence
    // Bird does not hold. Every line states what the register's rules provide.
    const every = [
      milestoneSummary("602", ""),
      milestoneSummary("651", ""),
      milestoneSummary("681", ""),
      milestoneSummary(undefined, "OPPOSITION INSTITUTED"),
    ];
    for (const line of every) {
      expect(line).not.toMatch(/\byou should\b|\byou must\b|\bwe recommend\b|\bshould file\b/i);
    }
  });
});
