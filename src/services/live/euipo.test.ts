/**
 * What the EU mapper must not get wrong.
 *
 * The rules under test are the ones where a mistake would report something
 * false about a right rather than merely look untidy: a live registration
 * filed as dead, an unknown status folded into "dead", a class number that
 * silently splits into two columns, and a term with punctuation in it turning
 * one query into several.
 */
import { describe, expect, it } from "vitest";
import {
  euipoCoverage,
  parseNiceClasses,
  quoteRsql,
  resolveEuipoStatus,
  toEuipoRecords,
  toIsoDate,
  verbalElementQuery,
  withNiceClass,
} from "./euipo";
import { euipoAwkwardRows, euipoSearchExample } from "./__fixtures__/euipo-search";

const AT = "2026-08-24T12:00:00.000Z";
const map = (r: Parameters<typeof toEuipoRecords>[0]) =>
  toEuipoRecords(r, { entityId: "eu-test", retrievedAt: AT });

describe("resolveEuipoStatus", () => {
  it("reads a registration as registered", () => {
    expect(resolveEuipoStatus("REGISTERED").status).toBe("registered");
  });

  /*
   * THE TRAP. Both of these say "pending" and only one is a live right.
   * A cancellation ACTION against a registration does not end it — the action
   * may fail — so filing it as dead would report an enforceable mark as gone.
   * An application under opposition is the mirror image: not yet a right.
   */
  it("keeps a mark under cancellation alive, and one under opposition pending", () => {
    expect(resolveEuipoStatus("CANCELLATION_PENDING").status).toBe("registered");
    expect(resolveEuipoStatus("OPPOSITION_PENDING").status).toBe("pending");
  });

  it("never reads an unknown status as dead", () => {
    // The enum is closed today and vocabularies grow. `undetermined` is a real
    // bucket; "cancelled" would be a false statement about a live right.
    expect(resolveEuipoStatus("SOME_FUTURE_STATE").status).toBe("unknown");
    expect(resolveEuipoStatus("").status).toBe("unknown");
    expect(resolveEuipoStatus(undefined).status).toBe("unknown");
  });

  it("keeps the register's own word, made readable", () => {
    expect(resolveEuipoStatus("REMOVED_FROM_REGISTER").label).toBe("Removed from register");
  });

  it("maps every published status to something other than unknown", () => {
    // The eighteen values the schema declares. If EUIPO adds one, this list is
    // where the gap should be noticed rather than in a landscape count.
    const published = [
      "RECEIVED",
      "UNDER_EXAMINATION",
      "APPLICATION_PUBLISHED",
      "REGISTRATION_PENDING",
      "REGISTERED",
      "WITHDRAWN",
      "REFUSED",
      "OPPOSITION_PENDING",
      "APPEALED",
      "CANCELLATION_PENDING",
      "CANCELLED",
      "SURRENDERED",
      "EXPIRED",
      "APPEALABLE",
      "START_OF_OPPOSITION_PERIOD",
      "ACCEPTANCE_PENDING",
      "ACCEPTED",
      "REMOVED_FROM_REGISTER",
    ];
    for (const value of published) {
      expect(resolveEuipoStatus(value).status, value).not.toBe("unknown");
    }
  });
});

describe("values", () => {
  it("takes an ISO date and refuses anything that is not one", () => {
    expect(toIsoDate("1997-02-10")).toBe("1997-02-10");
    expect(toIsoDate("1997-00-10")).toBeUndefined();
    expect(toIsoDate("19970210")).toBeUndefined();
    expect(toIsoDate("")).toBeUndefined();
  });

  /*
   * EUIPO publishes integers, prop stores zero-padded strings, and the class
   * filter compares on the string. Without the pad, `33` and `033` are two
   * classes and one of them matches nothing.
   */
  it("pads a class to the width the rest of prop compares on", () => {
    expect(parseNiceClasses([33])).toEqual(["033"]);
    expect(parseNiceClasses([9, 35, 42])).toEqual(["009", "035", "042"]);
    expect(parseNiceClasses([])).toBeUndefined();
    // 0 and 46 are not Nice classes. Padding them would invent one.
    expect(parseNiceClasses([0, 46])).toBeUndefined();
  });
});

describe("the RSQL query", () => {
  /*
   * A mark can contain a comma, a semicolon and a space — all three are RSQL
   * operators. Unquoted, "HEY, YOU" asks for two alternatives rather than one
   * phrase, which is the multi-word failure `matchTerm` already paid for once.
   */
  it("quotes the term, so punctuation cannot become an operator", () => {
    expect(quoteRsql("HEY, YOU")).toBe("'HEY, YOU'");
    expect(quoteRsql("it's")).toBe("'it\\'s'");
    expect(verbalElementQuery("HEY, YOU")).toBe(
      "wordMarkSpecification.verbalElement=='*HEY, YOU*'",
    );
  });

  it("narrows to a class, and ignores one that is not a class", () => {
    const q = verbalElementQuery("SPOTS");
    expect(withNiceClass(q, "033")).toBe(`${q};niceClasses==33`);
    expect(withNiceClass(q, undefined)).toBe(q);
    expect(withNiceClass(q, "000")).toBe(q);
    expect(withNiceClass(q, "999")).toBe(q);
  });
});

describe("toEuipoRecords", () => {
  it("maps EUIPO's own published example", () => {
    const { records, skipped } = map(euipoSearchExample);
    expect(skipped).toBe(0);
    expect(records).toHaveLength(1);

    const row = records[0]!;
    expect(row.register).toBe("euipo-esearch");
    expect(row.assetType).toBe("trademark");
    expect(row.nativeJurisdiction).toBe("EM");
    expect(row.applicationNumber).toBe("000984401");
    expect(row.title).toBe("White wine");
    expect(row.resolvedStatus).toBe("registered");
    expect(row.filingDate).toBe("1997-02-10");
    expect(row.registrationDate).toBe("1998-10-28");
    expect(row.niceClasses).toEqual(["033"]);
    expect(row.isDemo).toBe(false);
  });

  /*
   * An EUTM keeps ONE number from application to registration. Inventing a
   * second identifier would give the dedup key two values for one right.
   */
  it("never synthesises a registration number", () => {
    expect(map(euipoSearchExample).records[0]!.registrationNumber).toBeUndefined();
  });

  /*
   * THE ANONYMISATION, WHICH IS THE FLOW RATHER THAN THE DATA. EUIPO's own
   * example carries an applicant with an identifier and no name. Prop keeps
   * the row — the landscape asks whether a mark exists, not who owns it — and
   * says which of "no owner" and "not published" happened.
   */
  it("keeps an unattributed row and counts it, rather than dropping or inventing", () => {
    const { records, unattributed } = map(euipoSearchExample);
    expect(unattributed).toBe(1);
    expect(records[0]!.nativeOwnerName).toBe("Not published by the register");
  });

  it("uses the applicant name when the register does publish one", () => {
    const named = map(euipoAwkwardRows).records.find((r) => r.applicationNumber === "018692868");
    expect(named?.nativeOwnerName).toBe("Example Holdings B.V.");
  });

  it("drops a figurative mark with no words, and reports the drop", () => {
    const { records, skipped } = map(euipoAwkwardRows);
    expect(skipped).toBe(1);
    expect(records.some((r) => r.applicationNumber === "018000001")).toBe(false);
  });

  it("counts a Madrid designation of the EU as an EU right", () => {
    const madrid = map(euipoAwkwardRows).records.find((r) => r.applicationNumber === "W01234567");
    expect(madrid?.nativeJurisdiction).toBe("EM");
    expect(madrid?.resolvedStatus).toBe("registered");
  });

  it("reports an unmapped status rather than burying it", () => {
    const { records, unresolvedStatuses } = map(euipoAwkwardRows);
    expect(unresolvedStatuses).toBe(1);
    const odd = records.find((r) => r.applicationNumber === "018000003");
    expect(odd?.resolvedStatus).toBe("unknown");
  });

  it("leaves a missing date absent instead of inventing one", () => {
    const undated = map(euipoAwkwardRows).records.find((r) => r.applicationNumber === "018000004");
    expect(undated?.filingDate).toBeUndefined();
    expect(undated?.registrationDate).toBeUndefined();
  });
});

describe("euipoCoverage", () => {
  /*
   * The one thing this register can do that the US index cannot: state a TRUE
   * denominator. Markbase saturates at 1000, so a US landscape can only ever
   * report what it counted. Here "how many exist" and "how many we read" are
   * both knowable, so `truncated` is a fact rather than an inference.
   */
  it("states the register's real total, and whether the page held all of it", () => {
    const complete = euipoCoverage(euipoSearchExample, 1);
    expect(complete).toEqual({ retrieved: 1, total: 1, truncated: false });

    const partial = euipoCoverage(euipoAwkwardRows, 6);
    expect(partial).toEqual({ retrieved: 6, total: 94, truncated: true });
  });

  it("claims no total when the response carried none", () => {
    expect(euipoCoverage({ trademarks: [] }, 0)).toEqual({
      retrieved: 0,
      total: undefined,
      truncated: false,
    });
  });
});
