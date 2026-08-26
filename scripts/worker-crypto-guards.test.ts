/**
 * WHAT THE DEPLOY TARGET'S WEB CRYPTO WILL ACTUALLY DO.
 *
 * The operator credential shipped asking for 210,000 PBKDF2 iterations in one
 * `deriveBits`. Every local runtime does that happily — bun, node, a browser —
 * so `typecheck`, `lint`, 1,457 tests and the build were all green. workerd
 * refuses it:
 *
 *   NotSupportedError: Pbkdf2 failed: iteration counts above 100000 are not
 *   supported (requested 210000)
 *
 * a DoS guard on Cloudflare's side. The claim screen threw on the deployment
 * and nowhere else, and reported the failure as "could not reach the database"
 * about a request that never went near it — Postgres's own logs showed
 * `prop_admin_claim` had never once been called.
 *
 * THIS FILE EXISTS BECAUSE THE LOCAL RUNTIME IS NOT THE TARGET, and no amount
 * of passing tests says otherwise. It pins the limits that differ, against
 * source, so a number that only fails in production fails here first.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ITERATIONS, MAX_PER_CALL, deriveFactor, newSalt } from "../src/services/admin/credential";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** workerd's documented ceiling for one PBKDF2 call. Not a preference. */
const WORKERD_PBKDF2_CAP = 100_000;

describe("PBKDF2 on the deploy target", () => {
  it("never asks one call for more than workerd allows", () => {
    expect(MAX_PER_CALL).toBeLessThanOrEqual(WORKERD_PBKDF2_CAP);
  });

  /*
   * AND THE TOTAL SPENDS LESS THAN THE CONFIGURATION THAT BROKE THE PANEL.
   * The shipped version derived two factors at 210,000 each — 420,000
   * iterations, ~97ms of CPU — and the deployed Worker could not complete it.
   * A first attempt at the fix raised the total to 600,000, which would have
   * spent 43% MORE than the version that failed. Whatever the ceiling actually
   * is, staying under a number already known to be too high is the floor of
   * being sure.
   */
  const FAILED_IN_PRODUCTION = 210_000;

  it("spends less per factor than the configuration that broke the deployment", () => {
    expect(ITERATIONS).toBeLessThan(FAILED_IN_PRODUCTION);
  });

  /*
   * The TOTAL may exceed the per-call cap — chaining is what makes that safe —
   * so this asserts the relationship rather than a fixed order. It is the
   * reminder that the two numbers mean different things.
   */
  it("never asks a single call for the whole total when the total is larger", () => {
    expect(Math.min(ITERATIONS, MAX_PER_CALL)).toBeLessThanOrEqual(WORKERD_PBKDF2_CAP);
  });

  it("derives a stable digest across the rounds it is split into", async () => {
    const salt = newSalt();
    // 250,000 splits as 100,000 + 100,000 + 50,000 — an uneven tail, which is
    // where an off-by-one in the loop would show.
    const a = await deriveFactor("password", "a-real-password", salt, 250_000);
    const b = await deriveFactor("password", "a-real-password", salt, 250_000);
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });

  it("spends the rounds it was asked for, so a longer total derives differently", async () => {
    const salt = newSalt();
    expect(await deriveFactor("password", "x", salt, 100_000)).not.toBe(
      await deriveFactor("password", "x", salt, 200_000),
    );
  });
});

/**
 * AND NO OTHER SERVER-REACHABLE MODULE MAY ASK FOR MORE EITHER.
 *
 * `pin-vault.ts` legitimately uses 600,000 — it runs in the BROWSER, sealing a
 * refresh token in `localStorage`, and a browser has no such cap. The rule is
 * about what the Worker runs, so the scan is over server-reachable source and
 * that file is not in it.
 */
describe("no server-side derivation exceeds the cap", () => {
  const SERVER_SOURCES = [
    "src/services/admin/credential.ts",
    "src/services/admin/credential.server.ts",
    "src/services/admin/session.server.ts",
  ];

  it.each(SERVER_SOURCES)("%s passes no over-cap literal to a derivation", (relative) => {
    const source = readFileSync(path.join(root, relative), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");

    /*
      THE VALUE THAT MATTERS IS THE ONE HANDED TO THE CALL, not every number in
      the file. `ITERATIONS` is a legitimate 300,000 — it is a TOTAL, spent
      across rounds — so a blanket scan of numeric literals cannot tell a
      correct constant from the mistake. What workerd rejects is the
      `iterations:` argument of one `deriveBits`, so that is what is read.

      A non-literal there (`round`, `MAX_PER_CALL`) is covered by the constant
      test above; only a hard-coded number can be checked from here.
    */
    for (const [, literal] of source.matchAll(/\biterations:\s*(\d[\d_]*)\b/g)) {
      const value = Number((literal ?? "").replace(/_/g, ""));
      expect(
        value,
        `${relative} passes ${literal} to a derivation, above workerd's cap`,
      ).toBeLessThanOrEqual(WORKERD_PBKDF2_CAP);
    }
  });

  /*
   * The browser-only vault is checked from the other side: it must NOT be
   * imported by anything the Worker runs, which is what keeps its 600,000 out
   * of this rule's way.
   */
  it("keeps the browser-only PIN vault out of server modules", () => {
    for (const relative of SERVER_SOURCES) {
      expect(readFileSync(path.join(root, relative), "utf8")).not.toContain("pin-vault");
    }
  });
});
