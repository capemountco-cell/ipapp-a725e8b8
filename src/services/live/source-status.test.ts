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

const all = (flags: SourceCapabilityFlags) => sourceNotes(flags).join(" ");

describe("source disclosure", () => {
  it("never calls trademarks seeded, in any configuration", () => {
    // Trademark discovery needs no credential, so it is live every time.
    {
      for (const patents of [true, false]) {
        const text = all(caps({ usptoPatents: patents }));
        expect(text, `patents=${patents}`).not.toMatch(/trademark records are seeded/i);
        expect(text).not.toMatch(/trademark portfolios cannot be assembled live/i);
      }
    }
  });

  it("says trademarks are live and where to verify them", () => {
    {
      const text = all(caps());
      expect(text).toMatch(/trademarks are searched/i);
      expect(text).toMatch(/TSDR/);
    }
  });

  it("describes patents by whether the key is actually configured", () => {
    expect(all(caps({ usptoPatents: true }))).toMatch(/live from the USPTO Open Data Portal/i);
    expect(all(caps({ usptoPatents: false }))).toMatch(/not configured/i);
    // And says what a zero means, so it cannot be read as a finding.
    expect(all(caps({ usptoPatents: false }))).toMatch(/not checked, not none/i);
  });

  it("never claims a non-US register was searched", () => {
    {
      const text = all(caps());
      expect(text).toMatch(/EUIPO/);
      expect(text).toMatch(/not connected/i);
    }
  });

  it("never describes any record as seeded, because none is", () => {
    for (const patents of [true, false]) {
      const text = all(caps({ usptoPatents: patents }));
      expect(text, `patents=${patents}`).not.toMatch(/seeded/i);
      expect(text).not.toMatch(/demo/i);
    }
  });

  it("states the patent gap plainly when nothing at all can be searched", () => {
    // No key and no seeded data: the screen would otherwise be silently empty.
    const text = all(caps({ usptoPatents: false }));
    expect(text).toMatch(/no patent records can be retrieved/i);
  });
});
