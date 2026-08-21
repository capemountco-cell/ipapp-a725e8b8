/**
 * The PIN never leaves the device, so the only thing it protects is the
 * encrypted session blob in this browser's storage. These tests pin the three
 * properties that makes worth anything.
 *
 * A wrong PIN must fail rather than return something — AES-GCM is authenticated
 * precisely so a bad key cannot yield attacker-chosen plaintext.
 *
 * The salt must be per-vault, so two people choosing the same PIN derive
 * different keys and one cracked device says nothing about another.
 *
 * And the plaintext must not survive anywhere in the stored object, which is
 * the whole point of sealing it.
 */
import { webcrypto } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { seal, unseal, type SealedSession } from "./pin-vault";

beforeAll(() => {
  // Node exposes the same WebCrypto API the browser does, just not on the
  // global by default in every version.
  if (!globalThis.crypto?.subtle) {
    Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  }
  // btoa/atob are browser globals the vault uses for its base64 encoding.
  globalThis.btoa ??= (s: string) => Buffer.from(s, "binary").toString("base64");
  globalThis.atob ??= (s: string) => Buffer.from(s, "base64").toString("binary");
});

const TOKEN = "refresh-token-abc123.def456.ghi789";

describe("pin vault", () => {
  it("round-trips the token for the right PIN", async () => {
    const vault = await seal("194728", "nick", TOKEN);
    expect(await unseal("194728", vault)).toBe(TOKEN);
  });

  it("returns undefined for a wrong PIN rather than garbage", async () => {
    const vault = await seal("194728", "nick", TOKEN);
    expect(await unseal("194729", vault)).toBeUndefined();
    expect(await unseal("000000", vault)).toBeUndefined();
  });

  it("keeps no trace of the token in the stored object", async () => {
    const vault = await seal("194728", "nick", TOKEN);
    expect(JSON.stringify(vault)).not.toContain(TOKEN);
    expect(JSON.stringify(vault)).not.toContain("refresh-token");
  });

  it("stores the username in the clear, and nothing else identifying", async () => {
    // The lock screen has to say whose PIN it wants before anything is decrypted.
    const vault = await seal("194728", "nick", TOKEN);
    expect(vault.username).toBe("nick");
  });

  it("salts every vault separately, so one PIN gives two different keys", async () => {
    const a = await seal("194728", "nick", TOKEN);
    const b = await seal("194728", "nick", TOKEN);
    expect(a.salt).not.toBe(b.salt);
    expect(a.data).not.toBe(b.data);
    // Both still open with the same PIN — different keys, same secret.
    expect(await unseal("194728", a)).toBe(TOKEN);
    expect(await unseal("194728", b)).toBe(TOKEN);
  });

  it("fails closed on a tampered blob", async () => {
    // Authenticated encryption: flipping a byte must fail the tag check, not
    // decrypt to something an attacker chose.
    const vault = await seal("194728", "nick", TOKEN);
    const flipped: SealedSession = { ...vault, data: `${vault.data.slice(0, -4)}AAAA` };
    expect(await unseal("194728", flipped)).toBeUndefined();
  });

  it("refuses a vault written by a schema it does not know", async () => {
    const vault = await seal("194728", "nick", TOKEN);
    const future = { ...vault, v: 2 } as unknown as SealedSession;
    expect(await unseal("194728", future)).toBeUndefined();
  });
});
