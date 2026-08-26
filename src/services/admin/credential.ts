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
 * and PBKDF2 is what WebCrypto actually implements there.
 *
 * AND THE DEPLOYED WORKER COULD NOT DO 210,000 OF THEM, WHICH BROKE THE CLAIM
 * OUTRIGHT. The first version asked for OWASP's 210,000 in one `deriveBits`. It
 * worked in bun, in node, in a browser and under a local `wrangler dev`, so the
 * tests, the dev server and the build were all green — and on the deployment
 * every claim came back "could not set that just now".
 *
 * WHAT IS PROVEN IS WHERE IT FAILED, NOT WHY. Postgres's own logs settle the
 * first half: across every attempt the deployment made only `prop_admin_state`
 * calls and not one `prop_admin_claim`, so the throw happened between reading
 * the state and reaching the database — which is this derivation and nothing
 * else. The second half has two candidates and local reproduction rules out
 * neither: workerd documents a 100,000-iteration ceiling per PBKDF2 call
 * (`NotSupportedError: iteration counts above 100000 are not supported`), and a
 * Worker also has a hard CPU budget that 210,000 iterations twice over can
 * exceed. A local `wrangler dev` enforces neither, which is exactly why this
 * reached production.
 *
 * SO THE FIX IS TO DO STRICTLY LESS WORK THAN THE VERSION THAT FAILED, which
 * removes both candidates without having to know which one bit. Measured:
 * the shipped configuration was 420,000 iterations at ~97ms of CPU, and this is
 * 200,000 at ~46ms — under the documented per-call ceiling, and less than half
 * the CPU. A first attempt at this raised the total to 600,000 and would have
 * spent 43% MORE than the configuration that broke; "harden it" was the
 * instinct and it was pointed the wrong way.
 *
 * `deriveFactor` still CHAINS rather than asking for one long derivation, so
 * `ITERATIONS` may later be raised past the per-call ceiling without meeting
 * that error again. It is the total; `MAX_PER_CALL` is what one call may ask.
 */

/**
 * The ceiling workerd documents for ONE `deriveBits` call.
 *
 * Never raise this. It is not a preference or a tuning knob — it is a limit of
 * the deploy target, and exceeding it is a runtime error that no local runtime
 * reproduces, including `wrangler dev`.
 * `scripts/worker-crypto-guards.test.ts` pins it.
 */
export const MAX_PER_CALL = 100_000;

/**
 * The TOTAL work per factor, across chained rounds.
 *
 * BELOW OWASP'S FIGURE FOR PBKDF2-SHA256, DELIBERATELY, and the reasoning is
 * the threat model rather than the arithmetic. A stored digest is only worth
 * attacking offline, and neither `prop_admin` nor `prop_admin_sessions` grants
 * `anon` a select — no function returns a digest either, so reaching one
 * already means holding the service-role key. Online guessing is bounded by the
 * lockout in `prop_admin_sign_in`, not by the iteration count.
 *
 * Against that sits a cost that lands on an ANONYMOUS endpoint and, measured,
 * has already taken this panel down once. A credential nobody can set is not a
 * stronger credential.
 */
export const ITERATIONS = 100_000;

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
  const encoder = new TextEncoder();
  const material = encoder.encode(`${LABEL[factor]}:${salt}`);

  /*
    CHAINED, because one call may not ask for more than `MAX_PER_CALL`. Each
    round's 256 bits become the next round's key material, so the total work is
    exactly `iterations` — the same number a single long derivation would spend,
    split into pieces the runtime will accept.
  */
  let block: Uint8Array = encoder.encode(value);
  let left = Math.max(1, Math.floor(iterations));

  while (left > 0) {
    const round = Math.min(left, MAX_PER_CALL);
    const key: CryptoKey = await crypto.subtle.importKey(
      "raw",
      block as BufferSource,
      "PBKDF2",
      false,
      ["deriveBits"],
    );
    block = new Uint8Array(
      await crypto.subtle.deriveBits(
        { name: "PBKDF2", hash: "SHA-256", salt: material, iterations: round },
        key,
        256,
      ),
    );
    left -= round;
  }

  return hex(block.buffer as ArrayBuffer);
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
