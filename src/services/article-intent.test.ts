import { describe, expect, it } from "vitest";
import { isArticlePath, readArticleUrl } from "./article-intent";

/* The address that produced the bug, verbatim. */
const FIZZ =
  "/2025/05/08/social-media-startup-fizz-sues-instacart-and-partiful-for-trademark-infringement-over-new-fizz-app/";

describe("isArticlePath", () => {
  it("calls a dated path with a slug an article", () => {
    expect(isArticlePath(FIZZ)).toBe(true);
    expect(isArticlePath("/2024/01/15/openai-launches-gpt-store/")).toBe(true);
  });

  it("calls a long hyphenated slug an article even with no date", () => {
    expect(isArticlePath("/blog/why-we-rebuilt-our-search-from-scratch")).toBe(true);
  });

  it("leaves an ordinary company site alone", () => {
    // These are the pages whose domain really does name the company, and the
    // old behaviour is correct for every one of them.
    expect(isArticlePath("")).toBe(false);
    expect(isArticlePath("/")).toBe(false);
    expect(isArticlePath("/about")).toBe(false);
    expect(isArticlePath("/about-us")).toBe(false);
    expect(isArticlePath("/products/widgets")).toBe(false);
    expect(isArticlePath("/pricing")).toBe(false);
  });

  it("does not call a bare year an article", () => {
    // A date segment alone is a section index — /2025/ is an archive listing.
    expect(isArticlePath("/2025")).toBe(false);
  });
});

describe("readArticleUrl", () => {
  const reading = readArticleUrl(FIZZ, "techcrunch");

  it("offers the companies the headline names", () => {
    expect(reading?.candidates).toContain("fizz");
    expect(reading?.candidates).toContain("instacart");
    expect(reading?.candidates).toContain("partiful");
  });

  it("drops the publisher, which is the company nobody asked about", () => {
    expect(reading?.publisher).toBe("techcrunch");
    expect(reading?.candidates).not.toContain("techcrunch");
  });

  it("drops prop's OWN subject vocabulary, which every such article contains", () => {
    /*
      The load-bearing half of the noise list. An article that reaches this
      product is very often about a lawsuit, so these words are nearly
      guaranteed to appear and nearly guaranteed not to be the brand — leaving
      them in would rank "Trademark" as a candidate company on exactly the
      articles this feature exists for.
    */
    for (const word of ["trademark", "infringement", "sues"]) {
      expect(reading?.candidates, word).not.toContain(word);
    }
  });

  it("drops headline filler and keeps word order otherwise", () => {
    for (const word of ["social", "media", "startup", "new", "app", "and", "for", "over"]) {
      expect(reading?.candidates, word).not.toContain(word);
    }
    expect(reading?.candidates.indexOf("fizz")).toBeLessThan(
      reading?.candidates.indexOf("instacart") ?? -1,
    );
  });

  it("reports repetition without obeying it", () => {
    /*
      "fizz" appears twice — `fizz-sues` and `new-fizz-app` — and that is the
      one signal in a headline that is evidence rather than a guess about
      grammar. It decides nothing here: it orders the FALLBACK, for when no
      model answers. The other deterministic rule anyone would reach for,
      first-non-stopword, picks "social" on this URL and is simply wrong.
    */
    expect(reading?.repeated).toEqual(["fizz"]);
  });

  it("returns nothing for a path that is not an article", () => {
    expect(readArticleUrl("/about", "acme")).toBeUndefined();
    expect(readArticleUrl("", "acme")).toBeUndefined();
  });

  it("returns nothing when a slug holds no name-like word at all", () => {
    // Better to fall through to the ordinary domain reading than to offer a
    // list of prepositions as candidate companies.
    expect(readArticleUrl("/2025/01/02/how-to-do-it-and-why-you-should/", "acme")).toBeUndefined();
  });

  /*
    THE NOISE LIST WILL NEVER BE COMPLETE, AND THAT IS THE DESIGN.

    Filtering headline filler is a lexicon, and a lexicon is always missing a
    word. That is survivable here precisely because this module does not CHOOSE:
    a word it fails to drop becomes one extra chip on screen that the ranking
    puts last, not a wrong company searched. This test states the bound rather
    than pretending it does not exist — do not chase completeness by growing
    the list against examples.
  */
  it("lets an unfiltered word through as a candidate rather than as an answer", () => {
    const hit = readArticleUrl("/2025/01/02/nimbus-quietly-shelves-its-rocket/", "example");
    expect(hit?.candidates).toContain("nimbus");
    expect(hit?.candidates).toContain("quietly");
  });

  it("ignores tracking and file extensions", () => {
    const hit = readArticleUrl("/2024/03/01/acme-buys-zenith-labs.html", "example");
    expect(hit?.candidates).toEqual(["acme", "zenith", "labs"]);
  });
});
