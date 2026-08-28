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
import { UNCONFIGURED_STATUS, type SourceCapabilityFlags, sourceNotes } from "./source-status";

const caps = (over: Partial<SourceCapabilityFlags> = {}): SourceCapabilityFlags => ({
  usptoPatents: false,
  usptoTrademarkStatus: false,
  entityResolution: false,
  trademarkIndex: true,
  trademarkIndexKeyed: true,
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

  /*
   * THIS TEST USED TO REQUIRE THE DEFECT. It was called "says trademarks are
   * live and where to verify them" and asserted `/TSDR/` — so the sentence
   * § Where a reader is never sent forbids was being HELD IN PLACE by a test,
   * and the sentence was false besides: a mark opens `/mark/{serial}` here, and
   * has since the record sheet shipped.
   *
   * `research.test.ts` made the same mistake once, pinning the phrase "adapter
   * is configured". A test may assert the FACT a note has to carry. It may not
   * assert the words, or it becomes the reason the words cannot be fixed.
   */
  it("says the trademark count is a floor, and sends nobody elsewhere", () => {
    const text = all(caps());
    // The fact: this is what the search returned, not what the register holds.
    expect(text).toMatch(/floor/i);
    // And the reader is not pointed off Bird to check it.
    expect(text).not.toMatch(/links? to (tsdr|uspto)/i);
  });

  it("describes patents by whether they were actually reached", () => {
    expect(all(caps({ usptoPatents: true }))).toMatch(/live from the USPTO Open Data Portal/i);
    expect(all(caps({ usptoPatents: false }))).toMatch(/could not be reached/i);
    // And says what a zero means, so it cannot be read as a finding.
    expect(all(caps({ usptoPatents: false }))).toMatch(/not checked, not none/i);
    /*
      NEVER IN PROP'S OWN TERMS. "USPTO patent search is not configured" told a
      reader about prop's plumbing, which they can neither act on nor should be
      shown — see § operator detail. The gap is stated; the reason is not.
    */
    expect(all(caps({ usptoPatents: false }))).not.toMatch(/not configured|api key|credential/i);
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
    // Nothing retrieved and no seeded data: the screen would otherwise be
    // silently empty, which is the failure rule 6 exists to prevent.
    const text = all(caps({ usptoPatents: false }));
    expect(text).toMatch(/no patent records were retrieved/i);
    expect(text).toMatch(/try again/i);
  });

  /*
   * The open tier is a real, invisible coverage gap: without a key the index
   * caps a page at 10 records, so a 402-mark portfolio comes back as a sample.
   * Nothing on screen distinguishes a sample from a portfolio, which makes this
   * exactly the kind of limit that has to be stated in words.
   */
  it("states the open-tier cap only when the index is unkeyed", () => {
    expect(all(caps({ trademarkIndexKeyed: false }))).toMatch(/without a key/i);
    expect(all(caps({ trademarkIndexKeyed: true }))).not.toMatch(/without a key/i);
  });

  it("never describes a limit a keyed deployment does not have", () => {
    // Claiming a cap that is not in force misreports coverage in the other
    // direction — it invites a reader to distrust a total that is sound.
    const keyed = all(caps({ trademarkIndexKeyed: true, usptoPatents: true }));
    expect(keyed).not.toMatch(/1,000 requests/i);
    expect(keyed).not.toMatch(/caps a page/i);
  });

  /*
   * The logo credential is deliberately NOT in these notes. They are prop's
   * standing coverage statement and appear under a candidate list, a profile
   * and an empty result — none of which involve an uploaded image. A line about
   * a vision key there would describe a limit that does not apply to the
   * numbers it sits beside. The upload panel states it instead, where it bears
   * on what the reader is about to do.
   */
  it("keeps the logo credential out of the register coverage notes", () => {
    for (const flags of [caps(), caps({ usptoPatents: true, trademarkIndexKeyed: false })]) {
      expect(all(flags)).not.toMatch(/logo|vision|image/i);
    }
  });
});

describe("UNCONFIGURED_STATUS", () => {
  /*
   * This value is the placeholder while the real check is in flight, so every
   * flag on it has to read as "not known to be up". A `true` here would have a
   * screen claim a source was available before anything had been checked.
   */
  it("reports every source as unavailable, including logo vision", () => {
    const { notes, ...flags } = UNCONFIGURED_STATUS;
    expect(notes.length).toBeGreaterThan(0);
    expect(Object.values(flags).every((flag) => flag === false)).toBe(true);
  });

  /*
   * AND IT CARRIES NO VENDOR NAME, because the shape no longer has anywhere to
   * put one. This used to hold the labels so the consent step could print them;
   * prop does not tell anybody which companies it is built on, and the absence
   * of the field is what makes that impossible to undo by accident.
   */
  it("carries no field that could name a provider", () => {
    expect(Object.keys(UNCONFIGURED_STATUS)).not.toContain("visionProviders");
    expect(JSON.stringify(UNCONFIGURED_STATUS)).not.toMatch(/openai|google|anthropic|gemini/i);
  });

  it("has no field that could read as available", () => {
    // A guard for the NEXT field added here: the placeholder stands in while
    // the real check is in flight, so anything truthy on it is a claim prop has
    // not verified.
    for (const [name, value] of Object.entries(UNCONFIGURED_STATUS)) {
      if (name === "notes") continue;
      const empty = Array.isArray(value) ? value.length === 0 : value === false;
      expect(empty, `${name} must not read as available`).toBe(true);
    }
  });
});
