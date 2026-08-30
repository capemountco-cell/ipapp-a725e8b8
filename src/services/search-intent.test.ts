import { describe, expect, it } from "vitest";

import {
  MAX_LIST_TERMS,
  companyFromDomain,
  readIntent,
  searchSubject,
  registrableDomain,
  readAssetIntent,
  suggestable,
} from "./search-intent";

describe("readIntent", () => {
  it("reads eight digits as a serial number", () => {
    const intent = readIntent("99129182");
    expect(intent.kind).toBe("serial");
    expect(intent.query).toBe("99129182");
  });

  it("reads seven digits as a serial number too", () => {
    expect(readIntent("7412345").kind).toBe("serial");
  });

  it("does not read a six-digit number as a serial", () => {
    // Serial numbers are seven or eight digits. Six is more likely a year
    // range, a street number, or a company someone named in figures.
    expect(readIntent("123456").kind).toBe("entity");
  });

  it("reads an explicitly marked registration number", () => {
    for (const text of ["reg 1234567", "Registration No. 1234567", "reg. #1234567"]) {
      const intent = readIntent(text);
      expect(intent.kind, text).toBe("registration");
      expect(intent.query, text).toBe("1234567");
    }
  });

  it("reads a URL as the company its domain names", () => {
    const intent = readIntent("https://www.buc-ees.com/locations");
    expect(intent.kind).toBe("url");
    // Hyphens become spaces: a domain cannot hold a space and a company name
    // usually does.
    expect(intent.query).toBe("buc ees");
  });

  it("reads a bare domain", () => {
    expect(readIntent("buc-ees.com").kind).toBe("url");
  });

  /*
   * ONE STORY IS NOT ONE COMPANY.
   *
   * Pasting this made prop announce "Searching the register for “techcrunch”,
   * the company the domain names." The piece is about Fizz suing Instacart and
   * Partiful over the FIZZ mark; TechCrunch is the publisher, and the one
   * company on that page nobody was asking about. Same rule the PLATFORMS guard
   * below already applies to a profile URL — the path is what proves it here.
   */
  it("reads an article address as a choice of names, not as its publisher", () => {
    const intent = readIntent(
      "https://techcrunch.com/2025/05/08/social-media-startup-fizz-sues-instacart-and-partiful-for-trademark-infringement-over-new-fizz-app/",
    );
    expect(intent.kind).toBe("article");
    // Nothing runs until a name is picked.
    expect(intent.query).toBe("");
    expect(intent.terms).toContain("fizz");
    expect(intent.terms).toContain("instacart");
    expect(intent.terms).toContain("partiful");
    // The publisher is offered LAST rather than dropped: a piece on a
    // publication's own site really might be about that publication.
    expect(intent.terms.at(-1)).toBe("techcrunch");
    expect(intent.reading).toMatch(/publisher, not what the piece is about/);
  });

  it("still reads a company's own pages as that company", () => {
    // The old behaviour is correct for every page whose domain names its owner,
    // and the article rule must not reach them.
    for (const text of ["buc-ees.com/locations", "https://stripe.com/pricing", "acme.com"]) {
      expect(readIntent(text).kind, text).toBe("url");
    }
  });

  it("refuses to name a company from a platform page", () => {
    /*
     * A platform host names the platform. Searching "instagram" for someone who
     * pasted a profile would return Instagram's own portfolio — a confident
     * wrong answer, which is worse than saying prop cannot tell.
     */
    const intent = readIntent("https://instagram.com/someburgerplace");
    expect(intent.kind).toBe("unsupported");
    expect(intent.query).toBe("");
    expect(intent.reading).toMatch(/cannot tell those apart/i);
    // The platform's own spelling, not the domain's — `companyFromDomain`
    // lowercases, which produced "a instagram page".
    expect(intent.reading).toContain("Instagram");
  });

  it("reads a comma-separated line as several searches", () => {
    const intent = readIntent("Nike, Adidas, Puma");
    expect(intent.kind).toBe("list");
    expect(intent.terms).toEqual(["Nike", "Adidas", "Puma"]);
  });

  it("reads ONE NAME PER LINE as several searches", () => {
    /*
     * How a list actually arrives — out of a spreadsheet column, a note, a
     * message. No company name contains a newline, so unlike the comma it
     * separates unconditionally and takes no exception.
     */
    const intent = readIntent("Fark\nGeocities\nExcite\nAsk jeeves");
    expect(intent.kind).toBe("list");
    expect(intent.terms).toEqual(["Fark", "Geocities", "Excite", "Ask jeeves"]);
  });

  it("KEEPS A MULTI-WORD NAME WHOLE, which is what the line break is for", () => {
    /*
     * The failure this rule exists to prevent. A single-line `<input>` replaces
     * every newline with a SPACE — measured in Chromium — and flattened to
     * spaces "Ask jeeves" is the same shape as "Excite Delicious": nothing
     * downstream, no rule and no model, can tell one name from two. The line
     * break is the evidence, and it only exists before the field sanitizes it.
     */
    const terms = readIntent("Excite\nDelicious\nAsk jeeves\nLive journal").terms;
    expect(terms).toEqual(["Excite", "Delicious", "Ask jeeves", "Live journal"]);
  });

  it("keeps the spelling and the order exactly as written", () => {
    // Nothing here re-capitalises. A name IS the search on this product, so a
    // tidied "Ask Jeeves" would be searching for a string nobody typed.
    const intent = readIntent("ratemypic\nAsk jeeves\nLYCOS");
    expect(intent.terms).toEqual(["ratemypic", "Ask jeeves", "LYCOS"]);
  });

  it("takes windows line endings and blank lines", () => {
    const intent = readIntent("Fark\r\n\r\nGeocities\r\n");
    expect(intent.terms).toEqual(["Fark", "Geocities"]);
  });

  it("does not treat a single wrapped line as a batch", () => {
    // One name with a stray newline round it is one search, like a trailing
    // comma is: the separator has to produce more than one real term.
    expect(readIntent("\nHalcyon Tech\n").kind).toBe("entity");
  });

  it("caps a long list and SAYS it capped", () => {
    /*
     * Each term is a full entity resolution against both registers. A list that
     * quietly lost its tail would be a partial answer presented as a complete
     * one — the failure this product is arranged to prevent.
     */
    const many = Array.from({ length: MAX_LIST_TERMS + 4 }, (_, i) => `Company ${i}`);
    const intent = readIntent(many.join(", "));
    expect(intent.terms).toHaveLength(MAX_LIST_TERMS);
    expect(intent.reading).toContain(String(many.length));
    expect(intent.reading).toMatch(/left out/i);
  });

  it("does not treat a trailing comma as a batch", () => {
    // A typo, not a request for two searches.
    expect(readIntent("Halcyon Tech,").kind).toBe("entity");
  });

  it("falls back to an entity search, which is the ordinary case", () => {
    const intent = readIntent("Halcyon Technologies");
    expect(intent.kind).toBe("entity");
    expect(intent.query).toBe("Halcyon Technologies");
  });

  it("keeps the raw text so a screen can offer to search it as typed", () => {
    // Every reinterpretation has to be correctable — a search that silently
    // changes what someone typed is one they cannot argue with.
    expect(readIntent("  buc-ees.com  ").raw).toBe("  buc-ees.com  ");
  });

  it("explains itself whenever it reinterprets the input", () => {
    for (const text of ["99129182", "buc-ees.com", "a, b", "reg 1234567"]) {
      expect(readIntent(text).reading, text).not.toBe("");
    }
    // …and stays quiet when it did not.
    expect(readIntent("Halcyon Tech").reading).toBe("");
  });

  it("handles an empty input without inventing a search", () => {
    const intent = readIntent("   ");
    expect(intent.query).toBe("");
    expect(intent.terms).toEqual([]);
  });

  it("does not read a sentence containing a dot as a URL", () => {
    expect(readIntent("Acme Inc. of Ohio").kind).toBe("entity");
  });
});

describe("suggestable", () => {
  it("offers mark suggestions for a plain name", () => {
    expect(suggestable("Halcyon Tech")).toBe(true);
  });

  it("does NOT offer them for a web address", () => {
    /*
     * This shipped broken once. A pasted Instagram link matched marks whose own
     * text contains "https" — a dropdown of unrelated abandoned applications
     * sitting on top of the sentence explaining that prop could not read the
     * link.
     */
    expect(suggestable("https://instagram.com/someburgerplace")).toBe(false);
    expect(suggestable("buc-ees.com")).toBe(false);
  });

  it("does not offer them for an address still being typed", () => {
    // No domain yet, so `readIntent` cannot see a URL — the scheme is what
    // gives it away.
    expect(suggestable("https://insta")).toBe(false);
    expect(suggestable("http://")).toBe(false);
  });

  it("does not offer them for a number or a list", () => {
    expect(suggestable("98029846")).toBe(false);
    expect(suggestable("reg 1234567")).toBe(false);
    expect(suggestable("Nike, Adidas")).toBe(false);
  });

  it("stays quiet on one character", () => {
    expect(suggestable("n")).toBe(false);
    expect(suggestable("  ")).toBe(false);
  });
});

describe("registrableDomain", () => {
  it("drops the protocol, host prefix and path", () => {
    expect(registrableDomain("https://shop.example.com/a/b?c=1")).toBe("example.com");
    expect(registrableDomain("www.example.com")).toBe("example.com");
  });

  it("keeps three labels for a known multi-part suffix", () => {
    // Taking two would leave "co.uk", which names nothing.
    expect(registrableDomain("https://shop.acme.co.uk/x")).toBe("acme.co.uk");
    expect(registrableDomain("brand.com.au")).toBe("brand.com.au");
  });

  it("returns undefined for something that is not a host", () => {
    expect(registrableDomain("nodots")).toBeUndefined();
  });
});

describe("companyFromDomain", () => {
  it("strips the suffix and separates the words", () => {
    expect(companyFromDomain("buc-ees.com")).toBe("buc ees");
    expect(companyFromDomain("acme-widgets.co.uk")).toBe("acme widgets");
  });

  it("keeps a subdomain that is part of the name", () => {
    expect(companyFromDomain("shop.acme.com")).toBe("shop acme");
  });

  it("rejects a name too short to search with", () => {
    expect(companyFromDomain("a.com")).toBeUndefined();
  });
});

describe("readAssetIntent", () => {
  it("finds the name inside a request for patents", () => {
    expect(readAssetIntent("Apple patents")).toEqual({ term: "Apple", asset: "patent" });
  });

  /*
   * THE KIND IS KEPT, WHERE IT USED TO BE PEELED OFF AND DROPPED. "design" was
   * matched only in order to be removed from the remainder, so the one word
   * saying which instrument somebody wanted was thrown away by the function
   * whose whole job is reading what they asked for.
   */
  it("keeps which kind of patent the qualifier named", () => {
    expect(readAssetIntent("iPod design patents")).toEqual({
      term: "iPod",
      asset: "patent",
      patentKind: "design",
    });
    expect(readAssetIntent("Tesla utility patents")).toEqual({
      term: "Tesla",
      asset: "patent",
      patentKind: "utility",
    });
  });

  it("claims no kind when the qualifier named none", () => {
    // Absent is a real answer — "patents", unnarrowed — not a missing one.
    expect(readAssetIntent("Apple patents")?.patentKind).toBeUndefined();
    expect(readAssetIntent("Apple US patents")?.patentKind).toBeUndefined();
  });

  /*
   * A mark really can be called DESIGN. The word counts as a qualifier only
   * because it sits inside a phrase this function has already decided is one,
   * and only when it sits AFTER the name.
   */
  it("does not read a kind out of the name itself", () => {
    expect(readAssetIntent("Design Within Reach patents")).toEqual({
      term: "Design Within Reach",
      asset: "patent",
    });
  });

  it("finds the name inside a request for marks", () => {
    expect(readAssetIntent("Nike trademarks")).toEqual({ term: "Nike", asset: "trademark" });
    expect(readAssetIntent("Nike trade marks")).toEqual({ term: "Nike", asset: "trademark" });
    expect(readAssetIntent("Adidas service mark")).toEqual({ term: "Adidas", asset: "trademark" });
  });

  /*
   * The guard that keeps this from eating real searches. PATENT and TRADEMARK
   * are both real marks, so the qualifier is only a qualifier when there is a
   * NAME in front of it.
   */
  it("leaves a bare asset word alone, because it is a name too", () => {
    expect(readAssetIntent("patents")).toBeUndefined();
    expect(readAssetIntent("patent")).toBeUndefined();
    expect(readAssetIntent("trademark")).toBeUndefined();
    expect(readAssetIntent("design patents")).toBeUndefined();
  });

  it("only matches WHOLE words, so a name that merely contains one survives", () => {
    expect(readAssetIntent("Patagonia")).toBeUndefined();
    expect(readAssetIntent("Patents Pending Inc")).toBeUndefined();
    expect(readAssetIntent("Trademarkia")).toBeUndefined();
  });

  it("says nothing about a leading form rather than guessing", () => {
    expect(readAssetIntent("patents held by Apple")).toBeUndefined();
  });
});

describe("readIntent, for a request naming a register", () => {
  it("searches the NAME and says the qualifier was read", () => {
    const intent = readIntent("iPod design patents");
    expect(intent.kind).toBe("entity");
    expect(intent.query).toBe("iPod");
    expect(intent.terms).toEqual(["iPod"]);
    expect(intent.reading).toContain("patents");
    /*
     * The kind stays `entity` — the search that runs is still the search for
     * the name — so `asset` is the only thing carrying "they asked about
     * patents" to the screen. Drop it and the panel silently stops rendering
     * while every other assertion here still passes.
     */
    expect(intent.asset).toBe("patent");
    // What was typed survives, so "search what I typed instead" still works.
    expect(intent.raw).toBe("iPod design patents");
  });

  it("leaves an ordinary name completely alone", () => {
    const intent = readIntent("Pixate");
    expect(intent.query).toBe("Pixate");
    expect(intent.reading).toBe("");
  });

  it("does not fire before the more specific kinds", () => {
    expect(readIntent("98029846").kind).toBe("serial");
    expect(readIntent("icq, aim, orkut").kind).toBe("list");
  });
});

describe("suggestable, once an input has been reinterpreted", () => {
  /*
   * The dropdown is absolutely positioned and covers the sentence under the
   * box. For a URL that was already fixed by refusing to suggest; a phrase
   * naming a register is the same problem, so it gets the same answer — and
   * suggesting marks for "iPod design patents" would be the very category
   * error the reinterpretation removes.
   */
  it("stays quiet, so the sentence explaining the swap is not covered", () => {
    expect(suggestable("iPod design patents")).toBe(false);
    expect(suggestable("Nike trademarks")).toBe(false);
  });

  it("still offers them when prop takes the text as given", () => {
    expect(suggestable("iPod")).toBe(true);
    expect(suggestable("Patagonia")).toBe(true);
  });
});

describe("searchSubject", () => {
  /*
   * The reading already decided this and the history row threw it away, so a
   * list of seven searches said nothing about which was a mark check and which
   * was a patent question. Recording it costs a field and no new judgement.
   */
  it("names the registers each kind of input asks about", () => {
    expect(searchSubject(readIntent("iPod design patents"))).toBe("patents");
    expect(searchSubject(readIntent("Nike trademarks"))).toBe("marks");
    expect(searchSubject(readIntent("98029846"))).toBe("record");
    expect(searchSubject(readIntent("icq, aim, orkut"))).toBe("check");
  });

  /*
   * `both` is the ORDINARY case rather than a fallback: an unqualified name
   * runs the mark landscape and the owner route into the patent register.
   */
  it("calls an unqualified name both, because both run", () => {
    expect(searchSubject(readIntent("Halcyon Tech"))).toBe("both");
    expect(searchSubject(readIntent("buc-ees.com"))).toBe("both");
  });
});

/*
 * A PATENT NUMBER, AND THE COMMA INSIDE IT.
 *
 * Pasted from a news story — "AAA Internet Publishing Inc.'s US Patent No.
 * RE47,533" — prop split it on the comma and ran two mark landscapes, one for
 * "…US Patent No. RE47" and one for "533", and reported that no US mark reads
 * either. A patent citation is the most precise thing anybody can hand this
 * product and it reached the least useful answer on the screen.
 */
describe("a granted patent", () => {
  it("reads a citation out of the sentence around it", () => {
    for (const text of [
      "AAA Internet Publishing Inc.'s US Patent No. RE47,533",
      "US Patent No. RE47,533",
      "us patent no RE47,533",
      "Pat. No. RE47533",
    ]) {
      const intent = readIntent(text);
      expect(intent.kind, text).toBe("patent");
      expect(intent.query, text).toBe("RE47533");
    }
  });

  it("reads a bare number when it carries a series prefix", () => {
    expect(readIntent("RE47,533").query).toBe("RE47533");
    expect(readIntent("D900,000").query).toBe("D900000");
    expect(readIntent("PP30,000").query).toBe("PP30000");
  });

  /*
   * A BARE RUN OF DIGITS STAYS A TRADEMARK SERIAL. `11000000` is a plausible
   * serial and a real utility patent and nothing in the string decides which,
   * so prop keeps the reading it already had rather than swapping one confident
   * guess for another. The words are what resolve it.
   */
  it("leaves a bare number as a serial, and takes it when the words say patent", () => {
    expect(readIntent("11000000").kind).toBe("serial");
    expect(readIntent("US Pat. No. 11,000,000").kind).toBe("patent");
    expect(readIntent("US Pat. No. 11,000,000").query).toBe("11000000");
  });

  it("says what it read, in the spelling it was given", () => {
    expect(readIntent("US Patent No. RE47,533").reading).toContain("RE47,533");
  });

  // Suggestions are for text prop takes AS GIVEN — a reinterpretation covers
  // the sentence explaining itself with a dropdown of unrelated marks.
  it("opens no suggestion dropdown", () => {
    expect(suggestable("US Patent No. RE47,533")).toBe(false);
    expect(suggestable("RE47,533")).toBe(false);
  });
});

describe("a comma between digits", () => {
  /*
   * A THOUSANDS SEPARATOR IS NOT A DELIMITER. US patent numbers are written
   * with one, so a plain `split(",")` turned one citation into two names.
   */
  it("does not split a number", () => {
    expect(readIntent("RE47,533").terms).toHaveLength(1);
    expect(readIntent("1,000,000").kind).not.toBe("list");
  });

  it("still splits everywhere else", () => {
    expect(readIntent("aim, icq").terms).toEqual(["aim", "icq"]);
    expect(readIntent("icq, America online, aim").terms).toHaveLength(3);
    expect(readIntent("Nike,Adidas").terms).toEqual(["Nike", "Adidas"]);
  });

  /*
   * AND A NUMBER INSIDE A LIST SURVIVES WHOLE. The separator is the comma that
   * is not between digits, so this is one list of two names rather than three.
   */
  it("keeps a grouped number whole inside a real list", () => {
    expect(readIntent("1,000 Islands, Nike").terms).toEqual(["1,000 Islands", "Nike"]);
  });

  /*
   * A SPACE IS WHAT DISAMBIGUATES the one genuinely ambiguous case: two serial
   * numbers jammed together with no space are indistinguishable from one badly
   * formatted number, so prop does not guess.
   */
  it("does not split two numbers written with no space", () => {
    expect(readIntent("12345678,87654321").kind).not.toBe("list");
    expect(readIntent("12345678, 87654321").terms).toHaveLength(2);
  });
});

/*
  A COMPANY NAME IS ONE NAME, AND ITS LEGAL FORM SAYS WHAT IT IS.

  Both halves shipped wrong together. "Helion Energy, Inc." split on the comma
  and Bird checked the register for marks reading "Inc." — 120 of them, 44
  live, under a heading reading "2 names checked against the register". And
  "Helion Energy Inc." with no comma was read as an ordinary term, so the
  screen led with "No US mark has this name" while the company sat in a card
  below it holding 30 patent applications and 4 trademark records.
*/
describe("readIntent, for a name carrying a legal form", () => {
  it("does not split a company name at the comma before its legal form", () => {
    const intent = readIntent("Helion Energy, Inc.");
    expect(intent.kind).toBe("entity");
    expect(intent.terms).toEqual(["Helion Energy, Inc."]);
    expect(intent.organisation).toBe(true);
  });

  it.each([
    "Helion Energy Inc.",
    "Helion Energy, Inc.",
    "Fitbit, Inc",
    "Acme LLC",
    "Halcyon Tech, L.L.C.",
    "Buc-ee's, Ltd.",
    "Adidas AG",
    "Some Holdings Pty Ltd",
  ])("reads %s as a company", (typed) => {
    expect(readIntent(typed).organisation).toBe(true);
  });

  it.each([
    "Instagram",
    "Helion Energy",
    "iPod",
    // A legal form INSIDE a phrase is part of a mark, not a suffix.
    "THE COMPANY STORE",
    // And a legal form on its own is not a company name at all — which is
    // exactly the term the comma split was inventing.
    "Inc.",
    "LLC",
  ])("leaves %s alone", (typed) => {
    expect(readIntent(typed).organisation).toBeUndefined();
  });

  it("still splits a list of companies into one term each", () => {
    const intent = readIntent("Helion Energy, Inc., Fitbit, Inc.");
    expect(intent.kind).toBe("list");
    expect(intent.terms).toEqual(["Helion Energy, Inc.", "Fitbit, Inc."]);
  });

  it("still splits an ordinary list", () => {
    expect(readIntent("icq, America online, aim").terms).toEqual(["icq", "America online", "aim"]);
  });

  it("keeps a patent number whole, which is the same rule from the other side", () => {
    expect(readIntent("US Patent No. RE47,533").kind).toBe("patent");
  });

  it("says what it did, so the reading can be argued with", () => {
    expect(readIntent("Helion Energy, Inc.").reading).toMatch(/company name/i);
    expect(readIntent("Helion Energy, Inc.").raw).toBe("Helion Energy, Inc.");
  });
});
