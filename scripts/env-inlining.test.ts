/**
 * Guards the one env-var mistake that cannot be seen from the running app.
 *
 * Vite inlines `import.meta.env.VITE_FOO` at build time by STATIC TEXT
 * SUBSTITUTION, and it rewrites DOT ACCESS ONLY. `import.meta.env["VITE_FOO"]`
 * is left exactly as written, and a built client bundle's `import.meta.env`
 * holds only MODE / BASE_URL / DEV / PROD / SSR — so the value is `undefined`
 * in production while working perfectly in `vite dev`, where the object is real.
 *
 * THIS SHIPPED. The Supabase URL and publishable key were both read with
 * brackets, so the deployed app built a client from two empty strings,
 * `isAccountsConfigured()` returned false, and every Supabase-backed feature
 * switched itself off — reporting, on the logo screen, "the allowance could not
 * be checked". Nothing failed loudly: no error, no 500, no console warning.
 *
 * The brackets were not a slip. `noPropertyAccessFromIndexSignature` is on and
 * vite/client types `ImportMetaEnv` with a bare index signature, so dot access
 * did not typecheck until `src/vite-env.d.ts` declared the names. A future
 * contributor hitting that same type error will reach for brackets again, which
 * is exactly why this test exists rather than a comment.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(process.cwd(), "src");

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      out.push(...sourceFiles(path));
      continue;
    }
    if (/\.(ts|tsx)$/.test(entry) && !entry.endsWith(".d.ts")) out.push(path);
  }
  return out;
}

/**
 * `*.server.ts` is exempt, and only it.
 *
 * A server module reads `process.env` first and reaches `import.meta.env` only
 * as a `vite dev` fallback, through a helper that takes the name as a
 * parameter — a genuinely dynamic lookup that no bundler could substitute and
 * that never reaches a browser. Every other module is client-reachable.
 */
const isServerOnly = (path: string): boolean => path.includes(".server.");

/**
 * Comments are stripped before scanning.
 *
 * The modules that were fixed now carry comments SHOWING the broken form, so a
 * scanner that read them would fail on the very explanation of the bug — and
 * the obvious escape, rewording the comments to dodge a regex, would leave the
 * next reader without the warning. Block comments and whole-line `//` comments
 * only: a trailing `//` is left alone so a `https://` inside a string cannot
 * swallow the rest of a line and hide a real offender.
 */
const stripComments = (source: string): string =>
  source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

describe("VITE_ env inlining", () => {
  it("never reads import.meta.env with brackets in client-reachable code", () => {
    const offenders: string[] = [];

    for (const path of sourceFiles(SRC)) {
      if (isServerOnly(path)) continue;
      const source = stripComments(readFileSync(path, "utf8"));
      // `import.meta.env[` in any form — a string literal or a variable. Both
      // defeat the substitution; a variable defeats it unconditionally.
      if (/import\.meta\.env\s*\[/.test(source)) {
        offenders.push(path.replace(`${process.cwd()}/`, ""));
      }
    }

    expect(
      offenders,
      `Read these with dot access — import.meta.env.VITE_FOO — and declare the ` +
        `name in src/vite-env.d.ts. Bracket access is NOT inlined by Vite, so ` +
        `the value is undefined in the built bundle while working in dev.`,
    ).toEqual([]);
  });

  it("declares every VITE_ name the client actually reads", () => {
    /*
     * The declaration is what makes dot access typecheck under
     * `noPropertyAccessFromIndexSignature`. An undeclared name sends the next
     * contributor straight back to brackets.
     */
    const declared = new Set(
      [
        ...readFileSync(join(SRC, "vite-env.d.ts"), "utf8").matchAll(/readonly (VITE_[A-Z_]+)/g),
      ].map((match) => match[1]),
    );

    const used = new Set<string>();
    for (const path of sourceFiles(SRC)) {
      if (isServerOnly(path)) continue;
      const source = stripComments(readFileSync(path, "utf8"));
      for (const match of source.matchAll(/import\.meta\.env\.(VITE_[A-Z_]+)/g)) {
        used.add(match[1] as string);
      }
    }

    expect([...used].filter((name) => !declared.has(name))).toEqual([]);
  });
});
