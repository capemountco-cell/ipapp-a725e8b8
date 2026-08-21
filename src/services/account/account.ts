/**
 * Accounts: sign up, sign in, PIN re-unlock, sign out.
 *
 * The whole surface is username + password + an optional device PIN. No email
 * is ever collected, shown or sent — see `identity.ts` for how that is done
 * without a public username table.
 */
import { getClient, isAccountsConfigured } from "./client";
import {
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

function toAccount(user: { id: string; email?: string | undefined }): Account {
  return { id: user.id, username: usernameFromAddress(user.email ?? "") ?? "account" };
}

/**
 * Supabase reports "user already registered" for a duplicate signup, which
 * names an email the user never entered. Every message here is rewritten in the
 * product's own terms.
 */
function readableError(raw: string): string {
  const message = raw.toLowerCase();
  if (message.includes("already registered") || message.includes("already exists")) {
    return "That username is taken.";
  }
  if (message.includes("invalid login credentials")) {
    return "That username and password do not match.";
  }
  if (message.includes("password")) return "That password was rejected. Use at least 8 characters.";
  if (message.includes("rate limit") || message.includes("too many")) {
    return "Too many attempts. Wait a moment and try again.";
  }
  return "Could not complete that. Try again.";
}

export async function signUp(username: string, password: string): Promise<AuthResult> {
  const client = getClient();
  if (!client) return failure("Accounts are not configured for this deployment.");

  const check = checkUsername(username);
  if (!check.ok) return failure(check.message);
  if (password.length < 8) return failure("Use a password of at least 8 characters.");

  const { data, error } = await client.auth.signUp({
    email: identityAddress(username),
    password,
    options: { data: { username: normalizeUsername(username) } },
  });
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
    return failure(
      "Accounts are not fully configured: this project still requires email confirmation, which prop cannot satisfy because it collects no email address.",
    );
  }
  return { ok: true, account: toAccount(data.user) };
}

export async function signIn(username: string, password: string): Promise<AuthResult> {
  const client = getClient();
  if (!client) return failure("Accounts are not configured for this deployment.");

  const { data, error } = await client.auth.signInWithPassword({
    email: identityAddress(username),
    password,
  });
  if (error) return failure(readableError(error.message));
  if (!data.user) return failure("That username and password do not match.");
  return { ok: true, account: toAccount(data.user) };
}

export async function signOut(): Promise<void> {
  clearPin();
  await getClient()?.auth.signOut();
}

export async function currentAccount(): Promise<Account | undefined> {
  const client = getClient();
  if (!client) return undefined;
  const { data } = await client.auth.getUser();
  return data.user ? toAccount(data.user) : undefined;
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
  const client = getClient();
  if (!client) return { ok: false, message: "Accounts are not configured for this deployment." };
  if (!isValidPin(pin)) return { ok: false, message: "Enter a 6-digit PIN." };

  const { data } = await client.auth.getSession();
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
  const client = getClient();
  if (!client) return failure("Accounts are not configured for this deployment.");

  const vault = readVault();
  if (!vault) return failure("No PIN is set on this device.");
  if (!isValidPin(pin)) return failure("Enter a 6-digit PIN.");

  const token = await unseal(pin, vault);
  if (!token) return failure("That PIN is not right.");

  const { data, error } = await client.auth.refreshSession({ refresh_token: token });
  if (error || !data.user) {
    clearPin();
    return failure("This device needs to sign in again.");
  }
  return { ok: true, account: toAccount(data.user) };
}

export { isAccountsConfigured };
