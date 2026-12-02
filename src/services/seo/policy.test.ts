import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  clip,
  isIndexable,
  jsonLd,
  longDate,
  markDescription,
  markPath,
  markTitle,
  ownsCanonical,
  ownerPattern,
  ownerSlug,
  prefixRange,
  prefixesBetween,
  robotsTxt,
  sitemapIndex,
  slugify,
  urlSet,
} from "./policy";

const root = path.resolve(__dirname, "../../..");

describe("what a search result says about a mark", () => {
  it("is titled by its words and its number, the two ways anybody searches", () => {
    expect(markTitle("87392677", "MANIA")).toBe("MANIA Trademark · US Serial Number 87392677");
    expect(markTitle("87392677", undefined)).toBe("US Trademark Serial Number 87392677");
  });

  it("is described in one sentence that carries the goods and services", () => {
    const text = markDescription({
      serial: "87392677",
      words: "MANIA",
      owner: "A.L.EX, LLC",
      status: "registered",
      filingDate: "2017-03-30",
      classes: ["009"],
      goods: "Downloadable publications in the nature of comic books and graphic novels",
    });
    expect(text).toMatch(
      /^MANIA is a registered US trademark whose recorded owner is A\.L\.EX, LLC\./,
    );
    expect(text).toContain("Filed 30 March 2017 in class 009 for downloadable publications");
    expect(text.length).toBeLessThanOrEqual(160);
  });

  it("never states ownership as a legal conclusion (§ Language)", () => {
    const text = markDescription({ serial: "1", words: "X", owner: "Acme Inc." });
    expect(text).not.toMatch(/is a trademark of|owned by|owns/i);
    expect(text).toContain("recorded owner");
  });

  it("takes the right article before a status", () => {
    expect(markDescription({ serial: "1", words: "X", status: "abandoned" })).toBe(
      "X is an abandoned US trademark.",
    );
  });

  it("states an undetermined status as nothing rather than guessing a word", () => {
    expect(markDescription({ serial: "1", words: "X", status: "unknown" })).toBe(
      "X is a US trademark.",
    );
  });

  it("cuts long goods at a word, never mid-word", () => {
    const text = markDescription({ serial: "1", words: "X", goods: "word ".repeat(80) });
    expect(text.endsWith("…")).toBe(true);
    expect(text).not.toMatch(/wor…$/);
    expect(clip("short", 10)).toBe("short");
  });

  it("reads a date off the string, so no timezone moves it a day", () => {
    expect(longDate("2017-03-30")).toBe("30 March 2017");
    expect(longDate("2017-01-01T00:00:00Z")).toBe("1 January 2017");
    expect(longDate(undefined)).toBeUndefined();
  });
});

describe("a mark's address", () => {
  it("puts the mark's words in the URL and keys on the serial", () => {
    expect(markPath("87392677", "MANIA")).toBe("/mark/87392677/mania");
    expect(markPath("86323403", "BUC-EE'S")).toBe("/mark/86323403/buc-ees");
    expect(slugify("Café  Noir!")).toBe("cafe-noir");
  });

  it("falls back to the bare serial when the words fold to nothing", () => {
    expect(markPath("12345678", "★★")).toBe("/mark/12345678");
    expect(markPath("12345678", undefined)).toBe("/mark/12345678");
  });

  it("caps a sentence-length mark", () => {
    expect(slugify("a ".repeat(100)).length).toBeLessThanOrEqual(60);
    expect(slugify("a ".repeat(100))).not.toMatch(/-$/);
  });
});

describe("an owner's address (invariant 8)", () => {
  it("folds case and punctuation only, and keeps the legal form", () => {
    expect(ownerSlug("APPLE INC.")).toBe("apple-inc");
    expect(ownerSlug("Apple Inc")).toBe("apple-inc");
    expect(ownerSlug("Apple LLC")).not.toBe(ownerSlug("Apple Inc."));
  });

  it("retrieves a superset anchored at the start, and refuses anything else", () => {
    expect(ownerPattern("apple-inc")).toBe("apple%inc%");
    expect(ownerPattern("")).toBeUndefined();
    expect(ownerPattern("a%b")).toBeUndefined();
  });
});

describe("which pages are offered to an index", () => {
  it("offers records, owners and the front door", () => {
    expect(isIndexable("/", false)).toBe(true);
    expect(isIndexable("/mark/87392677/mania", false)).toBe(true);
    expect(isIndexable("/owner/apple-inc", false)).toBe(true);
    expect(isIndexable("/register", false)).toBe(true);
  });

  it("never offers a search result, a session or a portfolio shell", () => {
    expect(isIndexable("/", true)).toBe(false);
    for (const p of ["/saved", "/account", "/aaravos", "/watching", "/research/x", "/s/abc"]) {
      expect(isIndexable(p, false), p).toBe(false);
    }
    expect(isIndexable("/asset/x", false)).toBe(false);
    expect(isIndexable("/profile/usp:x", false)).toBe(false);
  });

  it("leaves the canonical to a record or a case, which carry a slug", () => {
    expect(ownsCanonical("/mark/87392677")).toBe(true);
    expect(ownsCanonical("/case/ttab/91304933")).toBe(true);
    expect(ownsCanonical("/cases")).toBe(false);
    expect(ownsCanonical("/owner/apple-inc")).toBe(false);
  });

  it("does not mistake a path that merely starts with the same letters", () => {
    expect(isIndexable("/savedsearch", false)).toBe(true);
  });
});

describe("robots.txt and the sitemaps", () => {
  it("names an absolute sitemap and blocks search results", () => {
    const txt = robotsTxt("https://example.com");
    expect(txt).toContain("Sitemap: https://example.com/sitemap.xml");
    expect(txt).toContain("Disallow: /?q=");
    expect(txt).toContain("Disallow: /aaravos");
    expect(txt).not.toMatch(/Disallow: \/og\//);
  });

  it("is served by the worker, so no static copy may shadow it", () => {
    // A file in public/ is served before the worker runs and its Sitemap line
    // could not name the host.
    expect(existsSync(path.join(root, "public/robots.txt"))).toBe(false);
  });

  it("splits the register into files of at most 10,000 serials", () => {
    expect(prefixRange("8739")).toEqual({ from: "87390000", to: "87400000" });
    expect(prefixRange("0999")).toEqual({ from: "09990000", to: "10000000" });
    expect(prefixesBetween("87390000", "87411234")).toEqual(["8739", "8740", "8741"]);
    expect(prefixesBetween("bad", "87411234")).toEqual([]);
  });

  it("writes valid, escaped XML", () => {
    const xml = urlSet("https://example.com", ["/mark/1/a&b"]);
    expect(xml).toContain("<loc>https://example.com/mark/1/a&amp;b</loc>");
    expect(sitemapIndex("https://example.com", ["/sitemaps/pages.xml"])).toContain(
      "<sitemap><loc>https://example.com/sitemaps/pages.xml</loc></sitemap>",
    );
  });

  it("escapes a register value that could close a script", () => {
    expect(jsonLd({ name: "</script>" })).not.toContain("</script>");
  });

  it("asks the spine for prefixes with a function that exists in a migration", () => {
    const sql = readFileSync(
      path.join(root, "supabase/migrations/0019_prop_sitemap_prefixes.sql"),
      "utf8",
    );
    expect(sql).toContain("function public.prop_sitemap_prefixes()");
    expect(sql).toContain("returns text[]");
  });
});
