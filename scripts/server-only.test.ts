/**
 * Guards the boundary that keeps live-source credentials off the client.
 *
 * A `*.server.ts` module may only be reached from other server-only modules, or
 * through a dynamic `import()` inside a server-function handler — which the
 * bundler can drop from the client graph. A STATIC top-level import from a
 * component or a shared module pulls the file into the client bundle, and with
 * it the code that reads API keys.
 *
 * This failure is silent: the app builds, runs and looks correct while shipping
 * the credential path to every visitor. Hence a test rather than a convention.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const srcDir = path.join(root, "src");

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) return walk(full);
    return /\.tsx?$/.test(entry) ? [full] : [];
  });
}

const files = walk(srcDir);
const rel = (file: string) => path.relative(root, file);
const isServerOnly = (file: string) => /\.server\.tsx?$/.test(file);
const isTest = (file: string) => /\.test\.tsx?$/.test(file);

/** Static `import ... from "x"` and bare `import "x"`, but not `import(...)`. */
function staticImportSpecifiers(source: string): string[] {
  const specifiers: string[] = [];
  for (const match of source.matchAll(
    /(?<!\.)\bimport\s+(?:[\s\S]*?\sfrom\s*)?["']([^"']+)["']/g,
  )) {
    specifiers.push(match[1]!);
  }
  for (const match of source.matchAll(/\bexport\s+(?:[\s\S]*?\s)?from\s*["']([^"']+)["']/g)) {
    specifiers.push(match[1]!);
  }
  return specifiers;
}

describe("server-only module boundary", () => {
  it("finds the modules it is meant to be guarding", () => {
    // A vacuous pass would be worse than no test at all.
    const serverModules = files.filter(isServerOnly);
    expect(serverModules.length).toBeGreaterThan(0);
    expect(serverModules.map(rel)).toContain("src/services/live/credentials.server.ts");
  });

  it("is never statically imported by a client-reachable module", () => {
    const offenders: string[] = [];

    for (const file of files) {
      if (isServerOnly(file) || isTest(file)) continue;
      const source = readFileSync(file, "utf8");

      for (const specifier of staticImportSpecifiers(source)) {
        if (/\.server$/.test(specifier) || /\.server\.[tj]sx?$/.test(specifier)) {
          offenders.push(`${rel(file)} statically imports ${specifier}`);
        }
      }
    }

    expect(offenders, offenders.join("\n")).toEqual([]);
  });

  it("keeps credential reads inside server-only modules", () => {
    const secretNames = [
      "USPTO_ODP_API_KEY",
      "USPTO_TSDR_API_KEY",
      "DATAFORSEO_LOGIN",
      "DATAFORSEO_PASSWORD",
    ];
    const offenders: string[] = [];

    for (const file of files) {
      if (isServerOnly(file) || isTest(file)) continue;
      const source = readFileSync(file, "utf8");
      for (const name of secretNames) {
        if (source.includes(name)) offenders.push(`${rel(file)} references ${name}`);
      }
    }

    expect(offenders, offenders.join("\n")).toEqual([]);
  });

  it("never prefixes a secret with VITE_, which would inline it into the client", () => {
    // Vite replaces every VITE_* reference at build time, in the client bundle,
    // so a VITE_ variable is PUBLISHED. Only values that are safe to publish may
    // carry the prefix, and the list is pinned here so it cannot drift.
    const publicVars = [
      "VITE_SITE_URL", // the deploy origin — a public URL
      "VITE_DEMO_DATA", // a display toggle, on/off
    ];

    const example = readFileSync(path.join(root, ".env.example"), "utf8");
    const viteVars = [...example.matchAll(/^\s*#?\s*(VITE_[A-Z0-9_]+)=/gm)].map((m) => m[1]!);

    expect(viteVars).toEqual(publicVars);
    for (const name of viteVars) {
      expect(name).not.toMatch(/KEY|SECRET|PASSWORD|TOKEN|LOGIN|CREDENTIAL/i);
    }
  });

  it("gitignores env files so a filled-in .env cannot be committed", () => {
    const ignored = readFileSync(path.join(root, ".gitignore"), "utf8");
    expect(ignored).toMatch(/^\.env$/m);
    expect(ignored).toMatch(/^\.env\.\*$/m);
    expect(ignored).toMatch(/^!\.env\.example$/m);
  });

  it("ships an .env.example that carries no values", () => {
    const example = readFileSync(path.join(root, ".env.example"), "utf8");
    for (const line of example.split("\n")) {
      const assignment = /^\s*([A-Z0-9_]+)=(.*)$/.exec(line);
      if (assignment) {
        expect(assignment[2]!.trim(), `${assignment[1]} has a value in .env.example`).toBe("");
      }
    }
  });
});
