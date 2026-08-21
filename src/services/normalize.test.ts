import { describe, expect, it } from "vitest";
import { fixtureOwners } from "./live/__fixtures__/profiles";
import {
  bucketForStatus,
  dedupKey,
  normalizeIdentifier,
  normalizeJurisdiction,
  normalizeOwnerName,
  normalizeStatus,
  resolveStatus,
} from "./normalize";

describe("status normalization", () => {
  it("maps register status variants onto one normalized status", () => {
    expect(normalizeStatus("REGISTERED")).toBe("registered");
    expect(normalizeStatus("Registered")).toBe("registered");
    expect(normalizeStatus("Registered — Sec. 8 accepted")).toBe("registered");
    expect(normalizeStatus("Protected")).toBe("registered");

    expect(normalizeStatus("GRANTED — IN FORCE")).toBe("granted");
    expect(normalizeStatus("Patented")).toBe("granted");

    expect(normalizeStatus("PENDING — UNDER EXAMINATION")).toBe("pending");
    expect(normalizeStatus("PUBLISHED — INTERNATIONAL PHASE")).toBe("pending");
    expect(normalizeStatus("OPPOSITION PENDING")).toBe("pending");

    expect(normalizeStatus("NOTICE OF ALLOWANCE ISSUED")).toBe("allowed");
    expect(normalizeStatus("ABANDONED — FAILURE TO RESPOND")).toBe("abandoned");
    expect(normalizeStatus("CANCELLED — SECTION 8")).toBe("cancelled");
    expect(normalizeStatus("EXPIRED — TERM ENDED")).toBe("expired");
  });

  it("falls back to unknown rather than guessing", () => {
    expect(normalizeStatus("")).toBe("unknown");
    expect(normalizeStatus("¯\\_(ツ)_/¯")).toBe("unknown");
  });

  it("buckets every normalized status", () => {
    expect(bucketForStatus("registered")).toBe("active");
    expect(bucketForStatus("granted")).toBe("active");
    expect(bucketForStatus("pending")).toBe("pending");
    expect(bucketForStatus("allowed")).toBe("pending");
    expect(bucketForStatus("abandoned")).toBe("inactive");
    expect(bucketForStatus("cancelled")).toBe("inactive");
    expect(bucketForStatus("expired")).toBe("inactive");
    // Deliberately NOT inactive: a status we could not resolve is not a dead
    // right, and reporting it as one would understate a live portfolio.
    expect(bucketForStatus("unknown")).toBe("undetermined");
  });

  it("never reports a right as active when any source calls it terminal", () => {
    expect(resolveStatus(["REGISTERED", "CANCELLED — SECTION 8"])).toBe("cancelled");
    expect(resolveStatus(["GRANTED — IN FORCE", "EXPIRED"])).toBe("expired");
    expect(bucketForStatus(resolveStatus(["REGISTERED", "ABANDONED"]))).toBe("inactive");
  });

  it("prefers the most advanced state among non-terminal ones", () => {
    expect(resolveStatus(["NEW APPLICATION FILED", "REGISTERED"])).toBe("registered");
    expect(resolveStatus(["PENDING — UNDER EXAMINATION", "NOTICE OF ALLOWANCE"])).toBe("allowed");
    expect(resolveStatus([])).toBe("unknown");
  });
});

describe("owner-name normalization", () => {
  it("collapses formatting and legal-form variants of the same owner", () => {
    const expected = "veyra opco";
    expect(normalizeOwnerName("Veyra OpCo, LLC")).toBe(expected);
    expect(normalizeOwnerName("VEYRA OPCO, LLC")).toBe(expected);
    expect(normalizeOwnerName("Veyra Opco L.L.C.")).toBe(expected);
    expect(normalizeOwnerName("  veyra   opco  llc ")).toBe(expected);
  });

  it("keeps genuinely different legal persons apart", () => {
    expect(normalizeOwnerName("Veyra OpCo, LLC")).not.toBe(
      normalizeOwnerName("Veyra Holdings, Inc."),
    );
    expect(normalizeOwnerName("Halcyon Labs, Inc.")).not.toBe(
      normalizeOwnerName("Halcyon Brewing Company"),
    );
  });

  it("strips stacked suffixes", () => {
    expect(normalizeOwnerName("Fernwood Systems Corporation")).toBe("fernwood systems");
    expect(normalizeOwnerName("Veyra EMEA Limited")).toBe("veyra emea");
  });

  it("agrees with every normalizedKey declared in the demo dataset", () => {
    for (const owner of fixtureOwners()) {
      expect(normalizeOwnerName(owner.name)).toBe(owner.normalizedKey);
      for (const alias of owner.aliases) {
        expect(normalizeOwnerName(alias)).toBe(owner.normalizedKey);
      }
    }
  });
});

describe("jurisdiction and identifier normalization", () => {
  it("maps register jurisdiction codes to one canonical label", () => {
    expect(normalizeJurisdiction("US")).toBe("United States");
    expect(normalizeJurisdiction("united states")).toBe("United States");
    expect(normalizeJurisdiction("EU")).toBe("European Union");
    expect(normalizeJurisdiction("GB")).toBe("United Kingdom");
    expect(normalizeJurisdiction("PCT")).toBe("PCT (WIPO)");
  });

  it("ignores identifier punctuation when comparing", () => {
    expect(normalizeIdentifier("DEMO-AP-179,024")).toBe(normalizeIdentifier("demo ap 179024"));
  });
});

describe("dedup key", () => {
  it("prefers the registration number as the authoritative identifier", () => {
    const key = dedupKey({
      assetType: "trademark",
      jurisdiction: "US",
      applicationNumber: "DEMO-TM-441007",
      registrationNumber: "DEMO-RG-612088",
    });
    expect(key.identifier).toBe("DEMO-RG-612088");
    expect(key.assetId).toBe("tm-us-demorg612088");
  });

  it("falls back to the application number before the right issues", () => {
    const key = dedupKey({
      assetType: "trademark",
      jurisdiction: "US",
      applicationNumber: "DEMO-TM-468220",
    });
    expect(key.identifier).toBe("DEMO-TM-468220");
  });

  it("separates the same identifier in different jurisdictions or types", () => {
    const us = dedupKey({ assetType: "trademark", jurisdiction: "US", registrationNumber: "X-1" });
    const eu = dedupKey({ assetType: "trademark", jurisdiction: "EU", registrationNumber: "X-1" });
    const patent = dedupKey({ assetType: "patent", jurisdiction: "US", registrationNumber: "X-1" });
    expect(us.key).not.toBe(eu.key);
    expect(us.key).not.toBe(patent.key);
  });
});
