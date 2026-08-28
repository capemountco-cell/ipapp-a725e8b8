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

  /*
   * THE FILTER MAY NOT LIVE INSIDE A SECTION IT CAN EMPTY.
   *
   * It sat on the `Live` heading, which is the list heading only while the
   * filter is off: set the status to Dead and the live section unmounts,
   * taking the control with it. A reader who narrowed to dead marks was then
   * looking at a list they could not widen, with nothing on screen admitting
   * a filter was on at all. Measured on "Instacart" — 103 marks, status Dead,
   * and the control was gone.
   *
   * The assertion is structural rather than a phrase: the control has to be
   * ABOVE the live branch, so no future edit can tuck it back inside a
   * section whose emptiness the control itself causes.
   */
  it("keeps the Filter control outside any section it can empty", () => {
    const source = read("src/components/prop/MarkLandscape.tsx");
    const control = source.indexOf("aria-controls={filterId}");
    const liveBranch = source.indexOf("{live.length > 0 ? (");

    expect(control, "the Filter control must exist").toBeGreaterThan(-1);
    expect(liveBranch, "the live section must exist").toBeGreaterThan(-1);
    expect(
      control,
      "the Filter must sit above the live section, or filtering to dead deletes it",
    ).toBeLessThan(liveBranch);
  });

  /*
   * AND A FILTER THAT REMOVES EVERYTHING HAS TO SAY SO. With both sections
   * empty the list region rendered nothing under a control that had just been
   * pressed, which reads as the page breaking rather than as the narrowing
   * being too tight.
   */
  it("states it when the filter leaves nothing, and offers a way out", () => {
    const source = read("src/components/prop/MarkLandscape.tsx");
    const at = source.indexOf("{shown.length === 0 ? (");
    expect(at, "an empty filtered list needs its own state").toBeGreaterThan(-1);

    const empty = source.slice(at, source.indexOf(") : null}", at));
    expect(empty, "and a control that widens it again").toContain("clearFilter");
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
   * `?q=` IS READ ON EVERY CHANGE, NOT ONCE AT MOUNT.
   *
   * The landing route does not remount when it navigates to itself, so a
   * `<Link to="/" search={{ q }}>` changed the address bar and nothing else —
   * `submitted` is set in the `useState` initialiser, which runs once. Every
   * recent-research row without an `entityId` is exactly that link, so tapping
   * one put `/?q=Icq` in the URL and left an empty hero on screen.
   *
   * The same root had already cost two bugs from the other side: a `?q=` serial
   * and a `?q=` list each skipped their side effects because `start()` was
   * never reached. One effect now IS the arrival path, so all three are the
   * same fix.
   */
  it("re-runs the search whenever ?q= changes, not only at mount", () => {
    const source = read("src/routes/index.tsx");
    const effect = source.slice(
      source.indexOf('useEffect(() => {\n    const next = (q ?? "").trim();'),
      source.indexOf("}, [q]);"),
    );

    expect(effect, "the effect must actually be keyed on q").not.toBe("");
    expect(effect, "an arrival runs the same start() a typed search does").toContain("start(");
    expect(effect, "and a cleared ?q= must empty the page to match").toContain(
      "setSubmitted(undefined)",
    );
    expect(
      source,
      "start() writes ?q= so the URL is never a stale link to a different search",
    ).toContain('navigate({ to: "/", search: { q: intent.raw }');
    expect(
      source,
      "and claims it first, so its own write is not re-applied as an arrival",
    ).toContain("appliedQuery.current = intent.raw.trim()");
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
