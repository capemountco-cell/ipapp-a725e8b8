/**
 * VAPID: proving to a push service that prop sent this. Pure, no I/O.
 *
 * WHY THIS IS HAND-WRITTEN. The usual library for it is Node-only — it reaches
 * for `crypto` and for Buffer — and the deploy target is a Workers runtime.
 * Everything VAPID needs is in WebCrypto: a P-256 keypair, and an ES256 JWS,
 * which is a signature over two base64url segments. That is about sixty lines,
 * against a dependency that would not run.
 *
 * THE KEYPAIR IS GENERATED ONCE AND STORED, never configured. § The credential
 * is claimed, not configured settled that argument for the operator panel and
 * the same reasoning applies here: a deployment that needs a secret pasted in
 * before notifications work is a deployment where notifications are off.
 */

const b64url = (bytes: ArrayBuffer | Uint8Array<ArrayBuffer>): string => {
  const view: Uint8Array = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = "";
  for (const byte of view) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

const utf8 = (value: string): Uint8Array<ArrayBuffer> =>
  new TextEncoder().encode(value) as Uint8Array<ArrayBuffer>;

const P256 = { name: "ECDSA", namedCurve: "P-256" } as const;

export interface VapidKeys {
  /**
   * The uncompressed public point, base64url — 87 characters.
   *
   * This is the value a browser calls `applicationServerKey`, and it is public
   * by construction: every subscriber holds it. Prop returns it to anybody.
   */
  publicKey: string;
  /** The private half as a JWK, which is what Postgres stores. */
  privateJwk: JsonWebKey;
}

/** A fresh application-server keypair. */
export async function generateVapidKeys(): Promise<VapidKeys> {
  const pair = await crypto.subtle.generateKey(P256, true, ["sign", "verify"]);
  const raw = await crypto.subtle.exportKey("raw", pair.publicKey);
  return {
    publicKey: b64url(raw),
    privateJwk: await crypto.subtle.exportKey("jwk", pair.privateKey),
  };
}

/**
 * The `Authorization` header value for one push, signed for one AUDIENCE.
 *
 * THE AUDIENCE IS THE PUSH SERVICE'S ORIGIN AND NOTHING ELSE — scheme and host
 * of the endpoint, with the path dropped. Signing the whole endpoint is the
 * classic mistake here: every push service rejects it, and the rejection is a
 * flat 401 that says nothing about why.
 *
 * `sub` has to be a contact for whoever is sending, and prop has no address to
 * put there — § Accounts collects none — so it is the site's own origin, which
 * is a URL the specification explicitly allows.
 */
export async function vapidHeader(
  privateJwk: JsonWebKey,
  publicKey: string,
  endpoint: string,
  origin: string,
  nowSeconds: number,
): Promise<string | undefined> {
  let audience: string;
  try {
    const url = new URL(endpoint);
    if (url.protocol !== "https:") return undefined;
    audience = url.origin;
  } catch {
    return undefined;
  }

  const key = await crypto.subtle.importKey("jwk", privateJwk, P256, false, ["sign"]);

  const header = b64url(utf8(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  /*
    TWELVE HOURS, which is inside the specification's 24-hour ceiling with room
    for a clock that disagrees. A token minted per sweep and used once could be
    far shorter; a long one costs nothing and survives a slow queue.
  */
  const claims = b64url(
    utf8(JSON.stringify({ aud: audience, exp: nowSeconds + 12 * 60 * 60, sub: origin })),
  );

  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    utf8(`${header}.${claims}`),
  );

  /*
    WebCrypto returns the raw r‖s pair, which is exactly what JWS ES256 wants —
    no DER unwrapping, which is the other place a hand-rolled signer goes wrong.
  */
  return `vapid t=${header}.${claims}.${b64url(signature)}, k=${publicKey}`;
}
