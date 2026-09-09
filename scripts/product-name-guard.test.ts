/**
 * THE PRODUCT IS CALLED BIRD, AND THE RENAME WAS VERIFIED BY EYE.
 *
 * Two sentences carrying the retired name survived it and reached a customer's
 * screen: a landscape panel telling a reader that "prop does not count them",
 * and an article panel saying "prop could not confirm it". Both were found in a
 * screenshot, months of edits after the rename, because nothing was checking —
 * a rename is exactly the kind of sweep that looks complete when it is not, and
 * the misses land in the branches that are hardest to reach by hand (an
 * `unconfirmed` count above zero; an index that returned near-misses).
 *
 * So the check is mechanical. The name survives ONLY where something outside
 * this repository already holds it — the `prop_` tables, the `PROP_` variables,
 * the `prop.*` localStorage keys, `@prop.internal`, the `prop-admin-*` PBKDF2
 * labels, `src/components/prop/`, `x-prop-sweep` — and none of those is a word
 * in a sentence. Every one of them is followed by `_`, `.`, `-`, `/` or is part
 * of a longer identifier, so the shape of the retired NAME is a standalone
 * lowercase word, and that is what this refuses.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    return statSync(full).isDirectory()
      ? walk(full)
      : /\.tsx?$/.test(full) && !/\.test\.tsx?$/.test(full)
        ? [full]
        : [];
  });
}

/**
 * Every string literal, template literal and JSX text node, minus imports.
 *
 * Comments are stripped first and deliberately: this file's own account of the
 * bug quotes the sentences it forbids, and so does much of the commentary the
 * rename left alone on purpose — older prose in `src/` still says `prop` where
 * it means Bird, and rewriting a comment is not what keeps a name off a screen.
 */
function renderedText(source: string): string {
  const withoutComments = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const withoutImports = withoutComments
    .replace(/^\s*import[\s\S]*?from\s*["'][^"']*["'];?$/gm, "")
    .replace(/\bimport\(\s*["'][^"']*["']\s*\)/g, "import()");

  const strings = [...withoutImports.matchAll(/"([^"\n]*)"|'([^'\n]*)'|`([^`]*)`/g)].map(
    (m) => m[1] ?? m[2] ?? m[3] ?? "",
  );

  /*
    JSX text is whatever sits between a `>` and a `<`. It may not span a
    SEMICOLON or an `=`: `useState<Row | undefined>(undefined);` puts a `>` and
    a `<` either side of real code, and reading that as prose is how a guard
    starts failing on clean files, which is how it gets switched off.

    AND A BRACE USED TO DISCARD THE WHOLE NODE, WHICH IS HOW THREE OF THESE
    REACHED A SCREEN. A paragraph carrying an interpolation is ONE `>`…`<` run
    from the opening tag to the closing one, so a single `{` anywhere in it made
    the entire sentence invisible — and a sentence with a value in it is what
    most real prose on this product looks like. The logo consent notice is
    exactly that shape, and it said the retired name three times.

    So a run is SPLIT on its braces rather than dropped, and each piece is
    judged on its own. The `;`/`=` rule still throws out real code, which is
    what it was actually written for.
  */
  const jsx = [...withoutImports.matchAll(/>([^<>]+)</g)]
    .flatMap((m) => (m[1] ?? "").split(/[{}]/))
    .filter((text) => !/[;=]/.test(text));

  return [...strings, ...jsx].join("\n");
}

/**
 * The retired name as a WORD.
 *
 * Not followed by a letter, digit, `_`, `-`, `/` or `:`, which is what keeps
 * every identifier that legitimately holds it — `props`, `prop_marks`,
 * `prop-admin-pin`, `components/prop/`, and the internal DOM event
 * `prop:store` that `store.ts` dispatches — out of the net.
 *
 * A FULL STOP IS THE ONE THAT HAD TO BE NARROWED. Excluding `.` outright
 * covered `prop.jobs.v1` and `prop.logo.client`, and it also covered the
 * commonest shape the name takes in real prose: the END OF A SENTENCE. "It is
 * not stored by prop." is a sentence about the product and the guard could not
 * see it. So the stop is excluded only when an identifier FOLLOWS it — a
 * storage key keeps its exemption, a sentence does not.
 */
const RETIRED_NAME = /\bprop(?![A-Za-z0-9_\-/:])(?!\.[A-Za-z0-9_])/;

const clientReachable = walk(path.join(root, "src"))
  .map((file) => path.relative(root, file))
  .filter((file) => !file.includes("__fixtures__"));

describe("the product is called Bird", () => {
  it("scans a meaningful number of files", () => {
    expect(clientReachable.length).toBeGreaterThan(50);
  });

  it.each(clientReachable)("%s says Bird, never the retired name", (file) => {
    const offending = renderedText(readFileSync(path.join(root, file), "utf8"))
      .split("\n")
      .filter((line) => RETIRED_NAME.test(line));

    expect(
      offending,
      `${file} still calls the product by its retired name:\n  ${offending.join("\n  ")}`,
    ).toEqual([]);
  });

  /*
    A guard that cannot fail is worth nothing, so the pattern is exercised
    against the two sentences that actually shipped and against every spelling
    that must keep working.
  */
  it("catches the sentences that shipped", () => {
    expect(RETIRED_NAME.test("so prop does not count them")).toBe(true);
    expect(RETIRED_NAME.test("cited and not shown — prop could not confirm it")).toBe(true);
  });

  it("leaves every identifier that legitimately holds the name alone", () => {
    for (const kept of [
      "props",
      "prop_marks",
      "prop.jobs.v1",
      "prop-admin-password",
      "@/components/prop/AppShell",
      "x-prop-sweep",
      "capemount@prop.internal",
      "PROP_SUPABASE_URL",
      "propTypes",
      "prop:store",
    ]) {
      expect(RETIRED_NAME.test(kept), `${kept} must not be flagged`).toBe(false);
    }
  });
});
