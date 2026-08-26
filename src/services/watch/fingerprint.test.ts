/**
 * What counts as a change, and what prop says about it.
 *
 * THIS IS THE FILE THAT DECIDES WHETHER A NOTIFICATION IS HONEST. Waking
 * somebody is a claim about the register, and the two ways to get it wrong are
 * opposite: too broad and a reformatted field wakes them at 3am, too narrow and
 * the registration they were waiting for goes past in silence.
 */
import { describe, expect, it } from "vitest";
import type { IpAsset } from "@/domain/types";
import { describeChange, fingerprintOf, readFingerprint, watchedFacts } from "./fingerprint";

const asset = (over: Partial<IpAsset>): IpAsset =>
  ({
    id: "a1",
    entityId: "e1",
    type: "trademark",
    title: "FITSTAR",
    status: "pending",
    statusBucket: "pending",
    nativeStatuses: [{ register: "uspto-tsdr", value: "Live/Pending" }],
    jurisdiction: "US",
    recordedOwnerId: undefined,
    assertedOwnerIds: [],
    originalOwnerId: undefined,
    authoritativeIdentifier: "99897981",
    applicationNumber: "99897981",
    relatedAssetIds: [],
    confidence: "medium",
    lastVerifiedAt: "2026-08-26T00:00:00.000Z",
    sourceRecordIds: ["r1"],
    assignmentIds: [],
    statusEvents: [],
    discrepancyIds: [],
    hasOwnershipConflict: false,
    isDemo: false,
    ...over,
  }) as IpAsset;

describe("what a fingerprint is measured over", () => {
  /*
   * THE FIELDS THAT DO NOT MOVE MUST NOT BE IN IT. A retrieval timestamp
   * changes on every single check, so including it would report every record as
   * changed every six hours — the loudest possible version of getting this
   * wrong.
   */
  it("ignores when the record was retrieved", () => {
    const a = fingerprintOf(asset({ lastVerifiedAt: "2026-01-01T00:00:00.000Z" }));
    const b = fingerprintOf(asset({ lastVerifiedAt: "2026-08-26T12:00:00.000Z" }));
    expect(a).toBe(b);
  });

  it("ignores the goods and services recitation and the classes", () => {
    const a = fingerprintOf(asset({ goodsAndServices: "Clothing", niceClasses: ["025"] }));
    const b = fingerprintOf(
      asset({ goodsAndServices: "Clothing, namely tops", niceClasses: ["025", "041"] }),
    );
    expect(a).toBe(b);
  });

  /*
   * AND A RESPELLING OF THE OWNER IS NOT AN ASSIGNMENT. USPTO hands the same
   * company back with inconsistent casing — the defect the landscape's `owners`
   * map already paid for once — and a notification saying the owner changed
   * because of it would be a false alarm about the most alarming thing here.
   */
  it("does not read a change of casing as a change of owner", () => {
    expect(fingerprintOf(asset({}), "APPLE INC.")).toBe(fingerprintOf(asset({}), "Apple Inc."));
  });

  it("does read a real change of owner", () => {
    expect(fingerprintOf(asset({}), "APPLE INC.")).not.toBe(
      fingerprintOf(asset({}), "BEATS ELECTRONICS, LLC"),
    );
  });

  /*
   * THE REGISTER'S OWN WORDING IS PART OF IT, because prop's five buckets
   * deliberately collapse states USPTO distinguishes. "Section 8 accepted" and
   * "Renewed" are both `active` and are different events — § Markbase.
   */
  it("notices a wording change inside one normalized bucket", () => {
    const before = fingerprintOf(
      asset({
        status: "registered",
        nativeStatuses: [{ register: "uspto-tsdr", value: "Registered" }],
      }),
    );
    const after = fingerprintOf(
      asset({
        status: "registered",
        nativeStatuses: [{ register: "uspto-tsdr", value: "Renewed Post Reg." }],
      }),
    );
    expect(before).not.toBe(after);
  });

  it("notices an application gaining a registration number", () => {
    expect(fingerprintOf(asset({}))).not.toBe(
      fingerprintOf(asset({ registrationNumber: "7654321" })),
    );
  });

  it("takes the latest status event's date, not the first", () => {
    const facts = watchedFacts(
      asset({
        statusEvents: [
          { id: "1", at: "2025-03-01", code: "630", description: "x" },
          { id: "2", at: "2026-07-04", code: "700", description: "y" },
        ] as IpAsset["statusEvents"],
      }),
    );
    expect(facts.statusChangedOn).toBe("2026-07-04");
  });

  it("round-trips through a stored fingerprint", () => {
    const facts = watchedFacts(asset({ registrationNumber: "7654321" }), "APPLE INC.");
    expect(
      readFingerprint(fingerprintOf(asset({ registrationNumber: "7654321" }), "APPLE INC.")),
    ).toEqual(facts);
  });

  it("reads nothing out of a fingerprint it cannot parse", () => {
    expect(readFingerprint(undefined)).toBeUndefined();
    expect(readFingerprint("garbage")).toBeUndefined();
  });
});

describe("what prop says changed", () => {
  const fp = (over: Partial<IpAsset>, owner?: string) => fingerprintOf(asset(over), owner);

  it("says nothing at all when nothing moved", () => {
    expect(describeChange(fp({}), fp({}))).toBeUndefined();
  });

  /*
   * NO PREVIOUS STATE IS NOT A CHANGE. The first successful read of a watch
   * establishes the baseline; announcing it would tell somebody their record
   * had moved on the day they started watching it.
   */
  it("says nothing when there was no previous state to compare", () => {
    expect(describeChange(undefined, fp({}))).toBeUndefined();
  });

  it("leads with the status when the status moved", () => {
    const note = describeChange(fp({}), fp({ status: "registered" }));
    expect(note).toMatch(/^Status moved from pending to registered\./);
  });

  /*
   * AND SAYS IT ONCE. Naming the bucket move and then the register's wording
   * for the same event is the duplicate-fact defect the profile header paid
   * for — so the wording line only appears when the bucket did NOT move.
   */
  it("does not also restate the register's wording for the same move", () => {
    const note =
      describeChange(
        fp({
          status: "pending",
          nativeStatuses: [{ register: "uspto-tsdr", value: "Live/Pending" }],
        }),
        fp({
          status: "registered",
          nativeStatuses: [{ register: "uspto-tsdr", value: "Registered" }],
        }),
      ) ?? "";
    expect(note).toMatch(/Status moved/);
    expect(note).not.toMatch(/The register now records/);
  });

  it("names the register's own wording when the bucket held still", () => {
    const note = describeChange(
      fp({
        status: "registered",
        nativeStatuses: [{ register: "uspto-tsdr", value: "Registered" }],
      }),
      fp({
        status: "registered",
        nativeStatuses: [{ register: "uspto-tsdr", value: "Renewed Post Reg." }],
      }),
    );
    expect(note).toBe("The register now records it as Renewed post reg..");
  });

  it("calls out a registration number arriving", () => {
    expect(describeChange(fp({}), fp({ registrationNumber: "7654321" }))).toContain(
      "registration number 7654321",
    );
  });

  /*
   * AN OWNER CHANGE IS A RECORD CHANGE, NOT A SALE. prop compares normalized
   * keys and knows only that the register now records somebody else — not that
   * anything was assigned, and § Out of scope forbids the conclusion.
   */
  it("reports an owner change without claiming anything was sold", () => {
    const note = describeChange(fp({}, "APPLE INC."), fp({}, "BEATS ELECTRONICS, LLC")) ?? "";
    expect(note).toBe("The recorded owner changed.");
    expect(note).not.toMatch(/sold|assign|acquir|transfer/i);
  });

  /*
   * NEVER A LEGAL CONCLUSION. "Registered" is what USPTO published; "your mark
   * is protected" is a judgement on evidence prop does not hold.
   */
  it("never tells the reader what the change means for them", () => {
    const notes = [
      describeChange(fp({}), fp({ status: "registered" })),
      describeChange(fp({}), fp({ status: "cancelled" })),
      describeChange(fp({}), fp({ registrationNumber: "7654321" })),
      describeChange(fp({}, "APPLE INC."), fp({}, "OTHER CO")),
    ].join(" ");
    expect(notes).not.toMatch(/protect|safe|risk|expired now|you should|act now|lost|free/i);
  });

  it("still says something for a change it has no sentence for", () => {
    const note = describeChange(fp({}), fp({ registrationDate: "2026-08-01" }));
    expect(note).toBeTruthy();
  });
});
