/**
 * Letting the model choose a code, and the check that keeps it honest.
 *
 * This module reverses a rule `design-manual.ts` held in capitals — "THE MODEL
 * NEVER EMITS A CODE" — so the tests that matter are the ones proving the new
 * arrangement cannot do the thing the old rule feared. A model may now select
 * from USPTO's captured manual; it may not introduce anything that is not in
 * it, and `selectCodes` is what enforces that rather than the prompt.
 */
import { describe, expect, it } from "vitest";
import {
  CLASSIFY_LIMIT,
  CLASSIFY_PROMPT,
  classifiedElements,
  selectCodes,
  taxonomyDigest,
} from "./design-classify";
import { describeCode } from "./design-codes";

const answer = (...codes: Array<Record<string, unknown>>) => ({ codes });
const one = (code: string, over: Record<string, unknown> = {}) => ({
  code,
  because: "a small brown animal",
  confidence: "certain",
  ...over,
});

describe("selectCodes", () => {
  it("keeps a code USPTO actually publishes", () => {
    expect(selectCodes(answer(one("03.09.02")))).toEqual([
      { code: "03.09.02", because: "a small brown animal", confidence: "certain" },
    ]);
  });

  it("DROPS a code that is not in USPTO's captured manual", () => {
    /*
     * THE GUARANTEE THE WHOLE CHANGE RESTS ON. The old rule forbade the model
     * from producing a code because an invented one is indistinguishable from a
     * real one until somebody checks the register. prop checks the register —
     * `design-code-names.ts` IS the register's manual — so a code that is not
     * in it cannot reach a search however confidently it was returned.
     */
    expect(selectCodes(answer(one("99.99.99")))).toEqual([]);
    expect(selectCodes(answer(one("03.09.99")))).toEqual([]);
  });

  it("drops a category or division, which are too broad to search on", () => {
    // Padding "03.09" into a section would invent a DIFFERENT, real code, and
    // that code would then match marks with nothing to do with this one.
    expect(selectCodes(answer(one("03"), one("03.09")))).toEqual([]);
  });

  it("drops malformed answers without losing the good ones beside them", () => {
    const kept = selectCodes(
      answer(one("03.09.02"), one(""), one("beaver"), { because: "x" }, one("09.05.01")),
    );
    expect(kept.map(({ code }) => code)).toEqual(["03.09.02", "09.05.01"]);
  });

  it("collapses a repeated code to its first appearance", () => {
    const kept = selectCodes(answer(one("03.09.02"), one("03.09.02", { confidence: "possible" })));
    expect(kept).toHaveLength(1);
    expect(kept[0]?.confidence).toBe("certain");
  });

  it("caps how much one image may assert", () => {
    const many = Array.from({ length: 40 }, (_, i) =>
      one(`26.01.${String(i + 1).padStart(2, "0")}`),
    );
    expect(selectCodes(answer(...many)).length).toBeLessThanOrEqual(CLASSIFY_LIMIT);
  });

  it("treats an unrecognised confidence as the weakest, never the strongest", () => {
    // A model that returns something outside the enum has not told prop the
    // element is certain, and reading it as certain would overstate the query.
    expect(selectCodes(answer(one("03.09.02", { confidence: "very sure" })))[0]?.confidence).toBe(
      "possible",
    );
  });

  it("survives a shape that is not an answer at all", () => {
    for (const junk of [null, undefined, {}, { codes: "03.09.02" }, { codes: [null, 7] }]) {
      expect(selectCodes(junk)).toEqual([]);
    }
  });
});

describe("the manual the model is given", () => {
  it("carries USPTO's own name for every code it may choose", () => {
    const digest = taxonomyDigest();
    // If a code is in the digest it is in `describeCode`, so anything the model
    // copies back can be named on screen for the reader to check.
    for (const code of ["03.09.02", "26.01.11", "26.09.01", "05.09.05"]) {
      expect(digest).toContain(code);
      expect(describeCode(code)).toBeTruthy();
    }
  });

  it("keeps the hierarchy rather than flattening 1,400 strings", () => {
    // A model reading "## 26 Geometric figures" above its divisions can find
    // the right neighbourhood; a flat list gives it no structure to navigate.
    const digest = taxonomyDigest();
    expect(digest).toMatch(/## 26 /);
    expect(digest).toMatch(/### 26\.01 /);
  });

  it("forbids naming the brand, like every other prompt here", () => {
    // A model that recognises a logo classifies the conclusion it already
    // assumed, and fails for exactly the unknown marks this exists to find.
    expect(CLASSIFY_PROMPT).toMatch(/not name the company, brand or product/i);
  });

  it("asks for the carrier and the markings by name", () => {
    // What the word-based path kept missing: a striped four-sided panel is
    // catalogued by its panel and its stripes.
    expect(CLASSIFY_PROMPT).toMatch(/panel, border or outline/i);
    expect(CLASSIFY_PROMPT).toMatch(/stripes, bars or bands/i);
  });
});

describe("classifiedElements", () => {
  it("presents a classification in the shape the rest of the pipeline reads", () => {
    const [element] = classifiedElements([
      { code: "03.09.02", because: "a flat-tailed animal", confidence: "certain" },
    ]);

    expect(element?.term).toBe("a flat-tailed animal");
    expect(element?.confidence).toBe("certain");
    expect(element?.hits[0]?.code).toBe("03.09.02");
    // USPTO's wording travels with it, so the screen can show its work.
    expect(element?.hits[0]?.matched).toMatch(/Small mammals/);
  });

  it("falls back to USPTO's own name when the model gave no reason", () => {
    const [element] = classifiedElements([{ code: "03.09.02", because: "", confidence: "likely" }]);
    expect(element?.term).toMatch(/Small mammals/);
  });
});
