/**
 * prop shows only records it retrieved from a register. There is no seeded
 * dataset any more, so the guarantee is structural rather than a labelling
 * discipline — and these tests hold it that way.
 *
 * `isDemo` survives as the enforcement point. It costs one boolean and it is
 * what any future non-live source (a cache, a fixture, an offline mode) would
 * have to set, so removing it would leave nothing to stop such a source being
 * presented as freshly retrieved.
 */
import { describe, expect, it } from "vitest";
import { summarizeProvenance } from "./types";
import { fixtureSourceRecords, fixtureProfile } from "../services/live/__fixtures__/profiles";

describe("record provenance", () => {
  it("reports a set of retrieved records as live", () => {
    expect(summarizeProvenance([{ isDemo: false }, { isDemo: false }])).toEqual({
      demoRecords: 0,
      liveRecords: 2,
      mode: "live",
    });
  });

  it("reports mixed when any record is not live", () => {
    expect(summarizeProvenance([{ isDemo: true }, { isDemo: false }]).mode).toBe("mixed");
  });

  it("does not call an empty set demo", () => {
    // Nothing retrieved is not the same as something seeded. Calling it "demo"
    // would put a DEMO badge on an empty live result.
    expect(summarizeProvenance([]).mode).toBe("live");
  });

  it("carries no seeded record anywhere in the pipeline", () => {
    expect(fixtureSourceRecords.length).toBeGreaterThan(0);
    expect(fixtureSourceRecords.every((r) => r.isDemo === false)).toBe(true);

    const profile = fixtureProfile();
    expect(profile.provenance.mode).toBe("live");
    expect(profile.isDemo).toBe(false);
    expect(profile.assets.every((a) => a.isDemo === false)).toBe(true);
  });

  it("uses no DEMO- identifier, because no seeded record exists", () => {
    for (const record of fixtureSourceRecords) {
      for (const id of [record.applicationNumber, record.registrationNumber, record.id]) {
        expect(id ?? "").not.toMatch(/^DEMO-/);
      }
    }
  });
});
