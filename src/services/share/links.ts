/**
 * Short share links.
 *
 * SHARING DID NOT WORK BEFORE THIS. `createShare` wrote a token to
 * `localStorage` and `/share/$token` read it back from `localStorage`, so a
 * link resolved only in the browser that made it — the profile's own toast said
 * so out loud. A link somebody cannot send to anybody is not a share link.
 *
 * A code maps to a RELATIVE PATH inside prop, never a URL. That rule is the
 * whole security of the feature and it is enforced in three places on purpose:
 * here, so a bad path never leaves the client; in `prop_create_share`, because
 * anyone may call it and every argument is hostile; and in a table constraint,
 * because a constraint outlives whichever function happens to be writing today.
 */
import { createServerFn } from "@tanstack/react-start";

/** The alphabet the SQL draws from: no i, l, o or u, which get misread aloud. */
const CODE = /^[abcdefghjkmnpqrstvwxyz23456789]{4,12}$/;

export const isShareCode = (value: string): boolean => CODE.test(value.trim().toLowerCase());

/**
 * Whether a path may be shortened.
 *
 * A MIRROR OF THE SQL, NOT THE ENFORCEMENT. The database is where this actually
 * holds — a check that only runs in the caller is a suggestion. This exists so
 * an impossible path fails before a round trip, and so the rule is testable
 * without a database.
 *
 * Every clause is a way to leave prop's own site. Without them a code could
 * carry `https://` or `//evil.tld` and prop's domain becomes an OPEN REDIRECT:
 * a link wearing prop's name that lands somewhere else, which is how a
 * shortener turns into a phishing tool.
 */
export function isShareablePath(path: string): boolean {
  const value = path.trim();
  if (!value || value.length > 400) return false;
  if (!value.startsWith("/")) return false;
  if (value.startsWith("//")) return false;
  if (value.includes("\\")) return false;
  // Control characters are exactly what this must reject — a newline in a
  // redirect target is a header-splitting primitive, not a formatting choice.
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(value)) return false;
  if (/^\/*[a-z][a-z0-9+.-]*:/i.test(value)) return false;
  return true;
}

/** The link a person is handed. Origin comes from the browser, never a constant. */
export const shortUrl = (origin: string, code: string) => `${origin}/s/${code}`;

/**
 * Mints a code for a path, or returns the one that path already has.
 *
 * `null` means "no short link" rather than an error the caller must interpret:
 * every failure here — no Supabase, a refused path, a transport fault — leaves
 * the share still possible with the full URL, and the button says so. A share
 * that cannot be shortened still has to share.
 */
export const createShareLink = createServerFn({ method: "POST" })
  .inputValidator((path: string) => path)
  .handler(async ({ data: path }): Promise<string | null> => {
    if (!isShareablePath(path)) return null;
    try {
      const { mintShareCode } = await import("./links.server");
      return await mintShareCode(path.trim());
    } catch (error) {
      console.error("share link creation failed", error);
      return null;
    }
  });

/** Resolves a code to its path, or `null` for a code nothing was ever minted for. */
export const resolveShareLink = createServerFn({ method: "GET" })
  .inputValidator((code: string) => code)
  .handler(async ({ data: code }): Promise<string | null> => {
    if (!isShareCode(code)) return null;
    try {
      const { lookupShareCode } = await import("./links.server");
      const path = await lookupShareCode(code.trim().toLowerCase());
      /*
        CHECKED AGAIN ON THE WAY OUT. The row was validated when it was written,
        but this value is about to become a redirect — so it is re-tested rather
        than trusted, which costs nothing and closes the gap if a row ever
        arrives by some route that skipped the function.
      */
      return path && isShareablePath(path) ? path : null;
    } catch (error) {
      console.error("share link resolve failed", error);
      return null;
    }
  });
