/**
 * A STATUS IS DRAWN IN A STATUS COLOUR, AND THERE IS ONE DEFINITION OF WHAT
 * THAT LOOKS LIKE.
 *
 * § Design's oldest rule is that a colour on these screens encodes a register
 * fact or nothing: green, amber, black and grey mean registered, pending, dead
 * and undetermined, and `--primary` was deliberately moved to a hue with no
 * register meaning at all so a LINK could never be mistaken for a live
 * registration.
 *
 * The profile broke it in the one place it was least defensible. Its status
 * panel drew four separate 6px rails and painted every one of them
 * `bg-primary/70` — so the four buckets were one hue there and four on a mark
 * landscape two hundred pixels away, and the single surface whose whole subject
 * IS the status split was the surface not using the status palette. It was also
 * folded shut behind a summary, which is the bar being too small to read a tone
 * off AND hidden.
 *
 * Two rules, because the defect had two halves and either one alone comes back:
 * the buckets are defined once, and a status distribution is rendered by the
 * component that owns them.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** The one module allowed to say what a status bucket looks like. */
const OWNER = "src/components/prop/StatusBar.tsx";

/**
 * The share card is exempt and states why in its own file: a canvas takes a
 * colour STRING where the app takes a token, so `card.ts` holds resolved sRGB
 * that `card.test.ts` pins against `styles.css` by parsing the tokens. That is
 * a second copy with a test keeping it in step, which is the only kind allowed.
 */
const EXEMPT = new Set(["src/services/share/card.ts"]);

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    return statSync(full).isDirectory()
      ? walk(full)
      : /\.tsx?$/.test(entry) && !/\.test\.tsx?$/.test(entry)
        ? [full]
        : [];
  });

/**
 * A CLASS NAME BEING DESCRIBED IS NOT A CLASS NAME BEING RENDERED, and this
 * guard failed on its own file the first time it ran: the comment explaining
 * that a bucket must never be `bg-primary` contains the string `bg-primary`.
 * That is `operator-detail.test.ts`'s documented trap arriving one directory
 * over — a guard that fails on clean source is one somebody switches off.
 */
const stripComments = (text: string) =>
  text.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|[^:])\/\/[^\n]*/g, "$1 ");

const sources = walk(path.join(root, "src")).map((full) => ({
  relative: path.relative(root, full),
  text: stripComments(readFileSync(full, "utf8")),
}));

describe("status colour", () => {
  it("is defined in exactly one module", () => {
    const definers = sources
      .filter(({ relative }) => relative !== OWNER && !EXEMPT.has(relative))
      .filter(({ text }) => /\bconst BUCKETS(_[A-Z]+)?\s*[:=]/.test(text))
      .map(({ relative }) => relative);

    expect(
      definers,
      `only ${OWNER} may define the status buckets — import BUCKETS from it`,
    ).toEqual([]);
  });

  it("never paints a status bucket in the interactive accent", () => {
    const owner = sources.find(({ relative }) => relative === OWNER);
    expect(owner, `${OWNER} is the one definition and has to exist`).toBeDefined();

    for (const bucket of ["bg-positive", "bg-warning", "bg-dead", "bg-undetermined"]) {
      expect(owner?.text, `${bucket} is the swatch for one bucket`).toContain(bucket);
    }
    /*
     * `--primary` is the LINK, and a bucket drawn in it is the defect this file
     * exists for. It is checked on the owner rather than everywhere, because
     * `bg-primary` is correct on every control in the product.
     */
    expect(owner?.text, "a bucket is never the accent").not.toMatch(/bg-primary/);
  });

  /*
   * A RING ONLY WHERE THE FILL CANNOT CARRY ITSELF, AND THAT IS ONE BUCKET.
   *
   * The ring exists for one reason: a graphical object needs 3:1 against its
   * surroundings, and a fill too light to manage that takes it from its
   * BOUNDARY instead. So the question is never what colour the ring should be
   * — it is whether the FILL already clears the bar.
   *
   * Measured against the track: positive 3.98, dead 14.41, undetermined 3.02,
   * warning 1.70. Three of four carry themselves, and drawing an edge anyway
   * is what framed the near-black `dead` segment in a hairline measuring
   * 4.79:1 against its own fill — three and a half times louder than any other
   * edge on the bar, on the widest segment most bars have.
   */
  it("rings the amber and nothing else", () => {
    const owner = sources.find(({ relative }) => relative === OWNER);

    expect(
      owner?.text,
      "the amber is 1.70:1 on the track and cannot be seen without an edge",
    ).toContain("[--swatch-ring:var(--ring-warning)]");

    for (const hue of ["positive", "dead", "undetermined"]) {
      expect(
        owner?.text,
        `${hue} clears 3:1 unaided — an edge on it is decoration, and on dead it was a frame`,
      ).not.toContain(`--ring-${hue}`);
    }
  });

  /*
   * AND THE DEFAULT IS TRANSPARENT, which is what makes the rule hold for any
   * swatch drawn outside `BUCKETS` too.
   */
  it("draws no edge unless a bucket asks for one", () => {
    const css = readFileSync(path.join(root, "src/styles.css"), "utf8");
    expect(css, "the ring is opt-in").toMatch(/--swatch-ring:\s*transparent/);
    expect(css, "and the amber's value is documented").toContain("#c97900");
  });

  /*
   * AND THE SHARE CARD AGREES, which is this palette's own documented defect.
   * A card is drawn once, sent, and never seen beside the screen it came from,
   * so the only reader who can notice a drift is a test.
   */
  it("paints the card's one segment edge from the same value", () => {
    const card = readFileSync(path.join(root, "src/services/share/card.ts"), "utf8");

    expect(card, "the amber edge matches --ring-warning").toContain("#c97900");
    expect(card, "the card no longer strokes every segment in one ink").not.toContain(
      "rgba(33, 33, 33, 0.55)",
    );
    for (const gone of ["#00702c", "#8c8c8c", "#7f7f7a"]) {
      expect(card, `${gone} was an edge on a fill that never needed one`).not.toContain(gone);
    }
  });

  it("draws the profile's status split with the same bar the landscape uses", () => {
    const profile = sources.find(
      ({ relative }) => relative === "src/components/prop/ProfileSections.tsx",
    );
    const text = profile?.text ?? "";

    expect(text, "the status distribution goes through StatusBar").toMatch(
      /<StatusBar[\s\S]{0,200}statusCountsOf\(profile\.statusDistribution\)/,
    );
    expect(
      text,
      "the generic accent-coloured Bars are for breakdowns that are not statuses",
    ).not.toMatch(/<Bars slices=\{profile\.statusDistribution\}/);
  });

  it("leaves the profile's status panel open, because the bar is the answer", () => {
    const profile = sources.find(
      ({ relative }) => relative === "src/components/prop/ProfileSections.tsx",
    );
    const panel = /title="Status"[\s\S]*?<\/CollapsiblePanel>/.exec(profile?.text ?? "")?.[0] ?? "";

    expect(panel, "the Status panel has to be findable").toContain("StatusBar");
    expect(panel, "a fold may move an answer, never hide one").not.toContain("defaultOpen={false}");
  });
});

describe("a section that holds more than one bucket names them all", () => {
  /*
   * THE FOLD IS "NOT LIVE", AND IT WAS LABELLED "DEAD".
   *
   * The landscape splits its rows on `active || pending`, so `undetermined`
   * lands in the folded section — and that section's header hard-coded the
   * word `Dead` and the black `bg-dead` swatch. Measured on "Instacart": the
   * legend read `Dead 0 · Undetermined 1` and the fold forty pixels below it
   * read `Dead 1`, on the same screen, about the same mark.
   *
   * § Live sources rule 7 is that an unresolved status is `undetermined` and
   * never `inactive` — the normalizer obeys it and the heading undid it — and
   * § Quantification asks every count on a screen to reconcile with the rows
   * behind it. A header that names one bucket for a section holding two does
   * neither.
   */
  it("derives the folded section's labels and swatches from BUCKETS", () => {
    const source = stripComments(
      readFileSync(path.join(root, "src/components/prop/MarkLandscape.tsx"), "utf8"),
    );

    expect(source, "the section counts the buckets it actually holds").toContain("goneBuckets");
    expect(source, "and takes each label from the module that owns them, not a literal").toContain(
      "{bucket.label}",
    );
    expect(
      source,
      "a header may not hard-code the dead swatch for a section that can hold undetermined marks",
    ).not.toMatch(/rounded-full bg-dead/);
  });
});
