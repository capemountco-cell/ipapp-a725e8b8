/**
 * The "does this company hold this mark?" path.
 *
 * WHAT IT EXISTS FOR. Not every uploaded image is a logo, and the commonest
 * thing people paste is a screenshot. A TechCrunch article headed "Meta brings
 * Pocket, an app that lets you vibe-code and share games" carries a real IP
 * question in plain text — does Meta hold a US mark reading POCKET? — and
 * prop's first answer was to hunt for design codes in a page of body text and
 * report that USPTO's manual had no code for what it saw.
 *
 * The things worth pinning here are the two ways this could quietly lie: an
 * owner match that is too loose, and a sentence that turns "no recorded mark"
 * into "no rights".
 */
import { describe, expect, it } from "vitest";
import { normalizeOwnerName } from "../normalize";
import {
  bestMatch,
  describeHolding,
  matchOwner,
  questionsFrom,
  type MarkHolding,
} from "./mark-holders";

const holding = (over: Partial<MarkHolding> = {}): MarkHolding => ({
  brand: "Pocket",
  claimedOwner: "Meta",
  assets: [],
  owners: [],
  ...over,
});

describe("matchOwner", () => {
  it("calls an exact normalized match exact", () => {
    expect(matchOwner("7-ELEVEN, INC.", "7 Eleven", normalizeOwnerName)).toBe("exact");
    expect(matchOwner("Meta Platforms", "meta platforms, inc.", normalizeOwnerName)).toBe("exact");
  });

  it("calls a prefix POSSIBLE, never a match", () => {
    /*
     * THE WHOLE RISK OF THIS FEATURE, and why the answer is three-state.
     * A screenshot says "Meta". The register holds "Meta Platforms, Inc." AND
     * "Meta Materials Inc.". Both begin with the word; one is the company the
     * article meant and the other is a different business, and nothing in the
     * name decides it. A boolean has to guess, and the wrong guess puts a
     * confident "yes, they hold it" on screen naming an unrelated company.
     */
    expect(matchOwner("Meta Platforms, Inc.", "Meta", normalizeOwnerName)).toBe("possible");
    expect(matchOwner("Meta Materials Inc.", "Meta", normalizeOwnerName)).toBe("possible");
  });

  it("stays anchored on a word boundary", () => {
    // "meta" must never reach "metabolic", "pocket" never "pocketbook".
    expect(matchOwner("Metabolic Studio", "Meta", normalizeOwnerName)).toBe("none");
    expect(matchOwner("Pocketbook Press", "Pocket", normalizeOwnerName)).toBe("none");
  });

  it("refuses an empty name rather than matching everything", () => {
    expect(matchOwner("", "Meta", normalizeOwnerName)).toBe("none");
    expect(matchOwner("Meta Platforms", "", normalizeOwnerName)).toBe("none");
  });
});

describe("bestMatch", () => {
  it("prefers an exact match over a prefix one", () => {
    expect(bestMatch(["Meta Materials Inc.", "Meta"], "Meta", normalizeOwnerName)).toBe("exact");
  });

  it("reports possible when only prefixes are present", () => {
    expect(bestMatch(["Meta Platforms, Inc."], "Meta", normalizeOwnerName)).toBe("possible");
  });

  it("reports none when nothing answers to the name", () => {
    expect(bestMatch(["Read It Later, Inc."], "Meta", normalizeOwnerName)).toBe("none");
    expect(bestMatch([], "Meta", normalizeOwnerName)).toBe("none");
  });
});

describe("questionsFrom", () => {
  it("pairs each brand with the first organization read", () => {
    expect(questionsFrom({ brands: ["Pocket"], organizations: ["Meta"] })).toEqual([
      { brand: "Pocket", claimedOwner: "Meta" },
    ]);
  });

  it("asks about a brand with no company attached", () => {
    // A product shot may name a product and no maker. Still a real question:
    // who holds this name at all?
    expect(questionsFrom({ brands: ["Pocket"], organizations: [] })).toEqual([{ brand: "Pocket" }]);
  });

  it("drops a brand that IS the company name", () => {
    // "Does Meta hold a mark reading Meta" is not the question the picture
    // raised, and it costs a metered search to answer.
    expect(questionsFrom({ brands: ["Meta", "Pocket"], organizations: ["Meta"] })).toEqual([
      { brand: "Pocket", claimedOwner: "Meta" },
    ]);
  });

  it("asks nothing when no brand was legible", () => {
    expect(questionsFrom({ brands: [], organizations: ["Meta"] })).toEqual([]);
  });
});

describe("describeHolding", () => {
  const asset = (id: string) => ({ id }) as MarkHolding["assets"][number];

  it("says no recorded owner matches, when none does", () => {
    const text = describeHolding(
      holding({
        assets: [asset("a"), asset("b")],
        owners: ["Read It Later, Inc."],
        claimedOwnerMatch: "none",
      }),
    );

    expect(text).toMatch(/no recorded owner matches Meta/);
    expect(text).toContain("Read It Later, Inc.");
  });

  it("REFUSES to decide a prefix, and names the owners in question", () => {
    // The state a boolean would have had to guess at.
    const text = describeHolding(
      holding({
        assets: [asset("a")],
        owners: ["Meta Materials Inc."],
        claimedOwnerMatch: "possible",
        nearOwners: ["Meta Materials Inc."],
      }),
    );

    expect(text).toContain("Meta Materials Inc.");
    expect(text).toMatch(/may or may not be the same company/);
    expect(text).toMatch(/does not resolve that from a name alone/);
  });

  it("never turns a negative into a claim about RIGHTS", () => {
    /*
     * The line this must not cross. The register shows recorded marks; it does
     * not show subsidiaries filing under another name, licences, or common-law
     * use. "No recorded mark" and "no rights" are different sentences and only
     * the first is one prop can write.
     */
    const negative = describeHolding(
      holding({ assets: [asset("a")], owners: ["Someone Else"], claimedOwnerMatch: "none" }),
    );
    const empty = describeHolding(holding());

    expect(negative).toMatch(/subsidiary under another name, or licensed/);
    expect(empty).toMatch(/not a finding that the name is free/);
    for (const text of [negative, empty]) {
      expect(text).not.toMatch(/does not own|has no rights|is free to use/i);
    }
  });

  it("confirms a match plainly when the register does show one", () => {
    expect(
      describeHolding(
        holding({ assets: [asset("a")], owners: ["Meta"], claimedOwnerMatch: "exact" }),
      ),
    ).toMatch(/Meta is among the recorded owners/);
  });

  it("answers the no-company case without inventing one", () => {
    const text = describeHolding(
      holding({ claimedOwner: undefined, assets: [asset("a")], owners: ["Someone Else"] }),
    );

    expect(text).toMatch(/held by Someone Else/);
    expect(text).not.toMatch(/NOT among/);
  });

  it("reports a failed lookup as a failure, never as an empty register", () => {
    // A hole reported as "no marks found" is the misreport this codebase keeps
    // meeting from new directions.
    const text = describeHolding(holding({ error: "HTTP 429" }));

    expect(text).toMatch(/could not be searched/);
    expect(text).toMatch(/nothing here is a finding/);
  });

  it("counts one mark in the singular", () => {
    expect(
      describeHolding(holding({ assets: [asset("a")], owners: ["X"], claimedOwnerMatch: "none" })),
    ).toMatch(/1 US mark reading .* is recorded/);
    expect(
      describeHolding(
        holding({ assets: [asset("a"), asset("b")], owners: ["X"], claimedOwnerMatch: "none" }),
      ),
    ).toMatch(/2 US marks reading .* are recorded/);
  });
});

describe("the URL fallback", () => {
  const fromUrl = (url: string) => {
    const domain = /https?:\/\/(?:www\.)?([^/]+)/.exec(url)?.[1] ?? "";
    return domain ? (domain.split(".")[0] ?? "") : undefined;
  };

  it("names a company from a legible address when the image named none", () => {
    expect(
      questionsFrom(
        { brands: ["Pocket"], organizations: [], sourceUrl: "https://techcrunch.com/2026/08/20" },
        fromUrl,
      ),
    ).toEqual([{ brand: "Pocket", claimedOwner: "techcrunch" }]);
  });

  it("PREFERS a name written in the page over the domain", () => {
    /*
     * The ordering is the whole point. A domain names the PUBLISHER and the
     * article is about somebody else — pairing "Pocket" with TechCrunch instead
     * of Meta asks the register a question nobody had.
     */
    expect(
      questionsFrom(
        {
          brands: ["Pocket"],
          organizations: ["Meta"],
          sourceUrl: "https://techcrunch.com/2026/08/20",
        },
        fromUrl,
      ),
    ).toEqual([{ brand: "Pocket", claimedOwner: "Meta" }]);
  });

  it("asks without an owner when there is no name and no address", () => {
    expect(questionsFrom({ brands: ["Pocket"], organizations: [] }, fromUrl)).toEqual([
      { brand: "Pocket" },
    ]);
  });

  it("works with no resolver supplied at all", () => {
    expect(
      questionsFrom({ brands: ["Pocket"], organizations: [], sourceUrl: "https://x.com" }),
    ).toEqual([{ brand: "Pocket" }]);
  });
});
