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
import { NOT_RECORDED, periodFor, storableTerm, type OperatorEngagement } from "./events";
import { STORE_NOT_READ, type WatchStoreOverview } from "./watch-store";

export interface AdminStatus {
  /** True only for a session the database still holds. */
  signedIn: boolean;
  /**
   * False when NOBODY has claimed this panel yet — the state a fresh deployment
   * starts in, and the one the claim screen answers.
   */
  claimed: boolean;
  /** When it was claimed, so the screen can say so rather than imply it. */
  claimedAt?: string | undefined;
  /** Set while the credential is locked out after consecutive misses. */
  lockedUntil?: string | undefined;
  /**
   * FALSE MEANS PROP COULD NOT ASK. § Live sources rule 6 at the one screen
   * where confusing it with `claimed: false` would invite a stranger to claim a
   * panel that already has an owner.
   */
  reachable: boolean;
  /** False when settings can be read but not written — no service-role key. */
  writable: boolean;
}

/**
 * `locked` is not `rejected`, and `unreachable` is neither.
 *
 * A refusal never says which factor was wrong — telling somebody their password
 * was right halves the work of guessing the pair. It DOES say when the
 * credential is locked out, because that is a fact about the deployment rather
 * than about the attempt, and an operator staring at a refusal that will keep
 * refusing them for fifteen minutes needs to know that is what is happening.
 */
export type SignInResult = "ok" | "rejected" | "locked" | "unreachable";

/**
 * A claim can fail four ways, and telling two of them apart cost a live bug.
 *
 * `unreachable` USED TO COVER "the derivation threw" as well as "the database
 * did not answer", because the derivation sat outside the try that distinguishes
 * them. So the screen said prop could not reach the database about a request
 * that never went near it, and the deployment's own Postgres log — no
 * `prop_admin_claim` call, ever — was the only thing that said otherwise.
 * `failed` is now its own answer: something on prop's side threw.
 */
export type ClaimResult = "ok" | "taken" | "invalid" | "unreachable" | "failed";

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
      const { supabaseServiceConfig } = await import("../live/credentials.server");
      const { readAdminState } = await import("./credential.server");
      const { isAdminSignedIn } = await import("./session.server");

      const state = await readAdminState();
      return {
        signedIn: state.reachable ? await isAdminSignedIn() : false,
        claimed: state.claimed,
        claimedAt: state.claimedAt,
        lockedUntil: state.lockedUntil,
        reachable: state.reachable,
        writable: !!supabaseServiceConfig(),
      };
    } catch (error) {
      console.error("admin status failed", error);
      /*
        Signed OUT and UNREACHABLE on any failure. Signed-out is the safe
        default for the obvious reason; unreachable rather than unclaimed
        matters just as much, because "unclaimed" is an invitation.
      */
      return { signedIn: false, claimed: false, reachable: false, writable: false };
    }
  },
);

/**
 * Claims an unclaimed panel and signs the claimer in.
 *
 * FIRST CLAIM WINS. There is no invitation to send and no second operator to
 * approve one, so the bootstrap is the one every self-hosted tool uses: the
 * first person through the door sets the credential. `prop_admin.id` is fixed
 * at 1 by a check constraint, so once-only is a property of the schema — a
 * second claim is a primary-key violation rather than a race.
 *
 * THE RULES ARE CHECKED HERE AS WELL AS ON THE SCREEN. The form validates so a
 * reader gets a useful message; this validates because a handler is reachable
 * without the form, and the one thing standing between a stranger and the panel
 * should not be a client-side check.
 */
export const adminClaim = createServerFn({ method: "POST" })
  .inputValidator((input: { password: string; confirm: string; pin: string }) => input)
  .handler(async ({ data }): Promise<ClaimResult> => {
    try {
      const { readCredentialProblem } = await import("./credential");
      if (readCredentialProblem(data)) return "invalid";

      const { claimAdmin, readAdminState } = await import("./credential.server");
      const state = await readAdminState();
      if (!state.reachable) return "unreachable";
      if (state.claimed) return "taken";

      const token = await claimAdmin(data.password, data.pin);
      /*
        A null here is either the insert losing a race with another claim — in
        which case the panel is now claimed — or prop's own side failing. The
        state read tells them apart, and it matters: one of them is somebody
        else getting there first, and the other is a bug.
      */
      if (!token) return (await readAdminState()).claimed ? "taken" : "failed";

      const { holdSession } = await import("./session.server");
      holdSession(token);
      return "ok";
    } catch (error) {
      console.error("admin claim failed", error);
      return "failed";
    }
  });

/**
 * Checks a password and PIN and, on success, holds a session token.
 *
 * A POST, so it is not replayable from a link and does not land in a browser
 * history or a server log with the credential in the query string.
 *
 * THE RATE LIMIT IS IN POSTGRES, NOT HERE. A delay in this handler bounds one
 * connection and an attacker opens as many as they like; the lockout counter
 * lives in the row, so five consecutive misses shut the credential for
 * everybody at once. See `0015_prop_admin.sql`.
 */
export const adminSignIn = createServerFn({ method: "POST" })
  .inputValidator((input: { password: string; pin: string }) => input)
  .handler(async ({ data }): Promise<SignInResult> => {
    try {
      const { readAdminState, signInAdmin } = await import("./credential.server");
      const before = await readAdminState();
      if (!before.reachable) return "unreachable";
      if (!before.claimed) return "rejected";
      if (before.lockedUntil) return "locked";

      const token = await signInAdmin(data.password, data.pin);
      if (!token) return (await readAdminState()).lockedUntil ? "locked" : "rejected";

      const { holdSession } = await import("./session.server");
      holdSession(token);
      return "ok";
    } catch (error) {
      console.error("admin sign-in failed", error);
      return "rejected";
    }
  });

/**
 * Replaces the credential, for a signed-in operator.
 *
 * IT EXISTS BECAUSE THE CLAIM IS ONCE-ONLY. Without it, an operator who wanted
 * to change their password would have to reach into the database — which is the
 * class of chore this whole change removes. Every other session is dropped, so
 * a rotation signs out anything opened with the old pair.
 */
export const adminRotate = createServerFn({ method: "POST" })
  .inputValidator((input: { password: string; confirm: string; pin: string }) => input)
  .handler(async ({ data }): Promise<ClaimResult> => {
    try {
      const { readCredentialProblem } = await import("./credential");
      if (readCredentialProblem(data)) return "invalid";

      const { isAdminSignedIn, sessionToken, holdSession } = await import("./session.server");
      if (!(await isAdminSignedIn())) return "unreachable";
      const current = sessionToken();
      if (!current) return "unreachable";

      const { rotateAdmin } = await import("./credential.server");
      const token = await rotateAdmin(current, data.password, data.pin);
      if (!token) return "failed";

      holdSession(token);
      return "ok";
    } catch (error) {
      console.error("admin rotate failed", error);
      return "failed";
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

/**
 * Records one search. PUBLIC, and the only public thing about this module.
 *
 * It lives here rather than beside the search because the table is the
 * operator's: `admin.ts` is where the session-gated READ of the same rows is,
 * and splitting the pair across two modules is how the writer and the reader
 * drift about what a `kind` means.
 *
 * IT CANNOT FAIL A SEARCH. The handler swallows everything and always resolves
 * — a visitor is mid-search when this runs, and an events table prop keeps for
 * its own benefit must never become a reason their search did not work. The
 * caller does not await it either; see `runSearch` on the landing page.
 */
export const recordSearchEvent = createServerFn({ method: "POST" })
  .inputValidator((input: { kind: string; term: string }) => input)
  .handler(async ({ data }): Promise<true> => {
    try {
      const { recordEvent } = await import("./events.server");
      await recordEvent(data.kind, storableTerm(data.kind, data.term));
    } catch (error) {
      console.error("event record failed", error);
    }
    return true;
  });

/**
 * The engagement half of the operator panel, for a signed-in operator only.
 *
 * The session is checked HERE, before anything that can read is imported —
 * `events.server.ts` checks no credential of its own, so this is the only thing
 * standing between a visitor and the aggregate of everything everyone searched.
 *
 * A denied or failed call returns `NOT_RECORDED` rather than an empty overview,
 * so the panel says "could not be read" instead of printing zeros. Same
 * distinction the whole product turns on: a source that was not searched is
 * not-checked, never 0.
 */
/**
 * The state of the watch store, for a signed-in operator only.
 *
 * WHY IT IS HERE AT ALL: THE BELL FAILED EVERYWHERE AND NOTHING COULD SAY WHY.
 * A browser is told a watch did not happen and deliberately not told about
 * prop's plumbing; `check-deployment.ts` may not ask, because claiming the
 * keypair is a WRITE and a diagnostic that changes what it diagnoses is not
 * one; and the three watch tables grant `anon` no select. This screen is the
 * one place exempt from § What a reader is never told, and until now it was not
 * asking — a check that never ran, which is the failure this codebase keeps
 * meeting from new directions.
 *
 * The session is checked HERE, before anything that can read is imported —
 * `watch-store.server.ts` checks no credential of its own.
 */
export const getWatchStore = createServerFn({ method: "GET" }).handler(
  async (): Promise<WatchStoreOverview> => {
    try {
      const { isAdminSignedIn } = await import("./session.server");
      if (!(await isAdminSignedIn())) return { ...STORE_NOT_READ };

      const { loadWatchStore } = await import("./watch-store.server");
      return await loadWatchStore();
    } catch (error) {
      console.error("watch store read failed", error);
      return { ...STORE_NOT_READ };
    }
  },
);

export const getEngagement = createServerFn({ method: "GET" })
  .inputValidator((period: string) => period)
  .handler(async ({ data: period }): Promise<OperatorEngagement> => {
    try {
      const { isAdminSignedIn } = await import("./session.server");
      if (!(await isAdminSignedIn())) return { ...NOT_RECORDED };

      const { loadEngagement } = await import("./events.server");
      return await loadEngagement(periodFor(period).hours);
    } catch (error) {
      console.error("engagement read failed", error);
      return { ...NOT_RECORDED };
    }
  });
