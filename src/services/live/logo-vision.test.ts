import { describe, expect, it } from "vitest";

import {
  ACCEPTED_IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  READING_PROMPT,
  READING_SCHEMA,
  describeUnreadable,
  isAcceptedImageType,
  isReadingResult,
  normalizeReading,
  type LogoUnreadable,
} from "./logo-vision";

describe("the reading contract", () => {
  it("asks for words and never for codes", () => {
    /*
     * The rule the whole design rests on. If the model were asked for design
     * codes directly it would invent register vocabulary, and a confidently
     * wrong code is indistinguishable from a right one until someone checks
     * the register. USPTO's manual assigns every code prop uses.
     */
    expect(READING_PROMPT).toMatch(/do NOT output design codes/i);
    expect(JSON.stringify(READING_SCHEMA)).toMatch(/Never a code/i);
  });

  it("forbids naming the brand", () => {
    // A model that recognises a logo will answer "the Buc-ee's beaver", which
    // has prop searching for a conclusion it already assumed — and fails for
    // exactly the unknown marks this feature exists to find.
    expect(READING_PROMPT).toMatch(/do NOT name the company, brand, or product/i);
  });

  it("constrains the shape rather than hoping for it", () => {
    expect(READING_SCHEMA.additionalProperties).toBe(false);
    expect(READING_SCHEMA.required).toContain("elements");
    expect(READING_SCHEMA.properties.elements.items.properties.confidence.enum).toEqual([
      "certain",
      "likely",
      "possible",
    ]);
  });
});

describe("normalizeReading", () => {
  it("keeps a well-formed reading intact", () => {
    const reading = normalizeReading({
      elements: [
        { term: "beaver", confidence: "certain" },
        { term: "baseball cap", confidence: "likely", note: "worn backwards" },
      ],
      words: ["BUC-EE'S"],
      summary: "A cartoon beaver in a cap.",
      isFigurative: true,
    });

    expect(reading?.elements).toHaveLength(2);
    expect(reading?.elements[0]).toEqual({ term: "beaver", confidence: "certain" });
    expect(reading?.elements[1]?.note).toBe("worn backwards");
    expect(reading?.words).toEqual(["BUC-EE'S"]);
    expect(reading?.isFigurative).toBe(true);
  });

  it("reads an unrecognised confidence as the WEAKEST, never the strongest", () => {
    // A formatting slip must not be able to raise prop's stated confidence.
    const reading = normalizeReading({
      elements: [{ term: "beaver", confidence: "very sure indeed" }],
      words: [],
      summary: "",
      isFigurative: true,
    });
    expect(reading?.elements[0]?.confidence).toBe("possible");
  });

  it("treats a missing isFigurative as false", () => {
    // Claiming a mark is figurative when the model did not say so sends prop
    // looking for design matches that cannot exist.
    expect(normalizeReading({ elements: [], words: [], summary: "" })?.isFigurative).toBe(false);
  });

  it("drops elements with no usable term", () => {
    const reading = normalizeReading({
      elements: [{ term: "  ", confidence: "certain" }, { confidence: "certain" }, null, "beaver"],
      words: [],
      summary: "",
      isFigurative: true,
    });
    expect(reading?.elements).toEqual([]);
  });

  it("deduplicates transcribed words", () => {
    const reading = normalizeReading({
      elements: [],
      words: ["SUPER", "SUPER", " FUELS "],
      summary: "",
      isFigurative: true,
    });
    expect(reading?.words).toEqual(["SUPER", "FUELS"]);
  });

  it("returns undefined for anything that is not an object", () => {
    for (const bad of [null, undefined, "reading", 42]) {
      expect(normalizeReading(bad)).toBeUndefined();
    }
  });
});

describe("upload limits", () => {
  it("accepts the image types the API takes", () => {
    for (const type of ACCEPTED_IMAGE_TYPES) expect(isAcceptedImageType(type)).toBe(true);
    expect(isAcceptedImageType("image/svg+xml")).toBe(false);
    expect(isAcceptedImageType("application/pdf")).toBe(false);
  });

  it("caps below the API's own limit, with room for base64 expansion", () => {
    // A 5MB file is roughly 6.7MB encoded and would be rejected in transit,
    // after prop had already accepted it from the user.
    expect(MAX_IMAGE_BYTES).toBeLessThan(5_000_000 * 0.75);
  });
});

describe("saying why an image could not be read", () => {
  const failure = (over: Partial<LogoUnreadable> = {}): LogoUnreadable => ({
    unreadable: "vendor-failed",
    attempts: [],
    ...over,
  });

  it("tells the two refusals that spend NOTHING apart from a vendor failure", () => {
    /*
     * The distinction that decides who can act. A file prop will not accept and
     * one over the size cap are refused before anything is transmitted, and are
     * the reader's to fix. A vendor refusing is the operator's, and nothing the
     * reader does to their picture will help.
     */
    const unsupported = describeUnreadable(failure({ unreadable: "unsupported-type" }));
    const large = describeUnreadable(failure({ unreadable: "too-large" }));

    expect(unsupported).toMatch(/nothing was sent and nothing was spent/);
    expect(large).toMatch(/nothing was sent and nothing was spent/);
    expect(describeUnreadable(failure({ attempts: ["OpenAI answered 401"] }))).not.toMatch(
      /nothing was sent/,
    );
  });

  /*
   * IT IS STILL THE FOUR-WAY DISTINCTION, JUST NOT IN PROP'S OWN TERMS. This
   * once read "no vision provider configured", which told a reader something
   * about prop's billing rather than about their image — and they can do
   * nothing with it. What has to survive is that the picture is not blamed and
   * that trying again is offered; § operator detail guards the rest.
   */
  it("puts an unreachable reader on prop rather than on the image", () => {
    const message = describeUnreadable(failure({ unreadable: "no-vendor" }));

    expect(message).toMatch(/unavailable just now/i);
    expect(message).toMatch(/not a finding about the mark/);
    expect(message).toMatch(/try again/i);
    // And never in prop's own terms — that is the whole correction.
    expect(message).not.toMatch(/configured|credential|api key/i);
  });

  it("repeats what each vendor said, in order", () => {
    const message = describeUnreadable(
      failure({ attempts: ["OpenAI answered 401", "Google answered 403"] }),
    );

    expect(message).toContain("OpenAI answered 401");
    expect(message).toContain("Google answered 403");
    expect(message.indexOf("OpenAI")).toBeLessThan(message.indexOf("Google"));
  });

  it("still refuses to imply a finding about the mark", () => {
    // Every branch. A failed retrieval is never evidence about the logo.
    for (const reason of [
      "unsupported-type",
      "too-large",
      "no-vendor",
      "vendor-failed",
      "error",
    ] as const) {
      const message = describeUnreadable(failure({ unreadable: reason, attempts: ["X failed"] }));
      expect(message).not.toMatch(/nothing (similar|like)/i);
      expect(message.length).toBeGreaterThan(0);
    }
  });

  it("reads a success as a success and a failure as a failure", () => {
    expect(
      isReadingResult({ reading: {} as never, elements: [], codes: [], codeWeights: [] }),
    ).toBe(true);
    expect(isReadingResult(failure())).toBe(false);
  });
});

describe("the manual's own vocabulary", () => {
  it("asks for 'numeral' and 'letter' by name", () => {
    /*
     * USPTO's Design Search Code Manual is a CONTROLLED vocabulary, and a plain
     * everyday word can miss it entirely. Probed against the live manual:
     * `?query=numeral` returns twenty curated codes led by 27.01.02, while
     * `?query=number seven` returns ZERO and buries the relevant code sixth in
     * the full-text hits behind five seven-pointed stars.
     *
     * So a model that says "number seven" gets no code at all, and the screen
     * says "no code in USPTO's manual" for the most distinctive element in the
     * mark. That is how a 7-Eleven knock-off came back ranked on its border
     * alone: the big red 7 contributed nothing to the search.
     */
    expect(READING_PROMPT).toMatch(/\bnumeral\b/i);
    expect(READING_PROMPT).toMatch(/\bletter\b/i);
  });

  it("still forbids the model from emitting a code", () => {
    // Naming the manual's vocabulary is not the same as naming its codes, and
    // the second is the thing this design exists to prevent.
    expect(READING_PROMPT).toMatch(/do NOT output design codes/i);
  });
});
