/**
 * Guards against the page scrolling sideways on a phone.
 *
 * This is a real regression, not a hypothetical: a profile whose records had
 * long titles pushed the whole document to 433px inside a 390px viewport, so
 * every screen was shifted and the left edge of the content was cut off.
 *
 * The cause is the CSS default that surprises everyone: a grid or flex item has
 * `min-width: auto`, which refuses to shrink below its content. One long
 * unbroken string inside a card therefore widens the card, then the column,
 * then the page. `min-w-0` is what opts out of it, and `truncate` only works on
 * an element that is allowed to be narrower than its text.
 *
 * These are string assertions, which is a blunt instrument — they cannot prove
 * the layout is correct, only that the specific defences that fixed it are
 * still in place. Measuring real widths needs a browser, and Playwright is
 * deliberately not a dependency of this project.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");

describe("mobile layout guards", () => {
  it("keeps min-w-0 on Panel, so a card can never widen the page", () => {
    const source = read("src/components/prop/primitives.tsx");
    const panel = source.slice(source.indexOf("export function Panel("));
    const classes = panel.slice(panel.indexOf("cn("), panel.indexOf("</section>"));

    expect(classes, "Panel must carry min-w-0 — see this file's header").toContain("min-w-0");
  });

  it("pairs min-w-0 with flex-1 on the truncating row content", () => {
    // Both are needed together. `min-w-0` allows the item to shrink; `flex-1`
    // makes it claim the remaining space instead of sizing to its text. With
    // only the first, the row still grows to fit and `truncate` never engages.
    const activity = read("src/components/prop/ProfileSections.tsx");
    const row = activity.slice(
      activity.indexOf("export function ActivityPanel("),
      activity.indexOf("export function DiscrepancyPanel("),
    );

    expect(row).toContain('className="min-w-0 flex-1"');
    expect(row).toContain("truncate");
  });

  it("renders an em dash for an absent filing date, never an empty cell", () => {
    // `filingDate` is optional — the trademark index publishes none — so every
    // render site has to say so rather than leaving a blank the reader has to
    // interpret.
    const offenders: string[] = [];
    for (const file of [
      "src/components/prop/AssetCollection.tsx",
      "src/routes/asset.$assetId.tsx",
      "src/routes/share.$token.tsx",
    ]) {
      const source = read(file);
      for (const match of source.matchAll(/\{(\w+)\.filingDate\}/g)) {
        offenders.push(`${file}: {${match[1]}.filingDate} has no ?? fallback`);
      }
    }

    expect(offenders, offenders.join("\n")).toEqual([]);
  });

  /*
   * The advanced-search filters, which hit this trap through a control whose
   * content width the platform picks.
   *
   * A native `type="date"` widget is as wide as the OS decides, so no shorter
   * copy or narrower font fixes it — combined with `min-width: auto` it pushed
   * out of its grid cell and rendered on top of the field beside it.
   */
  it("gives every advanced-search filter cell min-w-0", () => {
    const source = read("src/components/prop/AdvancedSearch.tsx");
    const filters = source.slice(source.indexOf('mode === "marks" ?'));
    const cells = filters.match(/className="(?:block )?min-w-0"/g) ?? [];

    expect(cells.length, "filter cells opting out of min-width:auto").toBeGreaterThanOrEqual(5);
  });

  it("lets both date inputs shrink inside the range pair", () => {
    // Comments stripped first: this file explains the trap in prose, and the
    // prose contains the very string the match is looking for.
    const source = read("src/components/prop/AdvancedSearch.tsx").replace(/\/\*[\s\S]*?\*\//g, "");
    const dates = source.match(/type="date"[\s\S]{0,260}?className="[^"]*"/g) ?? [];

    expect(dates, "both ends of the filed-between range").toHaveLength(2);
    for (const input of dates) {
      expect(input, "a date input that cannot shrink overlaps its neighbour").toContain("min-w-0");
    }
  });

  it("clears the platform minimum on every date input, app-wide", () => {
    // Per-component classes cannot reach the native widget's own intrinsic
    // width; this is the rule that does.
    const styles = read("src/styles.css");
    expect(styles).toMatch(/input\[type="date"\]\s*{[^}]*min-width:\s*0/);
  });

  /*
   * Folding is only deferral while the shut header still says what is inside.
   *
   * Every panel on the profile now starts closed. That is safe because
   * `CollapsiblePanel` prints `meta` on the closed header — "2 affecting
   * totals", "154 pending · 41 inactive", "5 recorded" — so a reader learns
   * that the numbers above are qualified without opening anything. A panel that
   * folds with NO meta is the one shape this must never take: it removes the
   * fact and the notice of the fact together.
   */
  it("gives every collapsed profile panel a meta on its shut header", () => {
    const source = read("src/components/prop/ProfileSections.tsx");
    const panels = source.split("<CollapsiblePanel").slice(1);

    expect(panels.length, "collapsible panels on the profile").toBeGreaterThanOrEqual(6);
    for (const panel of panels) {
      const props = panel.slice(0, panel.indexOf(">"));
      const title = props.match(/title="([^"]*)"/)?.[1] ?? "(untitled)";
      expect(props, `"${title}" folds away with nothing on its closed header`).toMatch(/meta=/);
    }
  });

  it("keeps the status split legible while the panel is shut", () => {
    // Status is the only place pending and inactive appear at all — the
    // headline row carries Active and nothing else. Folding it without the
    // split would leave "246 assets, 49 active" with no way to tell whether the
    // other 197 are in prosecution or dead.
    const source = read("src/components/prop/ProfileSections.tsx");
    expect(source).toContain("statusMeta");
    expect(source).toMatch(/slice\.key !== "active"/);
  });
});

/*
 * A GRID ITEM WILL NOT SHRINK BELOW ITS CONTENT, and this trap has now landed
 * three times. § Design names it twice and it still reached the screen: a
 * search recorded as "AAA Internet Publishing Inc.'s US Patent No. RE47,533"
 * made the landing page's recent-research column 481px wide inside a 358px
 * grid cell, and the whole PAGE scrolled sideways — 497px against a 390px
 * screen, with the wordmark cut off the left edge.
 *
 * The rows inside already truncate. That is not enough and could never be:
 * `truncate` needs a bounded width, and `min-width: auto` is precisely the
 * absence of one, so the guard has to sit on the ITEM rather than on the text.
 */
describe("a grid column", () => {
  it("opts out of min-width:auto on the landing page's two lists", () => {
    const source = read("src/routes/index.tsx");
    const grid = source.slice(source.indexOf("grid gap-6 sm:grid-cols-2"));
    const sections = grid.split("<section").slice(1, 3);

    expect(sections.length, "the two columns under the search box").toBe(2);
    for (const section of sections) {
      const props = section.slice(0, section.indexOf(">"));
      expect(props, "a grid item without min-w-0 widens the whole page").toMatch(/min-w-0/);
    }
  });
});
