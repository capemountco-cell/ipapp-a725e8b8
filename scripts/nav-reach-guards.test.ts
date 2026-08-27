/**
 * EVERY PAGE A READER CAN REACH IS A PAGE SOMEBODY DECIDED THEY COULD REACH.
 *
 * `/watching` was built, tested and shipped, and nothing in the app pointed at
 * it. The bell went onto all five record surfaces, the sweep ran, the push
 * arrived — and the only way back to the list of what you were watching was to
 * remember the address. A feature that is live, correct and unreachable is
 * indistinguishable from one that was never built, which is exactly what the
 * bell's own guard was written to prevent one level down.
 *
 * So the same shape, one level up: every static route is either in the nav or
 * named here with the reason it is not. Adding a page is then the moment
 * somebody decides how a reader gets to it, rather than discovering months
 * later that nobody can.
 *
 * A ROUTE MAY NOT BE BOTH IN THE NAV AND EXCUSED FROM IT, and that half caught
 * a stale entry on its first run: `/register` was written into the excuse list
 * as "held behind `soon`" when `soon` is a nav FLAG and the entry is in the nav
 * the whole time. An excuse nobody re-reads is how a list like this rots.
 *
 * Dynamic routes (`$param`) are deliberately out of scope — they are opened
 * from a row, a link or a share code by construction, and a nav entry for
 * `/mark/$serial` would be a link to nothing.
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Why a page is not in the nav. A route may only be here with a reason. */
const REACHED_ANOTHER_WAY: Record<string, string> = {
  aaravos:
    "The operator panel, deliberately unlinked and noindex. Being unlinked is not the security — every handler behind it checks a sealed session — but nothing should advertise it either.",
  account:
    "Reached from the account row at the foot of this very menu, which is where a reader looks for it.",
};

const routeFiles = readdirSync(path.join(root, "src/routes"))
  .filter((file) => file.endsWith(".tsx"))
  .filter((file) => !file.startsWith("__"))
  // `index.tsx` is `/`, which the wordmark and the nav both reach.
  .filter((file) => file !== "index.tsx")
  .filter((file) => !file.includes("$"))
  .map((file) => file.replace(/\.tsx$/, ""));

const shell = readFileSync(path.join(root, "src/components/prop/AppShell.tsx"), "utf8");

describe("every static page", () => {
  it("has at least one route to check", () => {
    // A guard that silently enumerates nothing passes forever.
    expect(routeFiles.length).toBeGreaterThan(2);
  });

  it.each(routeFiles)("/%s is in the nav, or says why not", (route) => {
    const inNav = shell.includes(`to: "/${route}"`);
    const excused = REACHED_ANOTHER_WAY[route];
    expect(
      inNav || !!excused,
      `/${route} has no way in. Add it to the nav in AppShell, or to REACHED_ANOTHER_WAY with the reason a reader still finds it.`,
    ).toBe(true);
    // Never both: a page in the nav with an excuse beside it means one of the
    // two is stale, and the excuse is the one nobody re-reads.
    expect(inNav && !!excused, `/${route} is in the nav AND excused from it`).toBe(false);
  });
});
