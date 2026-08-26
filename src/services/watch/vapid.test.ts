/**
 * VAPID, against the one thing a push service actually checks.
 *
 * There is no way to assert "Apple accepts this" from here, so what is pinned
 * is the shape every push service rejects a signature for: the wrong audience,
 * a DER-wrapped signature, or a token that does not verify against the key it
 * ships beside. Each of those is answered with a flat 401 that says nothing.
 */
import { describe, expect, it } from "vitest";
import { generateVapidKeys, vapidHeader } from "./vapid";

const NOW = 1_800_000_000;

const parts = (header: string) => {
  const [, token = "", key = ""] = /^vapid t=([^,]+), k=(.+)$/.exec(header) ?? [];
  const [h = "", c = "", s = ""] = token.split(".");
  return { header: h, claims: c, signature: s, key };
};

const decode = (segment: string): Record<string, unknown> =>
  JSON.parse(atob(segment.replace(/-/g, "+").replace(/_/g, "/"))) as Record<string, unknown>;

const bytes = (segment: string): Uint8Array => {
  const binary = atob(segment.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
};

describe("the keypair", () => {
  it("is an uncompressed P-256 point, which is what a browser subscribes with", async () => {
    const keys = await generateVapidKeys();
    const raw = bytes(keys.publicKey);
    expect(raw.length).toBe(65);
    // 0x04 is the uncompressed-point marker. A browser refuses anything else.
    expect(raw[0]).toBe(4);
    expect(keys.privateJwk.crv).toBe("P-256");
  });

  it("is different every time", async () => {
    const a = await generateVapidKeys();
    const b = await generateVapidKeys();
    expect(a.publicKey).not.toBe(b.publicKey);
  });
});

describe("the authorization header", () => {
  /*
   * THE AUDIENCE IS THE PUSH SERVICE'S ORIGIN, PATH DROPPED. Signing the whole
   * endpoint is the classic mistake, and every push service answers it with a
   * flat 401 that explains nothing.
   */
  it("signs the push service's origin, never the endpoint", async () => {
    const keys = await generateVapidKeys();
    const header = await vapidHeader(
      keys.privateJwk,
      keys.publicKey,
      "https://fcm.googleapis.com/wp/cRAZytoKen-1234",
      "https://ip.kazaa.cc",
      NOW,
    );
    const claims = decode(parts(header!).claims);
    expect(claims["aud"]).toBe("https://fcm.googleapis.com");
    expect(String(claims["aud"])).not.toContain("cRAZytoKen");
  });

  it("expires inside the 24 hours the specification allows", async () => {
    const keys = await generateVapidKeys();
    const header = await vapidHeader(
      keys.privateJwk,
      keys.publicKey,
      "https://web.push.apple.com/x",
      "https://ip.kazaa.cc",
      NOW,
    );
    const exp = Number(decode(parts(header!).claims)["exp"]);
    expect(exp).toBeGreaterThan(NOW);
    expect(exp - NOW).toBeLessThanOrEqual(24 * 60 * 60);
  });

  /*
   * RAW r‖s, NOT DER. WebCrypto returns the pair JWS wants directly; a signer
   * that DER-wraps produces a 70-ish-byte blob every push service refuses.
   */
  it("signs with a raw 64-byte signature that verifies against the shipped key", async () => {
    const keys = await generateVapidKeys();
    const header = await vapidHeader(
      keys.privateJwk,
      keys.publicKey,
      "https://updates.push.services.mozilla.com/wpush/v2/abc",
      "https://ip.kazaa.cc",
      NOW,
    );
    const piece = parts(header!);
    expect(bytes(piece.signature).length).toBe(64);
    expect(piece.key).toBe(keys.publicKey);

    const publicKey = await crypto.subtle.importKey(
      "raw",
      bytes(piece.key) as BufferSource,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"],
    );
    const ok = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      publicKey,
      bytes(piece.signature) as BufferSource,
      new TextEncoder().encode(`${piece.header}.${piece.claims}`),
    );
    expect(ok).toBe(true);
  });

  /* A non-https endpoint never reaches a request at all. */
  it.each(["http://insecure/x", "javascript:alert(1)", "not a url"])(
    "refuses to sign for %o",
    async (endpoint) => {
      const keys = await generateVapidKeys();
      expect(
        await vapidHeader(keys.privateJwk, keys.publicKey, endpoint, "https://ip.kazaa.cc", NOW),
      ).toBeUndefined();
    },
  );
});
