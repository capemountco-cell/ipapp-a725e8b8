/**
 * Guards the rule that prop never tells a reader which companies it is built on.
 *
 * WHY A TEST AND NOT A CONVENTION. The vendor names were not a slip — they were
 * deliberate, in a consent notice, read live off the configuration so that the
 * sentence could never go stale. That is a good instinct pointed at the wrong
 * target, and it is exactly the kind of thing a later edit reintroduces with
 * the best of intentions.
 *
 * WHAT IS ALLOWED THROUGH. Registers are not vendors: prop's whole promise is
 * that a number traces back to a record, so USPTO and TSDR are named for the
 * same reason a citation is. The rule is about the SERVICES prop pays to
 * process data, not the public sources it cites.
 *
 * WHAT IT CHECKS. Rendered text — string literals, template literals and JSX
 * text. An import path, a type name and a function name are code identity that
 * no reader ever sees, and renaming `toGeminiSchema` would cost the one thing
 * that name is for: saying which dialect it transforms into.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) return walk(full);
    return /\.tsx?$/.test(entry) ? [full] : [];
  });
}

/** The companies behind prop's metered calls, its index, and their model ids. */
const VENDOR =
  /\b(OpenAI|Anthropic|Gemini|Markbase|DataForSEO|gpt-\d|claude-|gemini-)|\bGoogle\b(?!\s*(Fonts|apis))/i;

/**
 * `vision.ts` names them, and may, because NOTHING CLIENT-REACHABLE IMPORTS IT
 * — asserted below rather than assumed. It is pure so it can be tested without
 * a network, not so it can be rendered.
 */
const SERVER_ONLY_BY_IMPORT = ["src/services/live/vision.ts"];

const clientReachable = walk(path.join(root, "src"))
  .map((file) => path.relative(root, file))
  .filter(
    (file) =>
      !file.endsWith(".server.ts") &&
      !/\.test\.tsx?$/.test(file) &&
      !file.includes("__fixtures__") &&
      !SERVER_ONLY_BY_IMPORT.includes(file),
  );

/** Every string literal, template literal and JSX text node, minus imports. */
function renderedText(source: string): string {
  const withoutComments = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  /*
    Import specifiers are file paths, not prose — `@/services/live/markbase` is
    a module name no reader ever meets. Both forms are stripped: the static
    statement, and the DYNAMIC `import("./markbase.server")` that every server
    function uses to keep the credential path out of the client bundle.
  */
  const withoutImports = withoutComments
    .replace(/^\s*import[\s\S]*?from\s*["'][^"']*["'];?$/gm, "")
    .replace(/\bimport\(\s*["'][^"']*["']\s*\)/g, "import()");

  const literals = withoutImports.match(/"[^"\n]*"|'[^'\n]*'|`[^`]*`/g) ?? [];
  const jsxText = withoutImports.match(/>[^<>{}]+</g) ?? [];
  return [...literals, ...jsxText].join("\n");
}

describe("no vendor is named where a reader could see it", () => {
  it.each(clientReachable)("%s renders no vendor name", (relative) => {
    const text = renderedText(readFileSync(path.join(root, relative), "utf8"));
    expect(text, "a vendor name must not reach anything rendered").not.toMatch(VENDOR);
  });

  it("nothing client-reachable imports the module that does name them", () => {
    const importers = clientReachable.filter((file) =>
      /from\s+["'][^"']*\/vision["']/.test(readFileSync(path.join(root, file), "utf8")),
    );
    expect(importers, "vision.ts may name vendors only while this stays empty").toEqual([]);
  });

  /*
   * THE SHAPE IS THE ENFORCEMENT, not the copy. `SourceStatus` used to carry
   * the labels so the consent step could print them; with no field there is
   * nothing for a screen to print, and adding one back is a deliberate act.
   */
  it("SourceStatus has no field for a provider label", () => {
    const source = readFileSync(path.join(root, "src/services/live/source-status.ts"), "utf8");
    const shape = source.slice(
      source.indexOf("export interface SourceStatus"),
      source.indexOf("export const UNCONFIGURED_STATUS"),
    );
    expect(shape).not.toMatch(/visionProviders\s*:/);
  });

  /*
   * A FAILURE STILL HAS TO SAY SOMETHING. Dropping the names must not turn
   * "OpenAI answered 401 and Google answered 403" into silence — the position
   * carries the same diagnostic weight, so a reader still learns how many
   * providers were asked and how each one failed.
   */
  it("reports a failed attempt by position rather than by name", () => {
    const source = readFileSync(path.join(root, "src/services/live/vision.server.ts"), "utf8");
    expect(source).toContain("the first provider");
    expect(source, "attempts must be built from the ordinal, never the label").toMatch(
      /attempts\.push\(`\$\{ordinal\(/,
    );
  });
});
