/**
 * Guards the short-link path rule.
 *
 * THIS IS THE WHOLE SECURITY OF THE FEATURE. Anyone can create a share — prop
 * has no login — so a code that could carry an absolute URL would turn prop's
 * own domain into an OPEN REDIRECT: a link wearing prop's name that lands
 * somewhere else entirely, which is the classic way a shortener becomes a
 * phishing tool.
 *
 * The rule holds in three places on purpose — this mirror, `prop_create_share`,
 * and a table constraint — because a check that only runs in the caller is a
 * suggestion. These tests pin the mirror; the SQL was verified against the live
 * project, where every hostile path below returned null.
 */
import { describe, expect, it } from "vitest";
import { isShareCode, isShareablePath, shortUrl } from "./links";

describe("isShareablePath", () => {
  it("accepts the paths prop actually shares", () => {
    expect(isShareablePath("/mark/98029846")).toBe(true);
    expect(isShareablePath("/?q=buc-ees.com")).toBe(true);
    expect(isShareablePath("/profile/usp:buc-ees")).toBe(true);
  });

  it("refuses anything that leaves the site", () => {
    // Each of these is a way to make prop's domain redirect somewhere else.
    expect(isShareablePath("https://evil.example/x")).toBe(false);
    expect(isShareablePath("//evil.example/x")).toBe(false);
    expect(isShareablePath("javascript:alert(1)")).toBe(false);
    expect(isShareablePath("mark/98029846")).toBe(false);
    expect(isShareablePath("/\\evil.example")).toBe(false);
  });

  it("refuses a control character", () => {
    // A newline in a redirect target is a header-splitting primitive.
    expect(isShareablePath("/mark/1\n/x")).toBe(false);
    expect(isShareablePath("/mark/1\u0000")).toBe(false);
  });

  it("refuses nothing and refuses too much", () => {
    expect(isShareablePath("")).toBe(false);
    expect(isShareablePath("   ")).toBe(false);
    expect(isShareablePath(`/${"a".repeat(400)}`)).toBe(false);
  });
});

describe("isShareCode", () => {
  it("takes a code the SQL could have drawn", () => {
    expect(isShareCode("k7m2xq")).toBe(true);
    // Codes are matched case-insensitively, because a link gets retyped.
    expect(isShareCode("K7M2XQ")).toBe(true);
  });

  it("rejects the letters the alphabet deliberately omits", () => {
    // No i, l, o or u: a short link has to survive being read off one screen
    // and typed into another.
    expect(isShareCode("illo11")).toBe(false);
    expect(isShareCode("kou2xq")).toBe(false);
  });

  it("rejects anything that is not a code", () => {
    expect(isShareCode("")).toBe(false);
    expect(isShareCode("../../etc")).toBe(false);
    expect(isShareCode("k7m2xq-and-more-than-twelve")).toBe(false);
  });
});

describe("shortUrl", () => {
  it("builds the link from the browser's own origin", () => {
    // Never a constant: the same build serves a preview host and a published
    // one, and a hard-coded origin would hand somebody a link to the wrong one.
    expect(shortUrl("https://ipapp.lovable.app", "k7m2xq")).toBe(
      "https://ipapp.lovable.app/s/k7m2xq",
    );
  });
});

describe("the paths a record page shares", () => {
  /*
   * `/asset/{id}` RESOLVES ONLY OUT OF ITS OWNER'S PROFILE — no register offers
   * "fetch one record by prop's canonical id" — so the link a record page hands
   * out has to carry `from`. That makes it the one shared path with a query
   * string, and the encoded owner key inside it contains a COLON, which is the
   * character this validator exists to police.
   */
  it("accepts a record link carrying its owning entity", () => {
    expect(isShareablePath(`/asset/pt-us-19646242?from=${encodeURIComponent("usp:apple")}`)).toBe(
      true,
    );
    expect(isShareablePath("/mark/99897981")).toBe(true);
  });

  /*
   * And the colon rule still bites where it should: a scheme at the START is a
   * link wearing prop's name that lands somewhere else.
   */
  it("still refuses a scheme, however the query string is dressed", () => {
    expect(isShareablePath("https://evil.tld/asset/x?from=usp%3Aapple")).toBe(false);
    expect(isShareablePath("javascript:alert(1)?from=usp%3Aapple")).toBe(false);
  });
});
