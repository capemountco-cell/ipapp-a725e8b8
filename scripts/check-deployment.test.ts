/**
 * The pure halves of the deployment check, against payloads CAPTURED off the
 * live app — same rule as `src/services/live/__fixtures__`: assert over shapes
 * the thing actually produces, not over shapes written to satisfy an assertion.
 *
 * The network half is deliberately untested. `bun run test` stays offline, and
 * a check whose whole job is "ask the deployment" has nothing to assert without
 * one.
 */
import { describe, expect, it } from "vitest";
import { capabilityReport, decodeEnvelope, parseResolverManifest } from "./check-deployment";

/**
 * Captured 2026-08-22 from https://iprop.lovable.app.
 *
 * This is the failure the check exists for: every other source configured, and
 * `result: null` from `getSupabasePublicConfig` because the two Supabase
 * secrets had not reached the published server.
 */
const LIVE_SOURCE_STATUS = `{"t":10,"i":0,"p":{"k":["result","error","context"],"v":[{"t":10,"i":1,"p":{"k":["usptoPatents","usptoTrademarkStatus","entityResolution","trademarkIndex","trademarkIndexKeyed","logoVision","visionProviders","notes"],"v":[{"t":2,"s":2},{"t":2,"s":3},{"t":2,"s":3},{"t":2,"s":2},{"t":2,"s":2},{"t":2,"s":2},{"t":9,"i":2,"a":[{"t":1,"s":"OpenAI"},{"t":1,"s":"Google"}],"o":0},{"t":9,"i":3,"a":[{"t":1,"s":"US patent applications and recorded assignments are live from the USPTO Open Data Portal."}],"o":0}]},"o":0},{"t":2,"s":1},{"t":11,"i":4,"p":{"k":[],"v":[]},"o":0}]},"o":0}`;

const LIVE_SUPABASE_CONFIG_NULL = `{"t":10,"i":0,"p":{"k":["result","error","context"],"v":[{"t":2,"s":0},{"t":2,"s":1},{"t":11,"i":1,"p":{"k":[],"v":[]},"o":0}]},"o":0}`;

const configured = {
  usptoPatents: true,
  usptoTrademarkStatus: false,
  entityResolution: false,
  trademarkIndex: true,
  trademarkIndexKeyed: true,
  logoVision: true,
  visionProviders: ["OpenAI", "Google"],
};

describe("decodeEnvelope", () => {
  it("reads a live status payload", () => {
    const { result } = decodeEnvelope(LIVE_SOURCE_STATUS);

    expect(result).toMatchObject({
      usptoPatents: true,
      trademarkIndexKeyed: true,
      logoVision: true,
      visionProviders: ["OpenAI", "Google"],
    });
  });

  it("keeps `null` distinct from `undefined`, which is the whole answer here", () => {
    /*
     * `getSupabasePublicConfig` returns `null` for "nothing configured". The
     * wire format encodes null and undefined as different constants, and
     * collapsing them would turn the one diagnosis this check exists to make
     * into a transport error.
     */
    const { result, error } = decodeEnvelope(LIVE_SUPABASE_CONFIG_NULL);

    expect(result).toBeNull();
    expect(error).toBeUndefined();
  });

  it("resolves a repeated value through its index", () => {
    // Seroval emits a node once and refers back to it. Reading the reference
    // as absent would drop a source from the report.
    const shared = `{"t":10,"i":0,"p":{"k":["result"],"v":[{"t":9,"i":1,"a":[{"t":9,"i":2,"a":[{"t":1,"s":"OpenAI"}],"o":0},{"t":4,"i":2}],"o":0}]},"o":0}`;

    expect(decodeEnvelope(shared).result).toEqual([["OpenAI"], ["OpenAI"]]);
  });

  it("THROWS on a node it does not know, rather than reading it as absent", () => {
    /*
     * The load-bearing behaviour. Returning `undefined` for an unrecognised
     * node would render as "the server has no Supabase configuration" — the
     * exact false report this script exists to prevent. A format change has to
     * be loud.
     */
    const dated = `{"t":10,"i":0,"p":{"k":["result"],"v":[{"t":5,"i":1,"s":"2026-08-22T00:00:00.000Z"}]},"o":0}`;

    expect(() => decodeEnvelope(dated)).toThrow(/seroval type 5/);
  });
});

describe("parseResolverManifest", () => {
  it("maps each handler export to its id", () => {
    const ids = parseResolverManifest(`
      var manifest = {
        "169be7df1807ef33084e1867e22c321821dc5d73fd9a44dc19506ceee19c4ef0": {
          functionName: "getSupabasePublicConfig_createServerFn_handler",
          importer: () => import("./_ssr/source-status-CNOvi3ne.mjs")
        },
        "ab48d428be07ce9a609b4c93bb8f840eb33b80ce8d880c47d9e69ca04408c268": {
          functionName: "getSourceStatus_createServerFn_handler",
          importer: () => import("./_ssr/source-status-CNOvi3ne.mjs")
        }
      };
    `);

    expect(ids["getSourceStatus_createServerFn_handler"]).toBe(
      "ab48d428be07ce9a609b4c93bb8f840eb33b80ce8d880c47d9e69ca04408c268",
    );
    expect(Object.keys(ids)).toHaveLength(2);
  });

  it("finds nothing in a file that is not a manifest, rather than half-matching", () => {
    expect(parseResolverManifest(`export const x = "not a manifest";`)).toEqual({});
  });
});

describe("capabilityReport", () => {
  it("names the two Supabase variables when the server has neither", () => {
    const lines = capabilityReport(configured, undefined).join("\n");

    expect(lines).toContain("PROP_SUPABASE_URL");
    expect(lines).toContain("PROP_SUPABASE_PUBLISHABLE_KEY");
  });

  it("says a missing allowance means nothing was spent", () => {
    // The distinction the screen makes too: an unconfigured deployment refuses
    // BEFORE the metered call, so no bill and no lost allowance.
    expect(capabilityReport(configured, undefined).join("\n")).toContain(
      "before spending anything",
    );
  });

  it("stops advising once Supabase answers", () => {
    const lines = capabilityReport(configured, "kbimweolbsmarywdtzqy.supabase.co").join("\n");

    expect(lines).toContain("kbimweolbsmarywdtzqy.supabase.co");
    expect(lines).not.toContain("PROP_SUPABASE_URL");
  });

  it("reports a source that is off without calling the deployment broken", () => {
    /*
     * A deployment with no patent key is supported, not failed — patents are
     * reported as not-checked and everything else works. The check reports; it
     * does not grade.
     */
    const lines = capabilityReport({ ...configured, usptoPatents: false }, "x.supabase.co");

    expect(lines.join("\n")).toContain("USPTO_ODP_API_KEY");
    expect(lines.join("\n")).not.toContain("cannot");
  });

  it("says which vendor would read an image, and says when none would", () => {
    expect(capabilityReport(configured, "x.supabase.co").join("\n")).toContain("OpenAI, Google");

    const none = capabilityReport(
      { ...configured, logoVision: false, visionProviders: [] },
      "x.supabase.co",
    ).join("\n");
    expect(none).toContain("no vendor configured");
    expect(none).toContain("OPENAI_API_KEY");
  });
});
