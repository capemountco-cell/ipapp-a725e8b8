/**
 * THE PRODUCTION TOKEN HOST WAS A PATTERN, AND THE PATTERN POINTS AT NOTHING.
 *
 * `euipoTokenUrl` derived the auth host from the API host — `api-sandbox.`
 * pairs with `auth-sandbox.`, so `api.` pairs with `auth.` — which is a
 * reasonable rule extended from a verified case to an unverified one. Probed:
 *
 *   auth-sandbox.euipo.europa.eu  serves /.well-known/openid-configuration,
 *                                 which names /oidc/accessToken as its
 *                                 `token_endpoint`, lists `client_credentials`
 *                                 among its grants and `uid` among its scopes.
 *                                 Posting Bird's exact body with a bogus id and
 *                                 secret answers 401 — a route that exists,
 *                                 rejecting a credential.
 *   auth.euipo.europa.eu          answers 502 Bad Gateway on EVERY path, `/`
 *                                 and the discovery document included. It is
 *                                 EUIPO's own F5: the sandbox host answers
 *                                 through `Server: istio-envoy` and this one
 *                                 carries no such header.
 *
 * The cost of deriving it anyway is a SILENT failure — the mint throws, the
 * search returns nothing, and a reader is told the EU register could not be
 * reached on a deployment whose credential is fine. So the host may not appear
 * in the source at all: an operator pointing at production supplies
 * `EUIPO_AUTH_URL`, and until they do the source reports as unconfigured, which
 * is a thing `/aaravos` and `check-deployment.ts` can say out loud.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const credentials = readFileSync(
  path.join(root, "src/services/live/credentials.server.ts"),
  "utf8",
);

/** A host named inside a comment is being explained, not requested. */
const code = credentials.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|[^:])\/\/[^\n]*/g, "$1 ");

describe("the EUIPO token host", () => {
  it("never falls back to the derived production host", () => {
    expect(
      code,
      "auth.euipo.europa.eu answers 502 on every path, its discovery document included",
    ).not.toMatch(/["'`]https:\/\/auth\.euipo\.europa\.eu/);
  });

  it("keeps the sandbox endpoint the discovery document names", () => {
    expect(code).toContain("https://auth-sandbox.euipo.europa.eu/oidc/accessToken");
  });

  /*
   * AND PRODUCTION'S IS CAS, ON A DIFFERENT PATH. `oidcAccessToken`, not
   * `accessToken` — so no amount of swapping the host could have reached it,
   * which is why the old derivation failed silently rather than 404ing
   * somewhere legible. Its own discovery document names it, and posting Bird's
   * body there with a bogus credential answers 401.
   */
  it("uses the production endpoint that discovery document names", () => {
    expect(code).toContain("https://euipo.europa.eu/cas-server-webapp/oidc/oidcAccessToken");
  });

  it("still resolves to nothing for a base URL it does not know", () => {
    expect(code, "an unrecognised host gets undefined, never a guessed pattern").toMatch(
      /return undefined;\s*\}/,
    );
  });

  it("can report having no token endpoint at all", () => {
    expect(
      code,
      "a base URL with no derivable token host resolves to undefined, not a guess",
    ).toMatch(/euipoTokenUrl\(\)\s*:\s*string \| undefined/);
  });

  it("counts a token endpoint as part of being configured", () => {
    expect(code, "a credential with nowhere to spend it is not a configured source").toMatch(
      /euTrademarks:[^\n]*euipoTokenUrl\(\)/,
    );
  });
});
