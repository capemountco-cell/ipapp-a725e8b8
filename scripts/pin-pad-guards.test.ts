/**
 * A PIN PAD'S LAST DIGIT HAS TO DO SOMETHING, AND ON ONE OF THEM IT DID NOT.
 *
 * `OperatorLock` shipped with a `press` helper that submitted on the fourth
 * digit, and passed `onChange={setPin}` to the pad — so the helper was never
 * called from anywhere. The pad filled four dots, the screen said "Four digits
 * unlocks", and nothing happened at all. `/account`'s unlock pad does the same
 * job and had the working version of it the whole time: § One logo runner, not
 * two, arriving at the two PIN screens.
 *
 * `PinPad` reports the WHOLE next value rather than the key pressed, so a bare
 * `onChange={setPin}` cannot submit by construction — a pad wired that way is
 * either a pad with its own submit button beneath it, or a pad that does
 * nothing. This test makes the difference visible instead of leaving it to be
 * discovered by somebody tapping four keys.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Source with its comments removed — see the note in the first test. */
const stripped = (file: string): string =>
  readFileSync(path.join(root, file), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

/** Every screen that mounts a pad, and whether that pad has a submit button. */
const PADS = [
  { file: "src/components/prop/OperatorLock.tsx", hasOwnSubmit: false },
  { file: "src/routes/account.tsx", hasOwnSubmit: true },
];

describe("every PIN pad", () => {
  it.each(PADS)("$file wires onChange to something that can act", ({ file, hasOwnSubmit }) => {
    /*
      COMMENTS ARE STRIPPED FIRST, and forgetting to is the trap
      `operator-detail.test.ts` already documents: this file's own header quotes
      the broken wiring in order to explain it, so an unstripped scan fails on
      the explanation rather than on the code.
    */
    const source = stripped(file);
    expect(source).toContain("<PinPad");

    /*
      A BARE STATE SETTER IS THE FAILURE. It is allowed only where a submit
      button sits under the pad and does the work — which is the enable-a-PIN
      screen, where the digits are being CHOSEN rather than checked.
    */
    const bare = /onChange=\{setPin\}/.test(source);
    if (!hasOwnSubmit) expect(bare).toBe(false);
  });

  /*
   * AND THE HANDLER HAS TO BE REACHED. The original defect was not a wrong
   * handler, it was a right one nothing referenced — which typescript, lint and
   * every test in the suite were all perfectly happy with.
   */
  it("OperatorLock defines no submit helper that nothing calls", () => {
    const source = stripped("src/components/prop/OperatorLock.tsx");

    const declared = [...source.matchAll(/function (\w+)\(/g)].map((m) => m[1]!);
    for (const name of declared) {
      if (name === "OperatorLock") continue;
      const uses = [...source.matchAll(new RegExp(`\\b${name}\\b`, "g"))].length;
      // One for the declaration; anything less than two is a helper nothing
      // reaches.
      expect(uses, `${name} is declared and never used`).toBeGreaterThan(1);
    }
  });
});
