/**
 * Username identity, with no email anywhere in the product.
 *
 * Supabase Auth has no username-only provider — every signup path wants an
 * email or a phone. The usual workaround is a lookup table mapping username to
 * the address actually registered, but that table has to be readable by an
 * anonymous request (you need it *before* you are signed in), which makes every
 * username in the system public.
 *
 * Deriving the address from the username instead removes the table and the
 * exposure with it: sign-in computes the same string the signup did, locally,
 * and nothing about the account set is queryable. Supabase still owns password
 * hashing, rate limiting and sessions — the parts worth never hand-rolling.
 *
 * These are pure functions with no I/O so they can be tested directly.
 */

/**
 * `.internal` is reserved by ICANN for private use and will never be delegated,
 * so this address can never resolve, no mail is ever addressed anywhere real,
 * and a leaked address list cannot be mailed.
 *
 * Not `.invalid`, which is the more obvious RFC 2606 choice and was the first
 * attempt: Supabase's own validator rejects it outright with
 * `email_address_invalid`, so every signup failed. Verified against the live
 * API — `.internal` passes validation where `.invalid` does not.
 */
const IDENTITY_DOMAIN = "prop.internal";

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 32;

/**
 * Case- and spacing-insensitive, because a username typed on a phone keyboard
 * arrives with stray capitals and trailing spaces, and "Nick" failing to sign
 * in an account created as "nick" is indefensible.
 */
export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export type UsernameProblem =
  { ok: true } | { ok: false; reason: "too-short" | "too-long" | "charset"; message: string };

/**
 * The charset is deliberately narrow. A username here is also the local part of
 * an address, so anything outside this set risks a value Supabase's own email
 * validation rejects at signup — which would surface as an opaque failure on a
 * field the user cannot see.
 */
export function checkUsername(raw: string): UsernameProblem {
  const name = normalizeUsername(raw);

  if (name.length < USERNAME_MIN) {
    return {
      ok: false,
      reason: "too-short",
      message: `Use at least ${USERNAME_MIN} characters.`,
    };
  }
  if (name.length > USERNAME_MAX) {
    return {
      ok: false,
      reason: "too-long",
      message: `Use at most ${USERNAME_MAX} characters.`,
    };
  }
  // Must start and end alphanumeric; dots, dashes and underscores may appear
  // between. No consecutive separators, which keeps the derived address valid.
  if (!/^[a-z0-9]([a-z0-9._-]*[a-z0-9])?$/.test(name) || /[._-]{2,}/.test(name)) {
    return {
      ok: false,
      reason: "charset",
      message: "Use letters and numbers, optionally separated by . _ or -",
    };
  }
  return { ok: true };
}

/**
 * The address Supabase actually registers. Never shown, never typed, never
 * mailed — an internal key derived from the username.
 */
export function identityAddress(username: string): string {
  return `${normalizeUsername(username)}@${IDENTITY_DOMAIN}`;
}

/** The inverse, for rendering the signed-in name from a session. */
export function usernameFromAddress(address: string): string | undefined {
  const suffix = `@${IDENTITY_DOMAIN}`;
  if (!address.endsWith(suffix)) return undefined;
  const name = address.slice(0, -suffix.length);
  return name.length > 0 ? name : undefined;
}

/**
 * The password rule, in ONE place.
 *
 * It was the literal `8` in the length check, the literal `8` in the message
 * that explains the check, and would have been a third literal in the hint
 * under the field. A rule stated three times is a rule that gets changed twice.
 */
export const PASSWORD_MIN = 8;

export const PIN_LENGTH = 6;

/** A PIN is exactly `PIN_LENGTH` digits. Nothing else is accepted. */
export function isValidPin(pin: string): boolean {
  return new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin);
}

/**
 * Rejects the PINs that carry no entropy in practice.
 *
 * This is not security theatre standing in for a rate limit — the PIN never
 * reaches a server, so there is nothing to brute-force remotely. It matters
 * because the PIN encrypts the stored session on this device: "000000" or a
 * straight run is the first thing anyone holding the phone would try.
 */
export function isWeakPin(pin: string): boolean {
  if (!isValidPin(pin)) return false;
  const digits = [...pin].map(Number) as number[];
  const allSame = digits.every((d) => d === digits[0]);
  const step = (delta: number) => digits.every((d, i) => i === 0 || d - digits[i - 1]! === delta);
  return allSame || step(1) || step(-1);
}
