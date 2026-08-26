/**
 * The operator credential, in the database. Server-only.
 *
 * WHAT THE PUBLISHABLE KEY MAY DO HERE, AND WHY THAT IS SAFE. Every function
 * below is `security definer` and granted to `anon`, so this module works on
 * any deployment that can reach Supabase at all — which is the entire point of
 * the change: no secret to set, nothing to publish, nothing invisible from the
 * code. What keeps it shut is what those functions RETURN. `prop_admin_state`
 * answers whether the panel has been claimed; `prop_admin_kdf` answers with a
 * salt, which is not a secret; the rest answer with an opaque token or nothing.
 * No stored digest ever leaves Postgres, and neither table grants `anon` so
 * much as a select — verified against the live project.
 *
 * THE CLAIM IS THE ONE THING AN ANONYMOUS CALLER CAN DO THAT MATTERS, and it
 * can be done exactly once, ever, because `prop_admin.id` is fixed at 1 by a
 * check constraint. A second claim is a primary-key violation rather than a
 * race that somebody has to have thought about.
 *
 * GUESSING IS BOUNDED IN POSTGRES, NOT HERE. A per-request delay in this file
 * bounds one connection and nothing else; the lockout counter lives in the row,
 * so five consecutive misses shut the credential for everybody at once.
 */
import { createClient } from "@supabase/supabase-js";
import { supabasePublicConfig } from "../live/credentials.server";
import {
  ITERATIONS,
  deriveCredential,
  newSalt,
  tokenDigest,
  type DerivedCredential,
} from "./credential";

/** How long a session lives. Long enough for a sitting, short enough to expire. */
export const SESSION_HOURS = 8;

function client() {
  const config = supabasePublicConfig();
  if (!config) return undefined;
  return createClient(config.url, config.publishableKey, { auth: { persistSession: false } });
}

export interface AdminState {
  /** False when nobody has claimed this panel yet. */
  claimed: boolean;
  /** When it was claimed, so a screen can say so. */
  claimedAt?: string | undefined;
  /** Set while the credential is locked out after consecutive misses. */
  lockedUntil?: string | undefined;
  /**
   * FALSE MEANS PROP COULD NOT ASK, NEVER "UNCLAIMED".
   *
   * § Live sources rule 6, arriving at the one screen where getting it wrong is
   * worst: an unreachable database rendered as "unclaimed" would invite a
   * stranger to claim a panel that already has an owner.
   */
  reachable: boolean;
}

const UNREACHABLE: AdminState = { claimed: false, reachable: false };

export async function readAdminState(): Promise<AdminState> {
  const supabase = client();
  if (!supabase) return UNREACHABLE;

  try {
    const { data, error } = await supabase.rpc("prop_admin_state");
    if (error) return UNREACHABLE;
    const row = (Array.isArray(data) ? data[0] : data) as
      { claimed?: boolean; claimed_at?: string | null; locked_until?: string | null } | undefined;
    if (!row) return UNREACHABLE;
    return {
      claimed: row.claimed === true,
      claimedAt: row.claimed_at ?? undefined,
      lockedUntil: row.locked_until ?? undefined,
      reachable: true,
    };
  } catch {
    return UNREACHABLE;
  }
}

/** The salt and iteration count a candidate must be derived with. */
async function kdfParams(): Promise<{ salt: string; iterations: number } | undefined> {
  const supabase = client();
  if (!supabase) return undefined;

  try {
    const { data, error } = await supabase.rpc("prop_admin_kdf");
    if (error) return undefined;
    const row = (Array.isArray(data) ? data[0] : data) as
      { salt?: string; iterations?: number } | undefined;
    if (!row?.salt || !row.iterations) return undefined;
    return { salt: row.salt, iterations: row.iterations };
  } catch {
    return undefined;
  }
}

async function derive(
  password: string,
  pin: string,
): Promise<{ derived: DerivedCredential; salt: string; iterations: number } | undefined> {
  const params = await kdfParams();
  if (!params) return undefined;
  try {
    return {
      derived: await deriveCredential(password, pin, params.salt, params.iterations),
      ...params,
    };
  } catch (error) {
    // A stored iteration count this runtime will not honour — see `credential.ts`.
    console.error("admin credential derivation failed", error);
    return undefined;
  }
}

/**
 * Claims an unclaimed panel. Returns the session token, or nothing.
 *
 * A FRESH SALT PER CLAIM, minted here rather than by Postgres, because the
 * derivation happens here and the two must agree. `newSalt` is 32 random bytes;
 * the function refuses anything shorter.
 */
export async function claimAdmin(password: string, pin: string): Promise<string | undefined> {
  const supabase = client();
  if (!supabase) return undefined;

  /*
    THE DERIVATION IS INSIDE THE TRY, AND LEAVING IT OUTSIDE COST A LIVE BUG.
    `deriveCredential` threw on the deploy target — workerd refuses a PBKDF2
    call above 100,000 iterations — and the throw escaped to `adminClaim`'s
    outer catch, which reports `unreachable`. So the screen said the database
    could not be reached about a request that never went near it, and the one
    number that would have said otherwise was in Postgres's logs: no
    `prop_admin_claim` call, ever. A failure must be caught where it can still
    be told apart from a different one.
  */
  try {
    const salt = newSalt();
    const derived = await deriveCredential(password, pin, salt, ITERATIONS);

    const { data, error } = await supabase.rpc("prop_admin_claim", {
      p_salt: salt,
      p_iterations: ITERATIONS,
      p_password_hash: derived.passwordHash,
      p_pin_hash: derived.pinHash,
      p_hours: SESSION_HOURS,
    });
    if (error) return undefined;
    return typeof data === "string" && data ? data : undefined;
  } catch (error) {
    // Logged rather than swallowed: the one failure this hid was a runtime
    // refusal that no test could reproduce, and the log is where it shows.
    console.error("admin claim failed", error);
    return undefined;
  }
}

/** Checks a password and PIN together. Returns the session token, or nothing. */
export async function signInAdmin(password: string, pin: string): Promise<string | undefined> {
  const supabase = client();
  if (!supabase) return undefined;

  const derived = await derive(password, pin);
  if (!derived) return undefined;

  try {
    const { data, error } = await supabase.rpc("prop_admin_sign_in", {
      p_password_hash: derived.derived.passwordHash,
      p_pin_hash: derived.derived.pinHash,
      p_hours: SESSION_HOURS,
    });
    if (error) return undefined;
    return typeof data === "string" && data ? data : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Replaces the credential, authorised by the caller's own live session.
 *
 * THE SESSION IS THE AUTHORISATION, which is why the token travels as an
 * argument rather than being asserted by this process. It is also why the old
 * password is not asked for: whoever holds a live operator session has already
 * proved both factors, and asking again would protect nothing that the session
 * cookie's `httpOnly` does not.
 */
export async function rotateAdmin(
  token: string,
  password: string,
  pin: string,
): Promise<string | undefined> {
  const supabase = client();
  if (!supabase) return undefined;

  try {
    // Inside the try for the reason `claimAdmin` documents above.
    const salt = newSalt();
    const derived = await deriveCredential(password, pin, salt, ITERATIONS);

    const { data, error } = await supabase.rpc("prop_admin_rotate", {
      p_token_hash: await tokenDigest(token),
      p_salt: salt,
      p_iterations: ITERATIONS,
      p_password_hash: derived.passwordHash,
      p_pin_hash: derived.pinHash,
      p_hours: SESSION_HOURS,
    });
    if (error) return undefined;
    return typeof data === "string" && data ? data : undefined;
  } catch {
    return undefined;
  }
}

/** Whether a token names a live session. False on any failure, never true. */
export async function sessionIsLive(token: string): Promise<boolean> {
  const supabase = client();
  if (!supabase || !token) return false;

  try {
    const { data, error } = await supabase.rpc("prop_admin_session_valid", {
      p_token_hash: await tokenDigest(token),
    });
    return !error && data === true;
  } catch {
    // An unreachable database is signed OUT. The opposite default would turn an
    // outage into an open door.
    return false;
  }
}

export async function endSession(token: string): Promise<void> {
  const supabase = client();
  if (!supabase || !token) return;
  try {
    await supabase.rpc("prop_admin_sign_out", { p_token_hash: await tokenDigest(token) });
  } catch {
    /* Signing out is best-effort here; the cookie is cleared either way. */
  }
}
