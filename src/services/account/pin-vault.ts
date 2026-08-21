/**
 * PIN-locked session storage.
 *
 * The PIN unlocks a session already established by a password on this device.
 * It is deliberately never sent anywhere: no PIN hash exists on the server, so
 * a database disclosure reveals nothing about anyone's PIN, and there is no
 * remote endpoint to brute-force and therefore no lockout policy to write. The
 * only thing a PIN can open is the copy of the session sitting in this
 * browser's storage.
 *
 * That reframes the threat model to a single case: someone holding an unlocked
 * device with the encrypted blob in it. Against that, six digits is roughly a
 * million guesses, so the work factor has to come from the key derivation
 * rather than the secret. PBKDF2 at 600,000 iterations is the OWASP 2023
 * figure for SHA-256, and it is what makes an offline sweep of the keyspace
 * expensive rather than instant.
 *
 * AES-GCM is authenticated, so a tampered blob fails to decrypt rather than
 * yielding attacker-chosen plaintext, and a wrong PIN is indistinguishable
 * from a corrupted blob — both simply fail.
 */

const PBKDF2_ITERATIONS = 600_000;
const SALT_BYTES = 16;
const IV_BYTES = 12;

export interface SealedSession {
  /** Schema marker, so a future change can migrate rather than silently fail. */
  v: 1;
  salt: string;
  iv: string;
  data: string;
  /** Shown on the lock screen so the user knows whose PIN to enter. */
  username: string;
}

const toBase64 = (bytes: Uint8Array): string => {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
};

const fromBase64 = (value: string): Uint8Array =>
  Uint8Array.from(atob(value), (c) => c.charCodeAt(0));

/**
 * The salt is per-vault and random, so two people choosing the same PIN produce
 * different keys and one cracked PIN says nothing about another device.
 */
async function deriveKey(pin: string, salt: Uint8Array): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(pin),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: salt as BufferSource, iterations: PBKDF2_ITERATIONS, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

/** Encrypts a refresh token under the PIN. The plaintext never persists. */
export async function seal(
  pin: string,
  username: string,
  refreshToken: string,
): Promise<SealedSession> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const key = await deriveKey(pin, salt);
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv as BufferSource },
    key,
    new TextEncoder().encode(refreshToken),
  );
  return {
    v: 1,
    salt: toBase64(salt),
    iv: toBase64(iv),
    data: toBase64(new Uint8Array(data)),
    username,
  };
}

/**
 * Returns the refresh token, or `undefined` for a wrong PIN.
 *
 * A wrong PIN and a tampered blob both land here identically — AES-GCM's tag
 * check fails either way — and neither is distinguished for the caller, so the
 * UI cannot leak which one happened.
 */
export async function unseal(pin: string, vault: SealedSession): Promise<string | undefined> {
  if (vault.v !== 1) return undefined;
  try {
    const key = await deriveKey(pin, fromBase64(vault.salt));
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromBase64(vault.iv) as BufferSource },
      key,
      fromBase64(vault.data) as BufferSource,
    );
    return new TextDecoder().decode(plain);
  } catch {
    return undefined;
  }
}
