/**
 * PROP NEVER SENDS A READER SOMEWHERE ELSE TO SEARCH.
 *
 * `RecordSheet` settled this once and stated the reasoning: it carried an "Open
 * on USPTO TSDR" button on every outcome, on the argument that the
 * authoritative copy should stay one tap away — but the whole point of reading
 * a record HERE is that the reading happens here, and a control offering to
 * leave sits oddly under a record somebody opened in order to stay.
 *
 * The decision never propagated. Three other surfaces still shipped one: a
 * design-match row carried an external-link glyph per result, the registration
 * flow's similar-mark rows opened TSDR, and the registration-number panel told
 * the reader in words to "Open TSDR and search {number} there, then bring its
 * serial number back here" — a link out of the product and an errand, on the
 * one screen whose job is to answer a question.
 *
 * WHAT SURVIVES IS THE CITATION. The register is still NAMED everywhere,
 * because prop's whole promise is that a number traces back to a record and
 * naming the source is how a citation works. Naming it is not the same as
 * offering to take somebody there.
 *
 * AND A DRAWING IS NOT A LINK. `tsdr.uspto.gov/img/{serial}` is fetched as an
 * IMAGE — § Visual similarity's "drawings are served from USPTO, not copied" —
 * so this checks `href`, which navigates, rather than every mention of the host.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function walk(dir: string, match: RegExp): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) return walk(full, match);
    return match.test(entry) && !/\.test\.tsx?$/.test(entry) ? [full] : [];
  });
}

/*
 * AND THE SERVICES ARE SCANNED TOO, WHICH IS HOW THIS GUARD MISSED TWO SHIPPED
 * SENTENCES FOR MONTHS.
 *
 * It walked `.tsx` under the components and the routes — and the copy a reader
 * actually meets is not all written there. `SOURCE_NOTES` and every coverage
 * note's `detail` are composed in `src/services` and rendered verbatim, so two
 * notes reading "Each mark links to TSDR, where it can be verified by serial
 * number" sat in plain sight of a guard that never opened the file.
 *
 * A check that cannot see the thing it is checking passes for the same reason
 * an unsearched register returns nothing: it never ran.
 */
const files = [
  ...walk(path.join(root, "src/components/prop"), /\.tsx$/),
  ...walk(path.join(root, "src/routes"), /\.tsx$/),
  ...walk(path.join(root, "src/services"), /\.tsx?$/),
];

/**
 * THE ONE HAND-OFF THAT IS NOT A SEARCH, and it is the product boundary rather
 * than an exception grudgingly made. prop prepares a trademark application and
 * a human files it: "You or your attorney log in to the USPTO Trademark Center
 * yourselves, re-enter and review every value, sign the declaration under
 * penalty of perjury, pay the government filing fee and submit." Filing is the
 * step prop refuses to take — § Out of scope — so the screen has to point at
 * the place it happens.
 */
const FILING_HANDOFF = "https://www.uspto.gov/trademarks/apply";

describe("a reader is never sent off to search", () => {
  it("finds the surfaces it is meant to be guarding", () => {
    // A vacuous pass would be worse than no test at all.
    expect(files.length).toBeGreaterThan(60);
    expect(files.map((f) => path.relative(root, f))).toContain(
      "src/services/live/source-status.ts",
    );
    expect(files.map((f) => path.relative(root, f))).toContain("src/routes/index.tsx");
  });

  it("links to no register's own search", () => {
    const offenders: string[] = [];

    for (const file of files) {
      const source = readFileSync(file, "utf8");
      for (const match of source.matchAll(/href=\{?["'`]([^"'`]*uspto[^"'`]*)["'`]/gi)) {
        const url = match[1] ?? "";
        if (url === FILING_HANDOFF) continue;
        offenders.push(`${path.relative(root, file)} links to ${url}`);
      }
    }

    expect(offenders, offenders.join("\n")).toEqual([]);
  });

  /*
   * AND NOT IN WORDS EITHER. The registration-number panel had no offending
   * `href` left the first time this was written — the sentence around it was
   * still an instruction to go and search somewhere else.
   */
  it("tells nobody in words to go and search elsewhere", () => {
    /*
     * AND A LEXICON ALWAYS MISSES ONE, WHICH THIS ONE PROVED. Two shipped
     * coverage notes read "Each mark links to TSDR, where it can be verified by
     * serial number" — an advertisement to leave that matched none of the three
     * phrasings below, and that had been FALSE since the record sheet landed,
     * because a mark opens `/mark/{serial}` here.
     *
     * So the rule is now about the SHAPE of the claim rather than three
     * spellings of it: a register host may be NAMED — a citation is how a
     * reader checks a row, and § Where a reader is never sent says naming is
     * not offering — but it may never be given as the DESTINATION of a link.
     */
    const forbidden = [
      /open tsdr/i,
      /search .{0,24}\bthere\b/i,
      /search .{0,20}on (uspto|tsdr)/i,
      /links? (to|out to) (tsdr|uspto)/i,
      /(tsdr|uspto)[^.]{0,30}\bfor verification\b/i,
    ];
    const offenders: string[] = [];

    for (const file of files) {
      const source = readFileSync(file, "utf8");
      // Comments explain these rules and quote the copy they removed.
      const withoutComments = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
      for (const rule of forbidden) {
        const hit = rule.exec(withoutComments);
        if (hit) offenders.push(`${path.relative(root, file)}: “${hit[0]}”`);
      }
    }

    expect(offenders, offenders.join("\n")).toEqual([]);
  });
});
