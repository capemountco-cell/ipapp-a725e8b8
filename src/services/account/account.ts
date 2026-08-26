/**
 * Accounts: sign up, sign in, PIN re-unlock, sign out.
 *
 * The whole surface is username + password + an optional device PIN. No email
 * is ever collected, shown or sent — see `identity.ts` for how that is done
 * without a public username table.
 */
import { configuredState, ensureClient, isAccountsConfigured, resolveConfigured } from "./client";
import {
  PASSWORD_MIN,
  checkUsername,
  identityAddress,
  isValidPin,
  normalizeUsername,
  usernameFromAddress,
} from "./identity";
import { seal, unseal, type SealedSession } from "./pin-vault";

const VAULT_KEY = "prop.pin-vault.v1";

export interface Account {
  id: string;
  username: string;
}

export type AuthResult = { ok: true; account: Account } | { ok: false; message: string };

const failure = (message: string): AuthResult => ({ ok: false, message });

const UNREACHABLE =
  "prop could not reach the account service. That request did not complete, so nothing was changed — check your connection and try again.";

/**
 * Why there is no client, in terms the state actually supports.
 *
 * "Not configured" is a CLAIM, and a request that did not complete does not
 * support it. Saying it anyway is § Live sources rule 6 broken at the login
 * screen, where it is also the most discouraging place to be wrong: it tells
 * somebody the product has no accounts when what happened was one failed fetch.
 */
/**
 * Runs a Supabase auth call and turns a THROWN failure into a stated one.
 *
 * supabase-js REJECTS on a transport fault rather than returning `{ error }` —
 * an offline phone, a blocked host, a reset connection. Nothing caught that, so
 * the rejection escaped `submit()`'s floated promise and the screen showed
 * ABSOLUTELY NOTHING: no toast, no message, the button simply re-enabled. On a
 * login form that reads as the password being silently wrong.
 *
 * Verified by observation, not theory — a browser that could not reach the
 * project produced exactly that: `POST /auth/v1/signup` reset, and the screen
 * said nothing at all.
 */
async function attempt<T>(run: () => Promise<T>): Promise<T | { thrown: true }> {
  try {
    return await run();
  } catch (error) {
    console.error("account request failed", error);
    return { thrown: true };
  }
}

function noClient(): string {
  return configuredState() === "unreachable"
    ? "prop could not check whether accounts are available here — that request did not complete. Try again."
    : "Accounts are unavailable just now. Try again later.";
}

function toAccount(user: { id: string; email?: string | undefined }): Account {
  return { id: user.id, username: usernameFromAddress(user.email ?? "") ?? "account" };
}

/**
 * Supabase reports "user already registered" for a duplicate signup, which
 * names an email the user never entered. Every message here is rewritten in the
 * product's own terms.
 */
export function readableError(raw: string): string {
  const message = raw.toLowerCase();
  /*
    A TRANSPORT FAILURE NAMES ITSELF, because the generic fallback blames the
    user's input for the network. supabase-js does not always REJECT on an
    unreachable project — it also returns `{ error }` carrying the fetch's own
    words, which fell through to "Could not complete that. Try again." on a
    login form, where the natural reading is that the password was wrong.

    "load failed" is Safari's wording for the same thing and is listed first in
    importance rather than last: this product is used on a phone, and on iOS
    that is the string that arrives.
  */
  if (
    message.includes("failed to fetch") ||
    message.includes("load failed") ||
    message.includes("networkerror") ||
    message.includes("network request failed") ||
    message.includes("socket") ||
    message.includes("retryable")
  ) {
    return UNREACHABLE;
  }
  if (message.includes("already registered") || message.includes("already exists")) {
    return "That username is taken.";
  }
  if (message.includes("invalid login credentials")) {
    return "That username and password do not match.";
  }
  if (message.includes("password"))
    return `That password was rejected. Use at least ${String(PASSWORD_MIN)} characters.`;
  if (message.includes("rate limit") || message.includes("too many")) {
    return "Too many attempts. Wait a moment and try again.";
  }
  return "Could not complete that. Try again.";
}

export async function signUp(username: string, password: string): Promise<AuthResult> {
  const client = await ensureClient();
  if (!client) return failure(noClient());

  const check = checkUsername(username);
  if (!check.ok) return failure(check.message);
  if (password.length < PASSWORD_MIN)
    return failure(`Use a password of at least ${String(PASSWORD_MIN)} characters.`);

  const result = await attempt(() =>
    client.auth.signUp({
      email: identityAddress(username),
      password,
      options: { data: { username: normalizeUsername(username) } },
    }),
  );
  if ("thrown" in result) return failure(UNREACHABLE);
  const { data, error } = result;
  if (error) return failure(readableError(error.message));
  if (!data.user) return failure("Could not create that account.");

  /*
   * A user with no session means the project still has "Confirm email" turned
   * on: Supabase created the account and tried to mail a confirmation link to
   * an address that can never receive one, so nobody can ever finish signing
   * up. It has to be off for a product that collects no email.
   *
   * Detected rather than assumed, because the failure is otherwise silent —
   * signup appears to succeed and then nothing works.
   */
  if (!data.session) {
    /*
      THE DETAIL GOES TO THE LOG, NOT TO THE SCREEN. This message used to name
      the setting — "this project still requires email confirmation" — which is
      true, useful to exactly one person, and not something the visitor holding
      the phone can do anything about. § What a reader is never told; the
      operator keeps the whole diagnosis.
    */
    console.error(
      "sign-up returned a user with no session: the Supabase project still has Confirm email on, which prop cannot satisfy because it collects no email address",
    );
    return failure(
      "That account could not be finished just now. Nothing is wrong with what you entered — try again in a little while.",
    );
  }
  return { ok: true, account: toAccount(data.user) };
}

export async function signIn(username: string, password: string): Promise<AuthResult> {
  const client = await ensureClient();
  if (!client) return failure(noClient());

  const result = await attempt(() =>
    client.auth.signInWithPassword({ email: identityAddress(username), password }),
  );
  if ("thrown" in result) return failure(UNREACHABLE);
  const { data, error } = result;
  if (error) return failure(readableError(error.message));
  if (!data.user) return failure("That username and password do not match.");
  return { ok: true, account: toAccount(data.user) };
}

export async function signOut(): Promise<void> {
  clearPin();
  const client = await ensureClient();
  if (client) await attempt(() => client.auth.signOut());
}

export async function currentAccount(): Promise<Account | undefined> {
  const client = await ensureClient();
  if (!client) return undefined;
  const result = await attempt(() => client.auth.getUser());
  if ("thrown" in result) return undefined;
  return result.data.user ? toAccount(result.data.user) : undefined;
}

/* ---------- PIN re-unlock ---------- */

const readVault = (): SealedSession | undefined => {
  if (typeof localStorage === "undefined") return undefined;
  try {
    const raw = localStorage.getItem(VAULT_KEY);
    return raw ? (JSON.parse(raw) as SealedSession) : undefined;
  } catch {
    return undefined;
  }
};

/** Whose PIN the lock screen should ask for, or `undefined` if none is set. */
export const pinLockedUsername = (): string | undefined => readVault()?.username;

export const hasPin = (): boolean => readVault() !== undefined;

export function clearPin(): void {
  try {
    localStorage?.removeItem(VAULT_KEY);
  } catch {
    /* storage unavailable — nothing was stored, so nothing to clear */
  }
}

/**
 * Arms PIN unlock for the *current* session on *this* device.
 *
 * What is stored is the refresh token sealed under the PIN. The PIN itself is
 * never persisted and never transmitted, so there is nothing on any server to
 * disclose and no endpoint to attack — only this blob, in this browser.
 */
export async function enablePin(pin: string): Promise<{ ok: boolean; message?: string }> {
  const client = await ensureClient();
  if (!client) return { ok: false, message: noClient() };
  if (!isValidPin(pin)) return { ok: false, message: "Enter a 6-digit PIN." };

  const session = await attempt(() => client.auth.getSession());
  if ("thrown" in session) return { ok: false, message: UNREACHABLE };
  const { data } = session;
  const token = data.session?.refresh_token;
  const email = data.session?.user.email ?? "";
  if (!token) return { ok: false, message: "Sign in before setting a PIN." };

  const vault = await seal(pin, usernameFromAddress(email) ?? "account", token);
  try {
    localStorage.setItem(VAULT_KEY, JSON.stringify(vault));
  } catch {
    return { ok: false, message: "This browser will not allow prop to store a PIN." };
  }
  return { ok: true };
}

/**
 * Exchanges a PIN for a live session.
 *
 * A wrong PIN and a tampered vault are indistinguishable by construction, so
 * the message never says which. A refresh token that Supabase rejects means the
 * session expired or was revoked server-side; the vault is dropped so the user
 * is sent to the password screen rather than retrying a PIN that can no longer
 * work.
 */
export async function unlockWithPin(pin: string): Promise<AuthResult> {
  const client = await ensureClient();
  if (!client) return failure(noClient());

  const vault = readVault();
  if (!vault) return failure("No PIN is set on this device.");
  if (!isValidPin(pin)) return failure("Enter a 6-digit PIN.");

  const token = await unseal(pin, vault);
  if (!token) return failure("That PIN is not right.");

  const refreshed = await attempt(() => client.auth.refreshSession({ refresh_token: token }));
  /*
    A REQUEST THAT DID NOT COMPLETE MUST NOT DROP THE VAULT. Below, a rejected
    token clears it — correct, because that session can never work again. A
    transport fault is not that: clearing here would destroy a perfectly good
    PIN because the phone was in a lift.
  */
  if ("thrown" in refreshed) return failure(UNREACHABLE);
  const { data, error } = refreshed;
  if (error || !data.user) {
    clearPin();
    return failure("This device needs to sign in again.");
  }
  return { ok: true, account: toAccount(data.user) };
}

export { isAccountsConfigured, resolveConfigured };
