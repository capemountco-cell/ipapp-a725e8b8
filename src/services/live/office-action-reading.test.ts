/**
 * The restatement's three rules, asserted over the shapes a model actually
 * returns rather than over the prompt that asks for them.
 *
 * THE PROMPT IS NOT THE GUARD. Every rule here is one a cooperative model would
 * follow anyway; the reason they are enforced in `normalizeActionReading` is
 * that the one time a model does not, what reaches the screen is a legal
 * conclusion about somebody's own trademark application. That is the same
 * discipline `selectCodes` applies to a design code and `selectSubject` to an
 * article's names: the prompt asks, the validator enforces.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { htmlToLines, readActionOutline } from "./office-action";
import {
  ACTION_READING_PROMPT,
  buildActionDigest,
  normalizeActionReading,
} from "./office-action-reading";
import { readPdfLines } from "./pdf-text";

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = (name: string): Buffer => readFileSync(path.join(here, "__fixtures__", name));

/** The letter this whole panel was built against. */
const AUTHORITIES = [
  "15 U.S.C. §1052(d)",
  "TMEP §704.02",
  "15 U.S.C. §§1052(e)(1), 1056(a)",
  "TMEP §§1213, 1213.03(a)",
  "TMEP §1213.08(c)",
];

const point = (over: Record<string, unknown> = {}) => ({
  text: "The examining attorney requires the wording FRUITZ to be disclaimed.",
  authority: "15 U.S.C. §§1052(e)(1), 1056(a)",
  ...over,
});

const answer = (over: Record<string, unknown> = {}) => ({
  headline: "The examining attorney raised one requirement before this application can proceed.",
  points: [point()],
  limits: ["This restates one letter."],
  ...over,
});

describe("the digest", () => {
  it("carries the letter's substantive text and stops at the boilerplate", async () => {
    const lines = await readPdfLines(new Uint8Array(fixture("office-action-99648232.pdf")));
    const outline = readActionOutline(lines)!;
    const digest = buildActionDigest(outline, lines);

    // It starts at USPTO's own issue list, so the correspondence block and the
    // filing-deadline preamble never reach the prompt.
    expect(digest.body[0]).toMatch(/^SUMMARY OF ISSUES/i);
    const body = digest.body.join("\n");
    expect(body).toContain("DISCLAIMER REQUIRED");

    /*
      AND IT STOPS AT `RESPONSE GUIDELINES`, which is not tidiness: everything
      after it is identical on every letter USPTO sends — how to file, what
      abandonment costs, the petition fee — so it is most of the token budget
      and all of it is the general account of the register that § Why this
      status already carries, authored and cited, one panel up.
    */
    expect(body).not.toContain("RESPONSE GUIDELINES");
    expect(body).not.toContain("petition to revive");
  });

  it("reads the older HTML letter the same way", () => {
    const lines = htmlToLines(fixture("office-action-88867949.html").toString("utf8"));
    const outline = readActionOutline(lines)!;
    const digest = buildActionDigest(outline, lines);

    expect(digest.issues).toEqual(["Specimen Required"]);
    expect(digest.body.join("\n")).toContain("SPECIMEN REQUIRED");
  });
});

describe("what may reach a screen", () => {
  it("keeps an attributed point that cites a rule the letter named", () => {
    const reading = normalizeActionReading(answer(), AUTHORITIES);
    expect(reading?.points).toHaveLength(1);
    expect(reading?.points[0]?.authority).toBe("15 U.S.C. §§1052(e)(1), 1056(a)");
  });

  it("DROPS an unattributed point, which is Bird reaching the conclusion", () => {
    /*
      This is the whole line the feature turns on. "The examining attorney found
      FRUITZ merely descriptive" reports a decision USPTO published; "FRUITZ is
      merely descriptive" states it as a fact Bird has established — the same
      words, opposite claims about who decided, and the second is the
      registrability opinion § Out of scope forbids outright.
    */
    const bare = normalizeActionReading(
      answer({ points: [point({ text: "FRUITZ is merely descriptive of the goods." })] }),
      AUTHORITIES,
    );
    expect(bare).toBeUndefined();
  });

  it("DROPS a citation the letter never made", () => {
    // Structurally the same guard as `selectCodes`: a rule Bird did not read
    // out of this letter cannot reach a screen however confidently it arrived.
    const invented = normalizeActionReading(
      answer({ points: [point({ authority: "15 U.S.C. §1125(a)" })] }),
      AUTHORITIES,
    );
    expect(invented).toBeUndefined();
  });

  it("DROPS advice, in either grammatical person", () => {
    for (const text of [
      "The examining attorney requires a disclaimer, so you should file one.",
      "The examining attorney requires a disclaimer — consider arguing acquired distinctiveness.",
    ]) {
      expect(
        normalizeActionReading(answer({ points: [point({ text })] }), AUTHORITIES),
      ).toBeUndefined();
    }
  });

  it("DROPS a prediction about the outcome", () => {
    const guess = normalizeActionReading(
      answer({
        points: [
          point({
            text: "The examining attorney requires a disclaimer, and the application will likely register once filed.",
          }),
        ],
      }),
      AUTHORITIES,
    );
    expect(guess).toBeUndefined();
  });

  it("refuses a headline with nothing behind it", () => {
    // The shape `PortfolioReading` already refuses — an assertion with no
    // evidence — and here the assertion would be about somebody's own file.
    expect(normalizeActionReading(answer({ points: [] }), AUTHORITIES)).toBeUndefined();
    expect(normalizeActionReading(answer({ headline: "" }), AUTHORITIES)).toBeUndefined();
  });

  it("refuses an unattributed headline too", () => {
    expect(
      normalizeActionReading(
        answer({ headline: "One requirement stands in the way." }),
        AUTHORITIES,
      ),
    ).toBeUndefined();
  });

  it("keeps the letter's own route but never an invented one", () => {
    const stated = normalizeActionReading(
      answer({
        points: [
          point({
            answer:
              "The letter states this may be answered by submitting: No claim is made to the exclusive right to use FRUITS apart from the mark as shown.",
          }),
        ],
      }),
      AUTHORITIES,
    );
    expect(stated?.points[0]?.answer).toContain("No claim is made");

    const advice = normalizeActionReading(
      answer({ points: [point({ answer: "You should file the disclaimer promptly." })] }),
      AUTHORITIES,
    );
    // The POINT survives — its own text is clean — and the advice is dropped.
    expect(advice?.points[0]?.answer).toBeUndefined();
  });

  it("never leaves the caveat empty", () => {
    const reading = normalizeActionReading(answer({ limits: [] }), AUTHORITIES);
    expect(reading?.limits.length).toBeGreaterThan(0);
    expect(reading?.limits.join(" ")).toMatch(/not legal advice/i);
  });
});

describe("the prompt", () => {
  it("forbids by name the things the validator drops", () => {
    // The validator is the guard, but a prompt that asked for what the
    // validator refuses would spend a metered call to have it thrown away.
    for (const rule of [/ATTRIBUTED/, /Do NOT advise/, /Do NOT predict/, /Do NOT judge/]) {
      expect(ACTION_READING_PROMPT).toMatch(rule);
    }
    expect(ACTION_READING_PROMPT).toMatch(/ONLY source/i);
  });
});
