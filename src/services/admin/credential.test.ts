/**
 * The operator credential's rules and its derivation.
 *
 * WHAT IS WORTH PINNING HERE is not that PBKDF2 works — WebCrypto's does —
 * but the three decisions around it that a later edit could quietly undo: that
 * the two factors derive to DIFFERENT values from the same input, that the
 * iteration count stays above the floor the database also enforces, and that
 * the claim rules refuse the credentials a four-digit PIN cannot afford.
 */
import { describe, expect, it } from "vitest";
import {
  ADMIN_PASSWORD_MIN,
  ADMIN_PIN_LENGTH,
  ITERATIONS,
  MIN_ITERATIONS,
  deriveCredential,
  deriveFactor,
  newSalt,
  readCredentialProblem,
  tokenDigest,
} from "./credential";

describe("derivation", () => {
  /*
   * THE LABEL IS WHY THIS MATTERS. Without it a PIN of "1234" and a password of
   * "1234" would derive to the same 64 characters, sitting in adjacent columns
   * of one row — a tell nobody reading that table should be handed.
   */
  it("derives one string to two different digests under the two labels", async () => {
    const salt = newSalt();
    const asPassword = await deriveFactor("password", "1234", salt, MIN_ITERATIONS);
    const asPin = await deriveFactor("pin", "1234", salt, MIN_ITERATIONS);
    expect(asPassword).not.toBe(asPin);
    expect(asPassword).toMatch(/^[0-9a-f]{64}$/);
    expect(asPin).toMatch(/^[0-9a-f]{64}$/);
  });

  it("derives the same digest twice from the same inputs", async () => {
    const salt = newSalt();
    const a = await deriveCredential("a-real-password", "4071", salt, MIN_ITERATIONS);
    const b = await deriveCredential("a-real-password", "4071", salt, MIN_ITERATIONS);
    expect(a).toEqual(b);
  });

  it("derives a different digest under a different salt", async () => {
    const a = await deriveFactor("password", "a-real-password", newSalt(), MIN_ITERATIONS);
    const b = await deriveFactor("password", "a-real-password", newSalt(), MIN_ITERATIONS);
    expect(a).not.toBe(b);
  });

  /*
   * A SALT IS 32 BYTES BECAUSE THE DATABASE REFUSES ANYTHING SHORTER.
   * `prop_admin_claim` checks `length(p_salt) >= 32`, so a shortened salt here
   * would not weaken the digest — it would make every claim silently fail.
   */
  it("mints a salt the database will accept, and a different one each time", () => {
    expect(newSalt()).toMatch(/^[0-9a-f]{64}$/);
    expect(newSalt()).not.toBe(newSalt());
  });

  /*
   * THE FLOOR IS ENFORCED IN POSTGRES TOO, and this is the reminder of why:
   * `prop_admin_claim` is reachable by any anonymous caller, so a weakened
   * client must not be able to write a weakly-derived digest into the one row
   * standing between a stranger and the panel.
   */
  it("keeps the iteration count above the floor the database enforces", () => {
    expect(ITERATIONS).toBeGreaterThanOrEqual(MIN_ITERATIONS);
    expect(MIN_ITERATIONS).toBeGreaterThanOrEqual(100_000);
  });

  /*
   * A FIXED VECTOR, so a change of algorithm fails here rather than by silently
   * invalidating every live session: the database compares this exact string
   * against `encode(digest(token, 'sha256'), 'hex')`, and the two derivations
   * live in different languages in different files.
   */
  it("digests a session token the way Postgres does", async () => {
    expect(await tokenDigest("prop")).toBe(
      "e835d0bf51a4ea9360cc0329a8272f67aba5513218435577aa7ae3811f1747e8",
    );
  });
});

describe("what may be claimed", () => {
  const good = { password: "a-real-password", confirm: "a-real-password", pin: "4071" };

  it("accepts a credential that meets every rule", () => {
    expect(readCredentialProblem(good)).toBeUndefined();
  });

  it("refuses a password below the minimum", () => {
    const short = "x".repeat(ADMIN_PASSWORD_MIN - 1);
    expect(readCredentialProblem({ password: short, confirm: short, pin: "4071" })).toBe(
      "short-password",
    );
  });

  /*
   * THERE IS NO RESET BEHIND THIS ONE. prop holds no address to mail one to and
   * this is not an account, so a password mistyped once at the claim is a panel
   * nobody can ever open again.
   */
  it("refuses a password that was not repeated identically", () => {
    expect(readCredentialProblem({ ...good, confirm: "a-real-passwerd" })).toBe(
      "password-mismatch",
    );
  });

  it.each(["", "40", "40711", "40a1"])("refuses %o as a PIN", (pin) => {
    expect(readCredentialProblem({ ...good, pin })).toBe("bad-pin");
  });

  /*
   * A FOUR-DIGIT SPACE CANNOT AFFORD THE OBVIOUS ONES. Not theatre standing in
   * for the lockout — whoever is holding the phone tries 0000 first.
   */
  it.each(["0000", "1111", "1234", "3456", "9876", "4321"])("refuses %o as weak", (pin) => {
    expect(readCredentialProblem({ ...good, pin })).toBe("weak-pin");
  });

  it("allows an ordinary PIN that merely contains a run", () => {
    expect(readCredentialProblem({ ...good, pin: "1239" })).toBeUndefined();
    expect(ADMIN_PIN_LENGTH).toBe(4);
  });
});
