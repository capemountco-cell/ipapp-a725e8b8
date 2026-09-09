/**
 * Guards on what the panel counts.
 *
 * Two of these are about a lie the screen could tell rather than about a
 * calculation: `NOT_RECORDED` is what every failure path returns, and it must
 * never be mistakable for a quiet day; and `storableTerm` decides which inputs
 * are kept at all.
 *
 * The third is a drift guard. `prop_record_event` validates the kind against
 * its OWN copy of the list — reaching a handler must not be the same as being
 * able to seed arbitrary categories into a table a screen groups by — so the
 * two copies are checked against each other here rather than trusted.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  EVENT_KINDS,
  NOT_RECORDED,
  describeLogoAllowance,
  isEventKind,
  seriesBars,
  storableTerm,
  type LogoAllowanceHealth,
} from "./events";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

describe("event kinds", () => {
  it("matches the list the SQL function validates against", () => {
    const sql = readFileSync(path.join(root, "supabase/migrations/0013_prop_events.sql"), "utf8");
    const clause = sql.slice(sql.indexOf("when p_kind in ("));
    const listed = clause.slice(0, clause.indexOf(")")).match(/'([a-z]+)'/g) ?? [];
    const inSql = listed.map((quoted) => quoted.replaceAll("'", ""));

    // `other` is the fallback the function ASSIGNS, so it is deliberately not
    // in the SQL's accepted list while still being a kind the panel can render.
    expect([...inSql].sort()).toEqual(EVENT_KINDS.filter((k) => k !== "other").sort());
  });

  it("accepts only kinds it declares", () => {
    expect(isEventKind("entity")).toBe(true);
    expect(isEventKind("other")).toBe(true);
    expect(isEventKind("dropped-a-table")).toBe(false);
  });
});

describe("NOT_RECORDED", () => {
  it("is never mistakable for a quiet period", () => {
    // `recorded: false` is the whole contract. A failure that returned
    // `{recorded: true, total: 0}` would tell an operator nobody used the
    // product today — § Live sources rule 6, broken by a dashboard.
    expect(NOT_RECORDED.recorded).toBe(false);
    expect(NOT_RECORDED.total).toBe(0);
    expect(NOT_RECORDED.series).toEqual([]);
    expect(NOT_RECORDED.terms).toEqual([]);
  });
});

describe("storableTerm", () => {
  it("normalizes so one term is one row in a ranking", () => {
    expect(storableTerm("entity", "  Orkut ")).toBe("orkut");
  });

  it("keeps no term for an input prop refused to search", () => {
    // `unsupported` is the branch prop takes when it has read the address and
    // will not search it — a social profile, most often. The count of refusals
    // is still recorded; the address is not.
    expect(storableTerm("unsupported", "https://instagram.com/someone")).toBeUndefined();
  });

  it("drops an empty term rather than storing a blank row", () => {
    expect(storableTerm("entity", "   ")).toBeUndefined();
  });

  it("caps a pasted wall of text", () => {
    expect(storableTerm("entity", "x".repeat(400))).toHaveLength(120);
  });
});

describe("seriesBars", () => {
  it("scales to the tallest bucket", () => {
    expect(
      seriesBars(
        [
          { at: "a", n: 5 },
          { at: "b", n: 10 },
        ],
        50,
      ),
    ).toEqual([25, 50]);
  });

  it("draws an empty bucket as nothing, not as a short bar", () => {
    // A bucket with no searches is a real zero. A proportional floor would
    // render it as a stub and imply activity that did not happen.
    expect(
      seriesBars(
        [
          { at: "a", n: 0 },
          { at: "b", n: 8 },
        ],
        40,
      ),
    ).toEqual([0, 40]);
  });

  it("returns a flat row rather than dividing by zero on an empty window", () => {
    expect(seriesBars([{ at: "a", n: 0 }], 40)).toEqual([0]);
  });
});

/**
 * The claim path, which the count beside it cannot speak for.
 *
 * The logo search refused every upload while `prop_logo_searches` answered
 * normally, because the count is read off the table with the service key and
 * the claim goes through a function with the publishable one. Each of these
 * four states refuses a visitor identically and needs a different repair, so
 * the sentence has to tell them apart.
 */
describe("describeLogoAllowance", () => {
  const healthy: LogoAllowanceHealth = {
    claimFunction: true,
    anonMayClaim: true,
    table: true,
    anonymousShape: true,
  };

  it("does not report an unread check as an inability to claim", () => {
    // § Live sources rule 6 on the operator's own screen: the health function
    // is itself one of the things a half-applied migration leaves out.
    expect(describeLogoAllowance(undefined)).toMatch(/could not be read/i);
    expect(describeLogoAllowance(undefined)).not.toMatch(/re-running/i);
  });

  it("names the migration for each way the claim path can be missing", () => {
    expect(describeLogoAllowance({ ...healthy, table: false })).toMatch(/0004_/);
    expect(describeLogoAllowance({ ...healthy, anonymousShape: false })).toMatch(/0004_/);
    expect(describeLogoAllowance({ ...healthy, claimFunction: false })).toMatch(/0005_/);
    expect(describeLogoAllowance({ ...healthy, anonMayClaim: false })).toMatch(/0005_/);
  });

  it("calls out the state where the count looks healthy and every upload refuses", () => {
    // The one an operator would otherwise chase in the client for a week.
    expect(describeLogoAllowance({ ...healthy, claimFunction: false })).toMatch(
      /count beside it reads normally/i,
    );
  });

  it("says nothing about a repair when a visitor can claim", () => {
    expect(describeLogoAllowance(healthy)).not.toMatch(/re-running/i);
    expect(describeLogoAllowance(healthy)).toMatch(/can claim/i);
  });
});
