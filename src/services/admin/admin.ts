/**
 * The operator's server functions.
 *
 * Every `.server` module below is imported DYNAMICALLY inside a handler, never
 * at the top of this file: `createServerFn` strips a handler BODY from the
 * client bundle, but a static top-level import would still pull the credential
 * path into the client module graph. The failure is silent — the app builds and
 * runs — so `scripts/server-only.test.ts` guards it.
 *
 * WHAT IS PUBLIC AND WHAT IS NOT. `getSiteSettings` is public on purpose: the
 * footer needs the answer on every page, and "is the coverage note on" is not a
 * secret. Everything that CHANGES something checks the session first, in the
 * handler, before reaching a module that can write.
 */
import { createServerFn } from "@tanstack/react-start";
import { DEFAULT_SETTINGS, type SiteSettings } from "./settings";

export interface AdminStatus {
  /** True only for a session this server sealed. */
  signedIn: boolean;
  /** False when the deployment has no operator credential at all. */
  configured: boolean;
  /** False when settings can be read but not written — no service-role key. */
  writable: boolean;
}

export type SignInResult = "ok" | "rejected" | "not-configured";

/** The settings a visitor's page honours. Public, and it never fails. */
export const getSiteSettings = createServerFn({ method: "GET" }).handler(
  async (): Promise<SiteSettings> => {
    try {
      const { loadSiteSettings } = await import("./settings.server");
      return await loadSiteSettings();
    } catch (error) {
      console.error("site settings read failed", error);
      return DEFAULT_SETTINGS;
    }
  },
);

export const getAdminStatus = createServerFn({ method: "GET" }).handler(
  async (): Promise<AdminStatus> => {
    try {
      const { adminConfigured, supabaseServiceConfig } = await import("../live/credentials.server");
      const { isAdminSignedIn } = await import("./session.server");
      return {
        signedIn: await isAdminSignedIn(),
        configured: adminConfigured(),
        writable: !!supabaseServiceConfig(),
      };
    } catch (error) {
      console.error("admin status failed", error);
      // Signed OUT on any failure. The opposite default would turn an outage
      // into an open door.
      return { signedIn: false, configured: false, writable: false };
    }
  },
);

/**
 * Checks a password and PIN and, on success, seals a session cookie.
 *
 * A POST, so it is not replayable from a link and does not land in a browser
 * history or a server log with the credential in the query string.
 *
 * THE ANSWER IS DELIBERATELY COARSE. "rejected" never says which of the two was
 * wrong — telling someone their PIN was right halves the work of guessing the
 * pair. `not-configured` is a different answer because it is about the
 * DEPLOYMENT rather than about the attempt, and an operator staring at a
 * refusal needs to know the difference.
 */
export const adminSignIn = createServerFn({ method: "POST" })
  .inputValidator((input: { password: string; pin: string }) => input)
  .handler(async ({ data }): Promise<SignInResult> => {
    try {
      const { adminConfigured, verifyAdmin } = await import("../live/credentials.server");
      if (!adminConfigured()) return "not-configured";

      /*
        A fixed delay on every attempt, taken whether the credential matched or
        not. It is not a rate limiter — this deployment has no shared store to
        count attempts in — but it bounds an online guessing rate to a few
        attempts a second per connection, and it costs a legitimate operator one
        noticeable pause once per session.
      */
      const [ok] = await Promise.all([
        verifyAdmin(data.password, data.pin),
        new Promise((resolve) => setTimeout(resolve, 400)),
      ]);
      if (!ok) return "rejected";

      const { startAdminSession } = await import("./session.server");
      return (await startAdminSession()) ? "ok" : "not-configured";
    } catch (error) {
      console.error("admin sign-in failed", error);
      return "rejected";
    }
  });

export const adminSignOut = createServerFn({ method: "POST" }).handler(async (): Promise<true> => {
  const { endAdminSession } = await import("./session.server");
  await endAdminSession();
  return true;
});

export type SetSettingResult = "ok" | "denied" | "not-configured" | "failed";

/**
 * Sets one setting, for a signed-in operator only.
 *
 * The session is checked HERE, before anything that can write is imported —
 * `settings.server.ts` checks no credential of its own, so this is the only
 * thing standing between a visitor and a table every visitor reads.
 */
export const setSiteSetting = createServerFn({ method: "POST" })
  .inputValidator((input: { key: string; value: boolean }) => input)
  .handler(async ({ data }): Promise<SetSettingResult> => {
    try {
      const { isAdminSignedIn } = await import("./session.server");
      if (!(await isAdminSignedIn())) return "denied";

      const { writeSiteSetting } = await import("./settings.server");
      const outcome = await writeSiteSetting(data.key, data.value);
      return outcome === "ok" ? "ok" : outcome === "not-configured" ? "not-configured" : "failed";
    } catch (error) {
      console.error("site setting write failed", error);
      return "failed";
    }
  });
