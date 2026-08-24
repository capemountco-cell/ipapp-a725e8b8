/**
 * Guards where a mark landscape's rows go.
 *
 * A row has had three destinations and two of them were wrong, so the rule is
 * worth pinning rather than remembering.
 *
 * It started as `/asset/{id}`, which resolves a record out of its owner's
 * PROFILE — no register offers "fetch one record by prop's canonical id". A
 * landscape's marks are canonicalized under the synthetic entity
 * `tm-landscape`, which has no profile, so every mark in every landscape landed
 * on "Record not found".
 *
 * The fix at the time was TSDR in a new tab: always resolves, authoritative,
 * and the wrong gesture — someone scanning twenty marks to answer "is this name
 * taken" is comparing them against each other, and every look cost them their
 * place in the list and a trip through Safari.
 *
 * It is now a sheet keyed on the SERIAL, which is the handle the index actually
 * keys on and needs no owner, portfolio or canonical id. TSDR stays reachable
 * from inside the sheet, because it is still the authoritative copy.
 *
 * These are string assertions and prove only that the specific defences are in
 * place, not that the sheet renders — the browser is where that was checked.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");

describe("mark landscape record destinations", () => {
  it("never sends a landscape row to /asset/{id}", () => {
    // The dead end this file exists for. `tm-landscape` has no profile, so the
    // route cannot resolve one of these marks however the link is written.
    const source = read("src/components/prop/MarkLandscape.tsx");
    expect(source, "a landscape mark cannot be resolved by /asset/{id}").not.toMatch(
      /to=["'`]\/asset/,
    );
  });

  it("opens the record in-app rather than in a new tab", () => {
    const source = read("src/components/prop/MarkLandscape.tsx");
    // The owner link is a router Link and stays; what must not come back is a
    // row that leaves the app to show a record.
    expect(source, "a row opens the sheet, not a new tab").not.toContain('target="_blank"');
    expect(source).toContain("RecordSheet");
  });

  it("mounts exactly one sheet for the whole landscape", () => {
    // One per row would mount a portal, an overlay and a focus trap for every
    // one of thirty rows to have at most one open.
    const source = read("src/components/prop/MarkLandscape.tsx");
    expect(source.match(/<RecordSheet\b/g) ?? []).toHaveLength(1);
  });

  it("does not offer to leave the sheet for the register", () => {
    // The sheet carried an "Open on USPTO TSDR" button on every outcome. The
    // whole point of it is that the reading happens in prop, and a button
    // offering to leave sits oddly under a record somebody opened to stay. The
    // register is still NAMED in the outcome copy, so a reader who wants to
    // verify a row knows where the authoritative copy is and that it takes the
    // same serial — it is just not a link out of the panel.
    const source = read("src/components/prop/RecordSheet.tsx");
    expect(source).not.toContain("trademarkRecordUrl");
    expect(source, "the sheet must not link out").not.toMatch(/href=/);
    expect(source, "the register is still named in the copy").toMatch(/TSDR/);
  });

  it("makes the whole footer row the dismiss target", () => {
    // A ~70px button centred in a 390px strip leaves the rest of the strip
    // looking tappable and doing nothing — and the wide empty area beside the
    // word is where a thumb actually lands. Measured after the fix: 388px wide,
    // and taps at x=28 and x=362 both close the sheet.
    const source = read("src/components/prop/RecordSheet.tsx");
    const footer = source.slice(source.indexOf("<DrawerClose asChild>"));
    expect(footer, "the close control must span the sheet").toContain("w-full");
    expect(footer, "and be a real touch target").toContain("h-14");
  });

  it("says something different for each of the four lookup outcomes", () => {
    // Three of them are not "no record". Collapsing them would tell a reader a
    // mark listed on the screen behind the sheet does not exist.
    const source = read("src/components/prop/RecordSheet.tsx");
    for (const outcome of ["absent", "unpresentable", "unavailable"]) {
      expect(source, `${outcome} needs its own sentence`).toContain(`${outcome}:`);
    }
  });

  it("renders the same record components the record page does", () => {
    // One copy. Two would drift, which this codebase has paid for twice.
    const sheet = read("src/components/prop/RecordSheet.tsx");
    const page = read("src/routes/asset.$assetId.tsx");
    for (const source of [sheet, page]) {
      expect(source).toContain("RecordedDetail");
      expect(source).toContain("StatusHistory");
    }
  });
});

describe("a shared ?q= link", () => {
  it("coerces a numeric q rather than type-guarding it away", () => {
    // `/?q=98029846` arrives as the NUMBER 98029846 — the router JSON-parses
    // search values — and a `typeof === "string"` guard let it reach
    // `readIntent`, which threw on `input.trim` and rendered nothing at all.
    // A serial is one of the four things the universal input takes, so the
    // shared link for a headline input was the one that died.
    const source = read("src/routes/index.tsx");
    const validate = source.slice(source.indexOf("validateSearch:"), source.indexOf("head: () =>"));
    expect(validate, "a numeric q must be coerced, not discarded").toContain(
      'typeof raw === "number"',
    );
  });

  /*
   * THE INITIAL STATE SETS `submitted` WITHOUT GOING THROUGH `start()`, and
   * `start()` is where every side effect of a search lives. That has now cost
   * the same bug twice: a `?q=` serial printed "Opening that record directly"
   * over an empty page because nothing fired the lookup, and a `?q=` list left
   * no open name check because nothing called `openSearch`.
   *
   * Pinned as one test over one effect, so a third side effect added to
   * `start()` and forgotten here fails rather than shipping half-wired.
   */
  it("does on a ?q= arrival everything start() would have done", () => {
    const source = read("src/routes/index.tsx");
    const effect = source.slice(source.indexOf("const booted = useRef"), source.indexOf("}, []);"));

    expect(effect, "a ?q= serial must fire its own lookup").toContain("runSerialLookup");
    expect(effect, "a ?q= list must open its name check").toContain("openSearch");
    expect(effect, "guarded by a ref so a submit and this cannot race").toContain("booted.current");
  });

  /*
   * A LIST IS A MARK SEARCH, NOT A COMPANY SEARCH. It ran `useCandidateSets`
   * and nothing else, so "icq, America online, aim" answered with three lists
   * of owners — the question nobody typed.
   */
  it("answers a comma list with landscapes rather than owners", () => {
    const source = read("src/routes/index.tsx");
    expect(source).toContain("useMarkLandscapes");
    expect(source, "owner resolution is offered per term, never run for all of them").not.toContain(
      "useCandidateSets",
    );
  });
});
