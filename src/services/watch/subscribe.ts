/**
 * Turning on notifications in THIS browser. Client-side, and deliberately
 * separate from the server functions it feeds.
 *
 * WHAT THIS HAS TO GET RIGHT is that every one of the four steps can refuse,
 * and each refusal means something different to the person tapping:
 *
 *   1. the browser may not support push at all;
 *   2. this may be iOS Safari OUTSIDE an installed app, where Apple supports
 *      push only once the site is on the Home Screen;
 *   3. permission may be denied, which a page cannot ask twice;
 *   4. the deployment may have no application-server key to subscribe with.
 *
 * Collapsing those into "could not enable notifications" is the failure this
 * codebase keeps meeting from new directions: a refusal nobody can act on. Each
 * one is its own outcome and each has its own sentence on screen.
 */

export type SubscribeOutcome =
  | { state: "ready"; endpoint: string }
  | { state: "unsupported" }
  | { state: "needs-install" }
  | { state: "denied" }
  | { state: "unavailable" };

/** Whether this browser can do push at all. */
export const pushSupported = (): boolean =>
  typeof window !== "undefined" &&
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;

/**
 * iOS SUPPORTS WEB PUSH ONLY IN AN INSTALLED APP, and that is Apple's rule
 * rather than prop's.
 *
 * Safari on iPhone exposes no `PushManager` at all until the site has been
 * added to the Home Screen, at which point it does. So the honest thing to show
 * an iPhone is not "your browser cannot do this" — it can, one step from here —
 * and `navigator.standalone` is how a page tells whether it is already there.
 */
export function needsHomeScreen(): boolean {
  if (typeof window === "undefined") return false;
  const iOS =
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    // iPadOS reports itself as a Mac; a touch-capable one is an iPad.
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (!iOS) return false;

  const installed =
    ("standalone" in navigator && navigator.standalone === true) ||
    window.matchMedia("(display-mode: standalone)").matches;
  return !installed;
}

/** The endpoint this browser is already subscribed with, if any. */
export async function currentEndpoint(): Promise<string | undefined> {
  if (!pushSupported()) return undefined;
  try {
    const registration = await navigator.serviceWorker.getRegistration("/");
    const subscription = await registration?.pushManager.getSubscription();
    return subscription?.endpoint;
  } catch {
    return undefined;
  }
}

/** base64url application-server key -> the Uint8Array `subscribe` wants. */
export function decodeKey(base64url: string): Uint8Array {
  const padded = base64url.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded.padEnd(Math.ceil(padded.length / 4) * 4, "="));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/**
 * Registers the worker, asks for permission, and subscribes.
 *
 * PERMISSION IS ASKED INSIDE THE TAP. Browsers refuse a permission prompt that
 * is not tied to a gesture, and the activation window closes the moment the
 * handler yields for too long — the same rule the pull-to-search gesture
 * documents. So the key is fetched FIRST and `requestPermission` is the next
 * thing that happens.
 */
export async function subscribeToPush(applicationServerKey: string): Promise<SubscribeOutcome> {
  if (!pushSupported()) {
    return needsHomeScreen() ? { state: "needs-install" } : { state: "unsupported" };
  }
  if (!applicationServerKey) return { state: "unavailable" };

  try {
    if (Notification.permission === "denied") return { state: "denied" };

    const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    await navigator.serviceWorker.ready;

    if (Notification.permission !== "granted") {
      const answer = await Notification.requestPermission();
      if (answer !== "granted") return { state: "denied" };
    }

    const existing = await registration.pushManager.getSubscription();
    const subscription =
      existing ??
      (await registration.pushManager.subscribe({
        // Required by every implementation, and prop wants it anyway: a push
        // that shows no notification is one the platform can revoke over.
        userVisibleOnly: true,
        applicationServerKey: decodeKey(applicationServerKey) as BufferSource,
      }));

    return { state: "ready", endpoint: subscription.endpoint };
  } catch {
    return { state: "unavailable" };
  }
}
