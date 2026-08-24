/**
 * How an auth failure is worded.
 *
 * Supabase answers in its own vocabulary, some of which names an email the user
 * never entered. Every message is rewritten in the product's terms — and the
 * one that matters most is the network, because the generic fallback blames the
 * user's input for it.
 */
import { describe, expect, it } from "vitest";
import { readableError } from "./account";

describe("readableError", () => {
  it("renames a duplicate signup without mentioning an email", () => {
    const message = readableError("User already registered");
    expect(message).toBe("That username is taken.");
    expect(message).not.toMatch(/email/i);
  });

  it("states a credential mismatch in username terms", () => {
    expect(readableError("Invalid login credentials")).toBe(
      "That username and password do not match.",
    );
  });

  /*
   * THE CASE THAT SHIPPED SILENT AND THEN SHIPPED VAGUE. supabase-js does not
   * always reject on an unreachable project — it returns `{ error }` carrying
   * the fetch's own words, which fell through to "Could not complete that",
   * whose natural reading on a login form is that the password was wrong.
   */
  it.each([
    "TypeError: Failed to fetch",
    "Load failed", // Safari's wording, which is what arrives on an iPhone
    "NetworkError when attempting to fetch resource",
    "Network request failed",
    "The socket connection was closed unexpectedly",
    "AuthRetryableFetchError",
  ])("says the service could not be reached for %s", (raw) => {
    const message = readableError(raw);
    expect(message).toMatch(/could not reach the account service/);
    expect(message).toMatch(/nothing was changed/);
  });

  it("does not blame the network for an ordinary rejection", () => {
    expect(readableError("Password should be at least 6 characters")).not.toMatch(
      /could not reach/,
    );
    expect(readableError("something unexpected")).toBe("Could not complete that. Try again.");
  });

  it("keeps a rate limit distinct from an outage", () => {
    expect(readableError("Email rate limit exceeded")).toMatch(/Too many attempts/);
  });
});
