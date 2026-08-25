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

/**
 * The SERVER ENTRY ITSELF, which is the one file in `src/` that is not
 * client-reachable and does not wear the suffix.
 *
 * It is the Worker's `fetch` — every request in this application enters
 * through it and no bundle serves it to a browser — so a static import of a
 * `.server` module from here is the correct arrangement rather than a leak.
 * It is listed BY NAME rather than by a pattern, so nothing else can quietly
 * join it, and the list is asserted to exist below for the same reason the
 * server-module list is: a guard that silently stops guarding is worse than no
 * guard.
 */
const SERVER_ENTRY = ["src/server.ts"];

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

    // And the entry it exempts is a file that really exists, so a rename turns
    // the exemption back into a guard rather than into silence.
    for (const entry of SERVER_ENTRY) {
      expect(files.map(rel)).toContain(entry);
    }
  });

  it("is never statically imported by a client-reachable module", () => {
    const offenders: string[] = [];

    for (const file of files) {
      if (isServerOnly(file) || isTest(file) || SERVER_ENTRY.includes(rel(file))) continue;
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
      if (isServerOnly(file) || isTest(file) || SERVER_ENTRY.includes(rel(file))) continue;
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
      // Supabase's project URL is an address, and its publishable key
      // identifies the project while granting nothing on its own — every table
      // it can reach is gated by row level security. Both are designed to ship
      // in the client bundle. The service-role key is a different object and is
      // barred outright, below.
      "VITE_SUPABASE_URL",
      "VITE_SUPABASE_PUBLISHABLE_KEY",
      "VITE_SITE_URL", // the deploy origin — a public URL
    ];

    const example = readFileSync(path.join(root, ".env.example"), "utf8");
    const viteVars = [...example.matchAll(/^\s*#?\s*(VITE_[A-Z0-9_]+)=/gm)].map((m) => m[1]!);

    expect(viteVars).toEqual(publicVars);

    // The substring heuristic still runs, but only against names NOT on the
    // reviewed list — so adding a new VITE_*_KEY still fails here and has to be
    // argued for above rather than slipping through.
    for (const name of viteVars) {
      if (publicVars.includes(name)) continue;
      expect(name).not.toMatch(/KEY|SECRET|PASSWORD|TOKEN|LOGIN|CREDENTIAL/i);
    }

    // Nothing on the reviewed list may ever be a service-role credential, which
    // bypasses row level security entirely and would hand every table in the
    // shared project to anyone who opened the bundle.
    for (const name of viteVars) {
      expect(name).not.toMatch(/SERVICE_ROLE|SERVICE_KEY|SECRET/i);
    }
  });

  it("never mentions a service-role key in client-reachable code", () => {
    // prop shares its Supabase project with another application, so a
    // service-role key leaking here would expose that application's tables too,
    // not just prop's. Named separately from the VITE_ rule because a
    // service-role key hardcoded as a bare string would pass that one.
    const offenders: string[] = [];

    for (const file of files) {
      if (isServerOnly(file) || isTest(file) || SERVER_ENTRY.includes(rel(file))) continue;
      const source = readFileSync(file, "utf8");
      if (/service_role|SERVICE_ROLE_KEY|SUPABASE_SERVICE/i.test(source)) {
        offenders.push(`${rel(file)} mentions a service-role credential`);
      }
    }

    expect(offenders, offenders.join("\n")).toEqual([]);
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

/*
 * THE FRAMEWORK'S OWN REQUEST API IS SERVER-ONLY TOO, and it is enforced by a
 * different mechanism from this file's: TanStack Start's import-protection
 * plugin DENIES `@tanstack/react-start/server` from a client environment even
 * when the import is dynamic and even when it is guarded by
 * `import.meta.env.SSR`. `__root.tsx` reached for it to read the request URL
 * and the landing page died with "Import denied in client environment" — a
 * full-screen error overlay, from a line that only ever runs on the server.
 *
 * So the rule is the same rule this file already keeps for credentials, and it
 * is checked the same way: that package belongs behind a `.server` module.
 */
describe("the framework's request API", () => {
  it("is reached only from server-only modules", () => {
    const offenders: string[] = [];

    for (const file of files) {
      if (isServerOnly(file) || isTest(file) || SERVER_ENTRY.includes(rel(file))) continue;
      const source = readFileSync(file, "utf8");
      // Static OR dynamic — the plugin refuses both from a client-reachable file.
      if (/["']@tanstack\/react-start\/server["']/.test(source)) {
        offenders.push(rel(file));
      }
    }

    expect(offenders, offenders.join("\n")).toEqual([]);
  });
});
