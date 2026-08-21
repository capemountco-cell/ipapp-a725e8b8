/**
 * prop collects no email, but Supabase Auth has no username-only provider, so
 * the username is mapped to a derived internal address instead. Two properties
 * of that mapping are load-bearing and pinned here.
 *
 * It must be deterministic, because there is no lookup table: sign-in recomputes
 * the same address signup registered. If the mapping ever drifts — a trim
 * removed, casing handled differently — every existing account becomes
 * unreachable with no error that explains why.
 *
 * And it must be total over the accepted charset, because the derived value
 * has to survive Supabase's own email validation. A username that produces an
 * address Supabase rejects fails at signup on a field the user cannot see.
 */
import { describe, expect, it } from "vitest";
import {
  PIN_LENGTH,
  checkUsername,
  identityAddress,
  isValidPin,
  isWeakPin,
  normalizeUsername,
  usernameFromAddress,
} from "./identity";

describe("normalizeUsername", () => {
  it("folds case and surrounding space", () => {
    // "Nick" failing to sign into an account created as "nick" is indefensible.
    for (const raw of ["nick", "Nick", "NICK", "  nick  ", "\tNick\n"]) {
      expect(normalizeUsername(raw), raw).toBe("nick");
    }
  });
});

describe("identityAddress", () => {
  it("is deterministic across equivalent spellings", () => {
    const forms = ["capemount", "CapeMount", " CAPEMOUNT ", "CapeMount  "];
    const addresses = new Set(forms.map(identityAddress));
    expect(addresses.size, `${forms.join(" / ")} produced ${addresses.size} addresses`).toBe(1);
  });

  it("uses a domain that can never resolve", () => {
    // ICANN reserves .internal for private use, so it will never be delegated:
    // no mail is ever addressed anywhere real and a leaked address list cannot
    // be mailed.
    expect(identityAddress("nick")).toBe("nick@prop.internal");
  });

  it("does not use .invalid, which Supabase rejects outright", () => {
    // The obvious RFC 2606 choice, and the first attempt here. Supabase's own
    // validator answers `email_address_invalid` for it, so every signup failed.
    // Pinned because .invalid is exactly what a future reader would "fix" this
    // back to.
    expect(identityAddress("nick")).not.toMatch(/\.invalid$/);
  });

  it("round-trips back to the username", () => {
    for (const name of ["nick", "cape.mount", "a-b_c", "x9"]) {
      expect(usernameFromAddress(identityAddress(name)), name).toBe(name);
    }
  });

  it("returns undefined for an address prop did not derive", () => {
    // A user from the application sharing this Supabase project signs in with a
    // real address. Rendering its local part as a prop username would be wrong.
    expect(usernameFromAddress("someone@example.com")).toBeUndefined();
    expect(usernameFromAddress("@prop.internal")).toBeUndefined();
  });
});

describe("checkUsername", () => {
  it("accepts names that make a valid address", () => {
    for (const name of ["nick", "cape.mount", "cape-mount", "cape_mount", "a1b2", "abc"]) {
      expect(checkUsername(name).ok, name).toBe(true);
    }
  });

  it("rejects lengths outside the bounds", () => {
    expect(checkUsername("ab").ok).toBe(false);
    expect(checkUsername("a".repeat(33)).ok).toBe(false);
  });

  it("rejects anything that would break the derived address", () => {
    // Leading/trailing or doubled separators, whitespace, and an embedded @ all
    // produce a local part Supabase's validator refuses.
    for (const bad of [".nick", "nick.", "-nick", "ni..ck", "ni ck", "ni@ck", "ni/ck", "ni+ck"]) {
      expect(checkUsername(bad).ok, bad).toBe(false);
    }
  });

  it("judges the normalized form, not the raw input", () => {
    expect(checkUsername("  Nick  ").ok).toBe(true);
  });

  it("explains the problem in the product's own terms", () => {
    const result = checkUsername("ab");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.message).toMatch(/at least/i);
      // Never leaks that an address exists behind the username.
      expect(result.message).not.toMatch(/email|address|@/i);
    }
  });
});

describe("PIN rules", () => {
  it("accepts exactly the right number of digits", () => {
    expect(isValidPin("1".repeat(PIN_LENGTH))).toBe(true);
    expect(isValidPin("1".repeat(PIN_LENGTH - 1))).toBe(false);
    expect(isValidPin("1".repeat(PIN_LENGTH + 1))).toBe(false);
  });

  it("rejects anything that is not a digit", () => {
    for (const bad of ["12345a", "12 345", "", "-12345", "12345."]) {
      expect(isValidPin(bad), bad).toBe(false);
    }
  });

  it("flags the PINs anyone holding the phone would try first", () => {
    // The PIN encrypts the stored session on this device, so the realistic
    // attack is a person with the handset, not a remote guesser.
    for (const weak of ["000000", "111111", "123456", "654321", "456789"]) {
      expect(isWeakPin(weak), weak).toBe(true);
    }
  });

  it("does not flag an ordinary PIN", () => {
    for (const fine of ["194728", "830512", "100200", "121212"]) {
      expect(isWeakPin(fine), fine).toBe(false);
    }
  });

  it("reports nothing about a PIN that is not valid in the first place", () => {
    expect(isWeakPin("123")).toBe(false);
    expect(isWeakPin("abcdef")).toBe(false);
  });
});
