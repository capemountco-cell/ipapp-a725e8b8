/**
 * EVERY SURFACE THAT SHOWS ONE RECORD OFFERS THE SAME TWO CONTROLS.
 *
 * The watch bell shipped on `/mark/$serial` and `/patent/$applicationNumber`
 * and on none of the other three — so the screen a reader actually reaches from
 * a landscape of twenty rows, the RECORD SHEET, had a share glyph and nothing
 * beside it. The feature was live, correct and invisible where it mattered
 * most.
 *
 * That is § One logo runner, not two arriving at the record surfaces: a control
 * added to two of five, and every later fix landing on whichever copy the
 * author had open. `RecordDetail` is already the single copy of the record
 * BODY; this pins the same rule for the controls in the header, which cannot be
 * shared as a component because each surface composes its own heading.
 *
 * THE LIST IS THE POINT. Adding a record surface means adding it here, which is
 * the moment somebody has to decide whether it carries both controls — rather
 * than discovering months later that it carries one.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Every file that renders a single register record with its own header. */
const RECORD_SURFACES = [
  "src/components/prop/RecordSheet.tsx",
  "src/components/prop/PatentRecordSheet.tsx",
  // Both `/mark/$serial` and `/mark/$serial/$slug` render this one component.
  "src/components/prop/MarkRecordPage.tsx",
  "src/routes/patent.$applicationNumber.tsx",
  "src/routes/asset.$assetId.tsx",
];

const source = (relative: string) => readFileSync(path.join(root, relative), "utf8");

describe("every record surface", () => {
  it.each(RECORD_SURFACES)("%s renders the record body from the one copy", (relative) => {
    expect(source(relative)).toContain("RecordedDetail");
  });

  it.each(RECORD_SURFACES)("%s offers watching, sharing and keeping", (relative) => {
    const text = source(relative);
    expect(text, "a record a reader can share is one they can watch").toContain("WatchButton");
    expect(text).toContain("ShareButton");
    /*
      AND KEEPING IT, WHICH IS THE CONTROL THIS LIST WAS WRITTEN TO CATCH.
      `/saved` held profiles, jobs and searches and nothing a reader was
      actually looking at — a mark reached from a landscape has no profile to
      pin, so the sheet offered a bell and a share glyph and no way to come
      back to the record. It goes on this list for the reason the bell did:
      a control added to some of the surfaces is a control the reader does not
      meet on whichever one they opened.
    */
    expect(text, "and one they can keep").toContain("SaveRecordButton");
  });

  /*
   * AND EVERY ONE OF THEM EXPLAINS ITS OWN STATUS.
   *
   * The explanation is the answer to the question a record page raises and
   * used to leave hanging — why this status, and what the register allows from
   * here. It lives in `RecordDetail` beside the body for the same reason the
   * body itself does, and it goes on this list for the same reason the bell
   * did: a control added to some of the surfaces is a control the reader meets
   * on whichever one they did not open.
   */
  it.each(RECORD_SURFACES)("%s explains the status it prints", (relative) => {
    const text = source(relative);
    // It arrives WITH the timeline now — see the merge below — so the surface
    // renders one component where it used to render two.
    expect(text, "the surface renders a status history").toContain("<StatusHistory");
    expect(
      text,
      "the explanation belongs to the latest milestone, not to a panel beside it",
    ).not.toContain("StatusExplanationPanel");
  });

  /*
   * AND IT SAYS WHETHER THE MARK HAS BEEN CONTESTED.
   *
   * A record surface said what the register RECORDS and nothing about what was
   * fought over, so a reader could look at INSTACART, see "Registered", and
   * never learn that Instagram LLC filed to oppose it in 2015 or that its
   * owner has since pleaded it against nine other marks. It goes on this list
   * for the reason the bell and the explanation did: a panel added to some of
   * the surfaces is a panel the reader does not meet on whichever one they
   * opened.
   *
   * The two PATENT surfaces carry the identical call, and that is deliberate.
   * The Board is USPTO's trademark tribunal, so the panel decides for itself
   * that it does not apply and renders nothing — which keeps one call shape on
   * five surfaces rather than putting an opinion about which registers hold
   * proceedings into each of them.
   */
  it.each(RECORD_SURFACES)("%s says whether the mark has been contested", (relative) => {
    expect(source(relative)).toContain("BoardProceedingsPanel");
  });

  /*
   * AND THE BASELINE IS TAKEN FROM THE RECORD ON SCREEN. A watch created with
   * no fingerprint is one whose first sweep has nothing to compare against, so
   * the change that happened while nobody was watching is silently swallowed
   * as the baseline. Passing what is already in hand costs nothing.
   */
  it.each(RECORD_SURFACES)("%s seeds the watch with the record's current state", (relative) => {
    expect(source(relative)).toMatch(/fingerprint=\{/);
  });

  /*
   * AND EVERY ONE OF THEM SAYS ITS STATUS EXACTLY ONCE.
   *
   * The rule is `statusAdds`: the pill is the summary, and the only part of the
   * register's own wording worth a second line is what it ADDS to that. It
   * landed on three of the five and the two it missed failed in opposite
   * directions — `PatentRecordSheet` printed the native wording beside the pill
   * unconditionally, so a record whose status normalizes to the pill's own word
   * read "Pending  Pending"; `/asset/$assetId` printed no wording at all, so
   * the qualifier that says WHY a record is dead was missing from the page a
   * reader reaches out of their own portfolio.
   *
   * One rule, two failure modes, and a guard on the LIST is what catches both:
   * a surface that shows a status has to run it through the one function that
   * decides how much of it to print.
   */
  /*
   * AND THE EXPLANATION HANGS OFF THE LATEST MILESTONE, NOT A PANEL OF ITS OWN.
   *
   * It was a `CollapsiblePanel` directly beneath the timeline, closed — as it
   * should be, since not every reader is asking it — and the whole of what a
   * reader saw was its own title with a hint restating the title. A card whose
   * visible content is "Why this status. What the register's own rules say
   * about a record in this state." has spent 100px saying nothing, on a
   * surface where every other block is a fact about somebody's mark.
   *
   * The order it was corrected into is kept exactly: the milestones are the
   * evidence and the explanation is what the register's rules make of them, so
   * the control sits on the LAST event and the answer opens under it. This is
   * structural rather than per-surface now — one component holds both — so the
   * guard reads `RecordDetail` itself.
   */
  it("attaches the explanation to the status history's latest event", () => {
    const text = source("src/components/prop/RecordDetail.tsx");
    const history = text.indexOf("export function StatusHistory");
    const explanation = text.indexOf("function StatusExplanation({");
    const rendered = text.indexOf("<StatusExplanation ");

    expect(history, "the timeline is still here").toBeGreaterThan(-1);
    expect(explanation, "the explanation is still here").toBeGreaterThan(-1);
    expect(
      rendered,
      "and it is rendered from inside the history rather than beside it",
    ).toBeGreaterThan(history);
    expect(rendered).toBeLessThan(explanation);
  });

  /*
   * AND THE EXPLANATION IS THE FILE PLUS THE ACTION, NOT A WALL OF GENERAL
   * PROSE.
   *
   * Reviewed on a live record, three of the panel's four blocks said nothing
   * about the mark in front of the reader: a quotation restating the status
   * wording the HEADER already prints, a span between two dates already on
   * screen followed by an account of what a register search returns, and two
   * paragraphs of caveat. What a reader actually wanted was missing — the
   * dated list named an office action and then said nothing whatever about it,
   * because the summary rendered only where a file had stalled.
   *
   * This pins the SHAPE rather than the sentences. A test that named the copy
   * would become the reason the copy could not change, which this codebase has
   * already paid for three times (`research.test.ts`, `source-status.test.ts`,
   * `motion-guards`).
   */
  it("explains a status with the file and the action, not general prose", () => {
    const text = source("src/components/prop/RecordDetail.tsx");

    expect(text, "the action the file turns on is summarised").toContain("summariseAction");
    expect(
      text,
      "and on the ordinary answered action too, not only a file that stalled",
    ).not.toContain("unansweredAction");

    expect(
      text,
      "the status wording is not quoted back: the header already prints it",
    ).not.toContain("explanation.headline");
    expect(text, "and neither is a general account of the code").not.toContain("explanation.lead");
    expect(text, "nor the span between two dates the timeline already shows").not.toContain(
      "explanation.course",
    );
    expect(
      text,
      "the caveat rides inside the action card rather than standing as a section",
    ).not.toContain("explanation.limits");
  });

  /*
   * AND THE LETTER IS READ, WHICH THIS CARD ONCE SAID IT COULD NOT BE.
   *
   * The action card carried "The letter itself is not read here. What it
   * argued, and the evidence behind it, sit in the file's documents rather
   * than on the register's published record." The second sentence rested on a
   * claim nobody had measured — that TSDR's documents need a credential — and
   * probed live it is false: the document viewer and the proxy serving the
   * PDFs both answer with no credential at all. So a sentence on five record
   * surfaces told readers a thing was unreachable that was one request away.
   *
   * What it may never do is carry the ARGUMENT. USPTO writes its own issue
   * summary, its own headings and its own citations; the examining attorney's
   * reasoning about this particular mark is a conclusion § Out of scope
   * forbids Bird from adopting. This pins both halves.
   */
  it("reads the office action, and quotes it rather than paraphrasing it", () => {
    const text = source("src/components/prop/RecordDetail.tsx");

    expect(text, "the letter itself is retrieved for the action on screen").toContain(
      "useOfficeAction",
    );
    expect(text, "and the card no longer claims the letter cannot be read").not.toContain(
      "The letter itself is not read here",
    );

    const outline = source("src/services/live/office-action.ts");
    expect(
      outline,
      "the document is matched to the action by DATE, never taken as the latest",
    ).toContain("issuedOn: string");
    expect(
      outline,
      "an unread document is its own outcome, never an outline with empty fields",
    ).toContain("unreadable");
  });

  /*
   * AND A DEADLINE IS NEVER COMPUTED WITHOUT THE FIELD IT TURNS ON. The reply
   * period is three months or six depending on whether the application is a
   * §66(a), so the component may not reach for a period the pure module
   * declined to produce.
   */
  it("takes the reply period from the one module that knows the rule", () => {
    const text = readFileSync(path.join(root, "src/services/live/tsdr-prosecution.ts"), "utf8");
    expect(text, "the period branches on the Madrid basis").toContain("parseMadridBasis");
    expect(text, "and on the date the Act took effect").toContain("TMA_START");
  });

  it.each(RECORD_SURFACES)("%s states its status once", (relative) => {
    expect(
      source(relative),
      "the register's wording is printed through `statusAdds` or not at all",
    ).toContain("statusAdds");
  });

  /*
   * AND THE SHARED BODY DOES NOT SAY IT A THIRD TIME.
   *
   * `RecordedDetail` printed a "Source-native status" block unconditionally,
   * so the ordinary record — one register, wording that normalizes to the same
   * word — carried "USPTO Trademark Register: Registered / Normalized to
   * registered" under a pill reading Registered. The header already ran that
   * wording through `statusAdds`, which is the rule that decides how much of
   * it is worth printing, so this was the same fact a third time plus a
   * sentence true of every record Bird has ever shown.
   *
   * The block is what invariant 6 wants when TWO registers contribute
   * different wordings to one canonical asset — `nativeStatuses` carries one
   * entry per source record — so it is gated on there being more than one
   * rather than deleted.
   */
  it("prints the per-register wording only when more than one register spoke", () => {
    const body = readFileSync(path.join(root, "src/components/prop/RecordDetail.tsx"), "utf8");
    const at = body.indexOf("What each register called it");

    expect(at, "the two-register disclosure must still exist").toBeGreaterThan(-1);
    expect(
      body.slice(Math.max(0, at - 400), at),
      "and must be gated on there being more than one",
    ).toContain("asset.nativeStatuses.length > 1");
  });
});
