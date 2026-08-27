/**
 * NOT CHECKED IS NOT ZERO, on the panel where getting it wrong costs the most.
 *
 * A deployment with no EUIPO credential, or a request that did not complete,
 * must produce `undefined` — which the screen states as "not checked". An
 * empty landscape would tell somebody weighing a name across two jurisdictions
 * that the EU is clear when Bird never asked, and that is § Live sources rule
 * 6 broken where it does real damage.
 *
 * EUIPO is stubbed. Nothing here reaches a network: what is asserted is what
 * this module does with an answer, not any fact about the register.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SourceRecord } from "@/domain/types";

const searchEuipoTerm = vi.fn();
vi.mock("./euipo.server", () => ({ searchEuipoTerm }));

const { searchEuLandscape } = await import("./eu-landscape.server");

afterEach(() => {
  vi.clearAllMocks();
});

/*
  A WITHHELD OWNER IS STATED, NOT LEFT BLANK. `nativeOwnerName` is required on
  a `SourceRecord`, and the EU mapper writes "Not published by the register"
  for the rows EUIPO returns anonymously — invariant 6 keeps source-native
  values, and "the register said nothing" is itself a value worth carrying.
  The default here is blank only because these stubs are about COUNTING; what
  the real mapper writes is asserted in `euipo.test.ts`.
*/
const record = (id: string, mark: string, owner = ""): SourceRecord => ({
  id,
  entityId: "eu-landscape",
  register: "euipo-esearch",
  retrievedAt: "2026-08-27T00:00:00.000Z",
  url: `https://euipo.europa.eu/${id}`,
  assetType: "trademark",
  nativeJurisdiction: "EU",
  applicationNumber: id,
  title: mark,
  nativeOwnerName: owner,
  nativeStatus: "REGISTERED",
  resolvedStatus: "registered",
  niceClasses: ["009"],
  isDemo: false,
});

const answer = (over: Partial<Record<string, unknown>> = {}) => ({
  records: [record("1", "SPOTS")],
  coverage: { retrieved: 1, total: 1, truncated: false },
  skipped: 0,
  unresolvedStatuses: 0,
  unattributed: 0,
  cappedByProp: false,
  ...over,
});

describe("searchEuLandscape", () => {
  it("is NOT CHECKED when the register could not be asked", async () => {
    searchEuipoTerm.mockResolvedValue(undefined);
    await expect(searchEuLandscape("Spots")).resolves.toBeUndefined();
  });

  it("does not ask at all for a term too short to mean anything", async () => {
    await expect(searchEuLandscape("S")).resolves.toBeUndefined();
    expect(searchEuipoTerm).not.toHaveBeenCalled();
  });

  it("counts what the register returned", async () => {
    searchEuipoTerm.mockResolvedValue(answer());
    const result = await searchEuLandscape("Spots");
    expect(result?.marks).toHaveLength(1);
    expect(result?.retrieved).toBe(1);
  });

  /*
    THE TRUE DENOMINATOR IS THE THING THE US PATH HAS NEVER HAD. Markbase's
    `total_hits` saturates at 1000, so a US landscape can say what it counted
    and never how many exist. EUIPO answers with a real total, so a partial
    count can say so as a fact rather than an inference.
  */
  it("carries the register's own total and calls a partial read truncated", async () => {
    searchEuipoTerm.mockResolvedValue(
      answer({ coverage: { retrieved: 1, total: 214, truncated: true } }),
    );
    const result = await searchEuLandscape("Spots");
    expect(result?.total).toBe(214);
    expect(result?.truncated).toBe(true);
  });

  it("is also truncated when Bird's own page cap stopped the walk", async () => {
    searchEuipoTerm.mockResolvedValue(answer({ cappedByProp: true }));
    expect((await searchEuLandscape("Spots"))?.truncated).toBe(true);
  });

  /*
    UNDER CLIENT CREDENTIALS EUIPO USUALLY WITHHOLDS THE OWNER, so those rows
    are KEPT and counted — the mark exists and its status is reliable, only who
    holds it is missing. Dropping them would under-report the register; not
    saying so would let an empty owner column read as "nobody owns these".
  */
  it("keeps rows whose owner the register withheld, and reports how many", async () => {
    searchEuipoTerm.mockResolvedValue(
      answer({
        records: [record("1", "SPOTS"), record("2", "SPOTS", "Acme SA")],
        coverage: { retrieved: 2, total: 2, truncated: false },
        unattributed: 1,
      }),
    );
    const result = await searchEuLandscape("Spots");
    expect(result?.marks).toHaveLength(2);
    expect(result?.unattributed).toBe(1);
  });
});
