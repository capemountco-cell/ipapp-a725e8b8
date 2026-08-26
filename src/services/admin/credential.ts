/**
 * The operator credential's rules and its key derivation. Pure.
 *
 * WHY THE CREDENTIAL MOVED OUT OF THE ENVIRONMENT. `/aaravos` used to read
 * `PROP_ADMIN_PASSWORD` and `PROP_ADMIN_PIN`, so a deployment that had not set
 * them showed its own operator a panel explaining which two server secrets to
 * add and telling them to publish. Nothing else in prop asks that of anybody,
 * the requirement is invisible from the code, and a working deployment sat dark
 * behind it. The credential is CLAIMED now: the first person to reach the panel
 * sets a password and a PIN, and that pair is the operator from then on.
 *
 * NOTHING HERE READS OR STORES A SECRET. This module turns a password and a PIN
 * into digests; `credential.server.ts` sends those digests to Postgres, which
 * holds nothing else. The raw values exist for the length of one request.
 *
 * PBKDF2-SHA256, and it is chosen rather than inherited. The deploy target is a
 * Workers runtime: no native modules, so bcrypt, scrypt and Argon2 are all out,
 * and PBKDF2 is what WebCrypto actually implements there. `ITERATIONS` follows
 * OWASP's current figure for PBKDF2-HMAC-SHA256.
 */

/** OWASP's current recommendation for PBKDF2-HMAC-SHA256. */
export const ITERATIONS = 210_000;

/**
 * The floor the database also enforces.
 *
 * It is checked in BOTH places on purpose: the constant here can be lowered by
 * an edit, and `prop_admin_claim` is reachable by any anonymous caller, so a
 * weakened client must not be able to write a weakly-derived digest into the
 * one row that stands between a stranger and the panel.
 */
export const MIN_ITERATIONS = 100_000;

/** The operator's PIN. Four digits, because the pad's fourth key is the submit. */
export const ADMIN_PIN_LENGTH = 4;

/** Long enough to be worth a lockout defending. */
export const ADMIN_PASSWORD_MIN = 10;

/**
 * WHY THE TWO FACTORS ARE DERIVED SEPARATELY RATHER THAN CONCATENATED.
 *
 * A single digest over `password + pin` would be one comparison and would
 * behave identically for every legitimate sign-in. It would also make the two
 * factors inseparable for anything else — rotating a PIN, or ever checking one
 * without the other — and it hides from a reader that there are two. Two
 * digests, two labels, one salt.
 */
const LABEL = { password: "prop-admin-password", pin: "prop-admin-pin" } as const;

const hex = (bytes: ArrayBuffer): string =>
  [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");

/** A fresh per-deployment salt. 32 bytes, hex — the length the database checks. */
export function newSalt(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return hex(bytes.buffer);
}

/**
 * One factor, as a 64-character hex digest.
 *
 * The label is mixed in with the salt so the same string used as a password and
 * as a PIN derives to two different values — otherwise a PIN of "1234" and a
 * password of "1234" would produce identical digests sitting in adjacent
 * columns, which is a tell nobody should be handed.
 */
export async function deriveFactor(
  factor: keyof typeof LABEL,
  value: string,
  salt: string,
  iterations: number,
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(value),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: new TextEncoder().encode(`${LABEL[factor]}:${salt}`),
      iterations,
    },
    key,
    256,
  );
  return hex(bits);
}

export interface DerivedCredential {
  passwordHash: string;
  pinHash: string;
}

/** Both factors, derived concurrently because neither depends on the other. */
export async function deriveCredential(
  password: string,
  pin: string,
  salt: string,
  iterations: number,
): Promise<DerivedCredential> {
  const [passwordHash, pinHash] = await Promise.all([
    deriveFactor("password", password, salt, iterations),
    deriveFactor("pin", pin, salt, iterations),
  ]);
  return { passwordHash, pinHash };
}

/** The digest of a session token, which is all the database ever sees of one. */
export async function tokenDigest(token: string): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)));
}

/* ---------- what may be claimed ---------- */

/**
 * Why a proposed credential is refused, or nothing.
 *
 * IT IS CHECKED AT THE CLAIM AND NEVER AT THE SIGN-IN. A rule applied to an
 * existing credential would lock its owner out of their own panel the day the
 * rule changed, which is the failure this whole change exists to remove.
 */
export type CredentialProblem = "short-password" | "password-mismatch" | "bad-pin" | "weak-pin";

export const CREDENTIAL_PROBLEM: Record<CredentialProblem, string> = {
  "short-password": `A password of at least ${ADMIN_PASSWORD_MIN} characters.`,
  "password-mismatch": "Those two passwords are different.",
  "bad-pin": `A PIN of exactly ${ADMIN_PIN_LENGTH} digits.`,
  /*
    Refused for the same reason `isWeakPin` refuses them on an account: this is
    not theatre standing in for the lockout, it is that whoever is holding the
    phone tries 0000 first, and a four-digit space cannot afford the obvious
    ones.
  */
  "weak-pin": "Not a repeated digit or a straight run — those get tried first.",
};

export function readCredentialProblem(input: {
  password: string;
  confirm: string;
  pin: string;
}): CredentialProblem | undefined {
  if (input.password.length < ADMIN_PASSWORD_MIN) return "short-password";
  /*
    THE PASSWORD IS CONFIRMED, AND THAT IS NOT OPTIONAL HERE. There is no reset
    path — prop holds no address to mail one to and this credential is not an
    account — so a password mistyped once at the claim is a panel nobody can
    ever open again. The § Accounts screen repeats a password for exactly this
    reason and this one has less recourse, not more.
  */
  if (input.password !== input.confirm) return "password-mismatch";
  if (!new RegExp(`^\\d{${ADMIN_PIN_LENGTH}}$`).test(input.pin)) return "bad-pin";

  const digits = [...input.pin].map(Number);
  const allSame = digits.every((d) => d === digits[0]);
  const run = (delta: number) => digits.every((d, i) => i === 0 || d - digits[i - 1]! === delta);
  if (allSame || run(1) || run(-1)) return "weak-pin";

  return undefined;
}
