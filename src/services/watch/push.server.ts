/**
 * Sending one push. Server-only.
 *
 * IT CARRIES NO PAYLOAD, AND THAT IS THE DESIGN RATHER THAN A SHORTCUT.
 *
 * A Web Push message CAN carry an encrypted body, and prop deliberately sends
 * none. Two reasons, and the first is the one that decides it:
 *
 *   * A PUSH GOES THROUGH SOMEBODY ELSE'S SERVICE — Apple's, Google's,
 *     Mozilla's, whichever the browser chose. Even encrypted, a payload means
 *     prop is routing register records about a reader's own brand through a
 *     third party on a schedule. § Reading an uploaded logo already draws this
 *     line for the one thing prop does transmit, and a notification is not
 *     worth crossing it: the message is a WAKE, and the service worker fetches
 *     the words from prop itself.
 *   * Payload encryption is ECDH plus HKDF plus AES-128-GCM against keys the
 *     browser issued, which is a lot of hand-written cryptography to buy
 *     something prop does not want.
 *
 * So a send is a POST with a VAPID authorization, `TTL`, and no body at all.
 * The service worker's `push` handler calls `/api/watch/pending` and shows what
 * comes back — see `public/sw.js`.
 */
import { vapidHeader } from "./vapid";
import type { SweepContext } from "./watch.server";

export interface PushOutcome {
  ok: boolean;
  /**
   * The subscription is dead and will never work again.
   *
   * 404 and 410 are the two the specification defines for this, and telling
   * them apart from a bad minute is what stops prop pruning a live endpoint
   * because a push service had an outage.
   */
  gone: boolean;
  status: number;
}

/** Four minutes: long enough for a phone to come back, short enough to be news. */
const TTL_SECONDS = 240;

export async function sendWake(
  context: SweepContext,
  endpoint: string,
  nowSeconds: number,
  signal?: AbortSignal | undefined,
): Promise<PushOutcome> {
  const authorization = await vapidHeader(
    context.vapidPrivate,
    context.vapidPublic,
    endpoint,
    context.origin ?? "https://prop.invalid",
    nowSeconds,
  );
  // An endpoint that is not an https URL never reaches a request.
  if (!authorization) return { ok: false, gone: true, status: 0 };

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        authorization,
        ttl: String(TTL_SECONDS),
        // Stated even with no body: a push service that sees no content type
        // may reject the request outright rather than treat it as a wake.
        "content-length": "0",
        urgency: "normal",
      },
      signal: signal ?? AbortSignal.timeout(10_000),
    });

    return {
      ok: response.ok,
      gone: response.status === 404 || response.status === 410,
      status: response.status,
    };
  } catch {
    /*
      A REQUEST THAT DID NOT COMPLETE IS NOT A DEAD SUBSCRIPTION. Returning
      `gone` here would prune a perfectly good endpoint because prop's own
      network had a moment — the same distinction § Live sources rule 6 draws
      between an answer and a failure to ask.
    */
    return { ok: false, gone: false, status: 0 };
  }
}
