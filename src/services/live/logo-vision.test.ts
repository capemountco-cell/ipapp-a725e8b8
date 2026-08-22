import { describe, expect, it } from "vitest";

import {
  ACCEPTED_IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  READING_PROMPT,
  READING_SCHEMA,
  isAcceptedImageType,
  normalizeReading,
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
