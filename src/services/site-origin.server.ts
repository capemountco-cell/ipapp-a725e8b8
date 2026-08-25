/**
 * The origin this deployment is actually being served from.
 *
 * WHY THIS EXISTS: `VITE_SITE_URL` IS A SETTING NOBODY CAN SET. `VITE_` values
 * are substituted into the bundle at BUILD time, and Lovable supplies
 * configuration as RUNTIME secrets — the identical failure § Supabase already
 * documents for `PROP_SUPABASE_URL`, arriving at the link previews. So the
 * variable resolved to an empty string on a deployment that looked correctly
 * configured, `absolute("/og.png")` returned the ROOT-RELATIVE `/og.png`, and
 * every link anybody shared previewed with no image at all. iMessage, WhatsApp
 * and Slack all refuse a relative `og:image`; the code's own comment guessed
 * that "most — but not all — crawlers resolve" one, and the guess was wrong for
 * the clients this product is actually shared in.
 *
 * THE REQUEST KNOWS THE ANSWER, so nothing has to be configured. A page is
 * rendered in response to an HTTP request that names the host it arrived at —
 * the same move `ensureClient()` makes when it asks the server for the Supabase
 * configuration a build could not carry.
 *
 * A HOST HEADER IS SUPPLIED BY THE CALLER, so it is validated rather than
 * trusted. It only ever decides what this page says its own card lives at, so
 * the worst a forged one does is make prop advertise an image somewhere else —
 * but that is exactly the shape of an open redirect, which § Sharing a result
 * spends three separate checks preventing, and one grep-able rule is cheaper
 * than deciding each time that a given case is harmless.
 */
import { getRequestHost, getRequestProtocol, getRequestUrl } from "@tanstack/react-start/server";

/**
 * A hostname, optionally with a port. No scheme, no path, no credentials, no
 * whitespace and no control characters — the last of those because this value
 * ends up in a `content=` attribute and in a `Location` header's neighbourhood.
 */
const HOST = /^[a-z0-9.-]+(:\d{1,5})?$/i;

/** A build-time value still wins where a build really did carry one. */
const CONFIGURED = (import.meta.env.VITE_SITE_URL ?? "").replace(/\/$/, "");

export function requestOrigin(): string {
  if (CONFIGURED) return CONFIGURED;

  try {
    // `xForwardedHost` because the app is served behind a proxy: the socket's
    // own Host is the internal one, and the card would name a hostname no
    // recipient can reach.
    const host = getRequestHost({ xForwardedHost: true });
    if (!host || !HOST.test(host)) return "";

    const protocol = getRequestProtocol({ xForwardedProto: true });
    // Anything other than the two real schemes is a forged header, not a
    // deployment prop should describe.
    const scheme = protocol === "http" ? "http" : protocol === "https" ? "https" : "";
    if (!scheme) return "";

    return `${scheme}://${host}`;
  } catch {
    // Outside a request there is no origin to report, and an invented one would
    // be worse than a relative URL.
    return "";
  }
}

/**
 * The path of the request being rendered, for `og:url`.
 *
 * IT LIVES HERE RATHER THAN IN THE ROUTE, and that is not tidiness — it is the
 * only place it is allowed to live. `__root.tsx` read it with a dynamic
 * `import("@tanstack/react-start/server")`, which the framework's own
 * import-protection DENIES from a client-reachable module even when the import
 * is dynamic and guarded by `import.meta.env.SSR`: the landing page died with
 * "Import denied in client environment" and rendered an error overlay over the
 * whole app. § Live sources rule 2 is written about credentials, and this is
 * the same rule enforced by the framework about the request API.
 */
export function requestPath(): string {
  try {
    return new URL(getRequestUrl()).pathname || "/";
  } catch {
    return "/";
  }
}
