/**
 * The distinction the bell was missing.
 *
 * "Try again in a moment" is advice, and it was being given about a store that
 * did not exist — so every tap on every device produced a sentence promising
 * something prop could never deliver. These assert the two halves stay apart:
 * a request that missed is worth retrying, and a function that is not there is
 * not.
 */
import { describe, expect, it } from "vitest";
import { problemFor, storeMissing } from "./store-outcome";

describe("storeMissing", () => {
  it("reads PostgREST's missing-function code as an absent store", () => {
    /*
      THE CODE THIS WAS BUILT FOR. PostgREST answers `PGRST202` when a function
      is not in its schema cache, which is exactly what a rolled-back migration
      leaves behind — and what `prop_push_claim_keys` answered on every subscribe.
    */
    expect(storeMissing({ code: "PGRST202" })).toBe(true);
  });

  it("reads Postgres's own undefined-object codes the same way", () => {
    expect(storeMissing({ code: "42883" })).toBe(true); // undefined_function
    expect(storeMissing({ code: "42P01" })).toBe(true); // undefined_table
  });

  it("counts a permission denial as absent, because no retry fixes one either", () => {
    // A different cause and the same consequence: the caller cannot reach the
    // store, and the repair belongs to the operator rather than to the reader.
    expect(storeMissing({ code: "42501" })).toBe(true);
  });

  it("does not claim a transport failure is an absent store", () => {
    // A timeout, a reset or a 503 carries no code prop can read, and reporting
    // one as absent would withdraw a retry that really might work.
    expect(storeMissing({})).toBe(false);
    expect(storeMissing(null)).toBe(false);
    expect(storeMissing(undefined)).toBe(false);
    expect(storeMissing({ code: "57014" })).toBe(false); // query_canceled
    expect(storeMissing({ code: null })).toBe(false);
  });
});

describe("problemFor", () => {
  it("names the two outcomes the screen phrases differently", () => {
    expect(problemFor({ code: "PGRST202" })).toBe("no-store");
    expect(problemFor({ code: "57014" })).toBe("unreachable");
    expect(problemFor(null)).toBe("unreachable");
  });
});
