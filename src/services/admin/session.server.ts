/**
 * The operator session. Server-only.
 *
 * A SEALED COOKIE, NOT A FLAG. TanStack Start's `useSession` encrypts the
 * payload and checks its integrity with a key the browser never sees, so a
 * visitor can neither read what is in the cookie nor forge one — which a
 * `admin=true` cookie, or anything the client sends and the server believes,
 * would let them do trivially.
 *
 * THE SEALING KEY IS DERIVED FROM THE CREDENTIAL. Changing the password or the
 * PIN therefore invalidates every session that credential ever issued, with no
 * second secret to remember to rotate. `credentials.server.ts` owns that
 * derivation; nothing here reads an environment variable.
 *
 * UNCONFIGURED IS A REFUSAL. With no password and no PIN set there is no key,
 * so `adminSession` returns nothing and every caller treats that as signed out.
 * An admin panel that falls open when its credential is unset is worse than no
 * panel — it is a door that looks locked.
 */
import { useSession } from "@tanstack/react-start/server";
import { adminSessionKey } from "../live/credentials.server";

export interface AdminSessionData {
  /** Present only on a session this server sealed after a successful check. */
  admin?: true;
  /** When it was issued, so a stale one can be refused independently of the cookie. */
  at?: number;
}

/** Eight hours: long enough for a working session, short enough to expire. */
export const ADMIN_SESSION_MAX_AGE = 60 * 60 * 8;

const COOKIE_NAME = "prop_admin";

async function sessionManager() {
  const password = await adminSessionKey();
  if (!password) return undefined;

  /*
    Not a React hook despite the name — it is TanStack Start's server-side
    sealed-cookie helper, and this module is `.server.ts` with no React in it at
    all. Renaming the wrapper to `useAdminSession` to satisfy the rule would be
    worse: it would then look like a hook to every reader.
  */
  // eslint-disable-next-line react-hooks/rules-of-hooks
  return useSession<AdminSessionData>({
    password,
    name: COOKIE_NAME,
    maxAge: ADMIN_SESSION_MAX_AGE,
    cookie: {
      // `httpOnly` keeps it out of `document.cookie`, so a script on the page
      // — one prop shipped or one it did not — cannot read or copy it.
      httpOnly: true,
      // `lax` still sends it on a top-level navigation to /aaravos, and not on
      // a cross-site POST, which is what makes CSRF against the write handlers
      // hard rather than merely unlikely.
      sameSite: "lax",
      secure: true,
      path: "/",
    },
  });
}

/** True only for a session this server sealed and that has not aged out. */
export async function isAdminSignedIn(): Promise<boolean> {
  const session = await sessionManager();
  if (!session) return false;

  const { admin, at } = session.data;
  if (admin !== true || typeof at !== "number") return false;

  // Checked here as well as in the cookie's own maxAge: the cookie's expiry is
  // enforced by the browser, and a browser is not something to take a security
  // decision from.
  return Date.now() - at < ADMIN_SESSION_MAX_AGE * 1000;
}

export async function startAdminSession(): Promise<boolean> {
  const session = await sessionManager();
  if (!session) return false;
  await session.update({ admin: true, at: Date.now() });
  return true;
}

export async function endAdminSession(): Promise<void> {
  const session = await sessionManager();
  await session?.clear();
}
