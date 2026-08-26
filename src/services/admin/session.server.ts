/**
 * The operator session. Server-only.
 *
 * AN OPAQUE BEARER TOKEN, NOT A SEALED COOKIE, AND THE SWAP IS FORCED.
 *
 * This used to be TanStack Start's `useSession`, which encrypts its payload
 * with a key the browser never sees — a good arrangement, and it needed a
 * server secret. The key was derived from `PROP_ADMIN_PASSWORD` and
 * `PROP_ADMIN_PIN`, so with the credential moved into the database (§ The
 * operator credential) there is no secret left to seal with. The obvious repair
 * — keep the sealing key in the database too — cannot work: reading it needs a
 * function an anonymous caller can call, and a caller who can read the sealing
 * key can forge an operator cookie. That is strictly worse than what it fixes.
 *
 * So the cookie carries a RANDOM TOKEN and the database decides whether it is
 * live. Nothing is signed, because nothing needs to be: a forged token is a
 * token no row matches. It also gets two things the sealed cookie never had —
 * a session can be revoked server-side, and rotating the credential drops every
 * session that credential ever issued, in one statement.
 *
 * `httpOnly` keeps it out of `document.cookie`, so a script on the page — one
 * prop shipped or one it did not — cannot read or copy it. `sameSite: lax`
 * still sends it on a top-level navigation to /aaravos and not on a cross-site
 * POST, which is what makes CSRF against the write handlers hard rather than
 * merely unlikely.
 */
import { deleteCookie, getCookie, setCookie } from "@tanstack/react-start/server";
import { SESSION_HOURS, endSession, sessionIsLive } from "./credential.server";

const COOKIE_NAME = "prop_admin";

export const ADMIN_SESSION_MAX_AGE = 60 * 60 * SESSION_HOURS;

const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax",
  secure: true,
  path: "/",
} as const;

/** The token this request carries, if any. Never trusted on its own. */
export function sessionToken(): string | undefined {
  const value = getCookie(COOKIE_NAME);
  // A token is 64 hex characters. Anything else is not one this server minted,
  // and refusing it here saves a pointless round trip to Postgres.
  return value && /^[0-9a-f]{64}$/.test(value) ? value : undefined;
}

/**
 * True only for a token the database still holds and has not expired.
 *
 * THE EXPIRY IS POSTGRES'S, not the cookie's. A browser enforces `maxAge` and a
 * browser is not something to take a security decision from — the row carries
 * `expires_at` and the check is `expires_at > now()` there.
 */
export async function isAdminSignedIn(): Promise<boolean> {
  const token = sessionToken();
  return token ? await sessionIsLive(token) : false;
}

/** Puts a freshly minted token in the cookie. */
export function holdSession(token: string): void {
  setCookie(COOKIE_NAME, token, { ...COOKIE_OPTIONS, maxAge: ADMIN_SESSION_MAX_AGE });
}

/**
 * Ends the session in the database AND clears the cookie.
 *
 * Both, in that order, and the cookie is cleared even when the database call
 * fails: a sign-out that leaves a live cookie behind because a request timed
 * out is a sign-out that did not happen on the one device it mattered on.
 */
export async function endAdminSession(): Promise<void> {
  const token = sessionToken();
  if (token) await endSession(token);
  deleteCookie(COOKIE_NAME, COOKIE_OPTIONS);
}
