/**
 * The source disclosure is prop describing its own coverage, so a wrong line
 * there is a false claim about where the numbers came from.
 *
 * This caught a real one: after trademarks went live the default-mode
 * disclosure still read "USPTO TSDR is not configured — trademark records are
 * seeded demo data" and "USPTO publishes no API that lists a company's
 * trademarks from an owner name". Both were false, and both appeared on the
 * deployed app beside real marks retrieved from the real register.
 */
import { describe, expect, it } from "vitest";
import { type SourceCapabilityFlags, sourceNotes } from "./source-status";

const caps = (over: Partial<SourceCapabilityFlags> = {}): SourceCapabilityFlags => ({
  usptoPatents: false,
  usptoTrademarkStatus: false,
  entityResolution: false,
  trademarkIndex: true,
  ...over,
});

const all = (flags: SourceCapabilityFlags, demo: boolean) => sourceNotes(flags, demo).join(" ");

describe("source disclosure", () => {
  it("never calls trademarks seeded, in any configuration", () => {
    // Trademark discovery needs no credential, so it is live every time.
    for (const demo of [true, false]) {
      for (const patents of [true, false]) {
        const text = all(caps({ usptoPatents: patents }), demo);
        expect(text, `demo=${demo} patents=${patents}`).not.toMatch(
          /trademark records are seeded/i,
        );
        expect(text).not.toMatch(/trademark portfolios cannot be assembled live/i);
      }
    }
  });

  it("says trademarks are live and where to verify them", () => {
    for (const demo of [true, false]) {
      const text = all(caps(), demo);
      expect(text).toMatch(/trademarks are searched/i);
      expect(text).toMatch(/TSDR/);
    }
  });

  it("describes patents by whether the key is actually configured", () => {
    expect(all(caps({ usptoPatents: true }), true)).toMatch(
      /live from the USPTO Open Data Portal/i,
    );
    expect(all(caps({ usptoPatents: false }), true)).toMatch(/not configured/i);
    expect(all(caps({ usptoPatents: false }), true)).toMatch(/seeded demo data/i);
  });

  it("never claims a non-US register was searched", () => {
    for (const demo of [true, false]) {
      const text = all(caps(), demo);
      expect(text).toMatch(/EUIPO/);
      expect(text).toMatch(/not connected/i);
    }
  });

  it("never presents records as seeded when seeded data is off", () => {
    // Saying "seeded data is switched off" is correct and useful; claiming any
    // record IS seeded would not be, because none is being shown.
    const liveOnly = all(caps({ usptoPatents: true }), false);
    expect(liveOnly).not.toMatch(/are seeded/i);
    expect(liveOnly).not.toMatch(/seeded demo data/i);
    expect(liveOnly).not.toMatch(/come from the seeded dataset/i);

    // With seeded data on, the mixture has to be stated outright.
    expect(all(caps(), true)).toMatch(/seeded/i);
  });

  it("states the patent gap plainly when nothing at all can be searched", () => {
    // No key and no seeded data: the screen would otherwise be silently empty.
    const text = all(caps({ usptoPatents: false }), false);
    expect(text).toMatch(/no patent records can be retrieved at all/i);
  });
});
