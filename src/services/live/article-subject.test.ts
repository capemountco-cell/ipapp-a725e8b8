import { describe, expect, it } from "vitest";
import { fallbackSubject, selectSubject, SUBJECT_PROMPT } from "./article-subject";

const CANDIDATES = ["fizz", "instacart", "partiful", "techcrunch"];

describe("selectSubject", () => {
  it("takes the model's order when every name is one prop extracted", () => {
    const result = selectSubject(
      { ranked: ["fizz", "instacart", "partiful", "techcrunch"], note: "Fizz is the plaintiff." },
      CANDIDATES,
      "gpt-5-nano",
    );
    expect(result?.subject).toBe("fizz");
    expect(result?.alternates).toEqual(["instacart", "partiful", "techcrunch"]);
    expect(result?.note).toBe("Fizz is the plaintiff.");
    expect(result?.model).toBe("gpt-5-nano");
  });

  /*
    THE GUARD THAT MAKES A MODEL ACCEPTABLE HERE AT ALL.

    Structurally the same as `selectCodes` in `design-classify.ts`: the prompt
    asks, the validator enforces. A name prop cannot point at in the address is
    a name it cannot show the evidence for — and a model asked about a URL will
    happily answer from what it remembers about the story rather than from what
    the reader pasted.
  */
  it("DROPS a name that was never in the address, however confident", () => {
    const result = selectSubject(
      { ranked: ["Snapchat", "fizz", "Meta Platforms"] },
      CANDIDATES,
      "gpt-5-nano",
    );
    expect(result?.subject).toBe("fizz");
    expect([result?.subject, ...(result?.alternates ?? [])]).not.toContain("Snapchat");
    expect([result?.subject, ...(result?.alternates ?? [])]).not.toContain("Meta Platforms");
  });

  it("keeps every candidate, so a ranking can reorder but never remove one", () => {
    const result = selectSubject({ ranked: ["partiful"] }, CANDIDATES);
    expect(result?.subject).toBe("partiful");
    // The three the model ignored come back in prop's own order.
    expect(result?.alternates).toEqual(["fizz", "instacart", "techcrunch"]);
  });

  it("matches case-insensitively and de-duplicates", () => {
    const result = selectSubject({ ranked: ["FIZZ", "Fizz", "  instacart "] }, CANDIDATES);
    expect(result?.subject).toBe("fizz");
    expect(result?.alternates[0]).toBe("instacart");
    expect(result?.alternates.filter((w) => w === "fizz")).toHaveLength(0);
  });

  it("survives a malformed or empty answer by keeping prop's order", () => {
    for (const value of [undefined, null, {}, { ranked: "fizz" }, { ranked: [1, 2] }]) {
      expect(selectSubject(value, CANDIDATES)?.subject, JSON.stringify(value)).toBe("fizz");
    }
  });

  it("returns nothing when there was nothing to rank", () => {
    expect(selectSubject({ ranked: ["fizz"] }, [])).toBeUndefined();
  });

  it("carries no model or note when the answer supplied neither", () => {
    const result = selectSubject({ ranked: ["fizz"], note: "   " }, CANDIDATES);
    expect(result?.note).toBeUndefined();
    expect(result?.model).toBeUndefined();
  });
});

describe("fallbackSubject", () => {
  it("leads with a repeated word, which is the one signal in a headline", () => {
    // "fizz" appears twice in the slug; nothing else does.
    expect(fallbackSubject(CANDIDATES, ["fizz"])?.subject).toBe("fizz");
  });

  it("keeps the address's own order when nothing repeats", () => {
    const result = fallbackSubject(CANDIDATES, []);
    expect(result?.subject).toBe("fizz");
    expect(result?.alternates).toEqual(["instacart", "partiful", "techcrunch"]);
  });

  it("carries no model, so a screen can tell prop's guess from a ranking", () => {
    // Without this the deterministic order looks exactly like a model's, which
    // is a confidence prop did not earn.
    expect(fallbackSubject(CANDIDATES, ["fizz"])?.model).toBeUndefined();
  });

  it("returns nothing with no candidates", () => {
    expect(fallbackSubject([], [])).toBeUndefined();
  });
});

describe("SUBJECT_PROMPT", () => {
  it("forbids inventing a name and forbids answering from memory", () => {
    // Both are the same failure: an answer prop cannot point at in the address.
    expect(SUBJECT_PROMPT).toMatch(/Never add a name that is not in the list/);
    expect(SUBJECT_PROMPT).toMatch(/Do not use anything you may remember/);
  });

  it("says the publisher is usually not the subject", () => {
    expect(SUBJECT_PROMPT).toMatch(/publisher is listed last and is usually NOT the subject/);
  });
});
