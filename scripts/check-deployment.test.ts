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
 * Captured 2026-08-25 from https://ip.kazaa.cc, the deployed app.
 *
 * RE-CAPTURED, AND THE RE-CAPTURE IS THE POINT. The previous fixture carried a
 * `visionProviders` array, which § vendor anonymity had already removed from
 * `SourceStatus` — so the tests agreed with a server that no longer exists
 * while the real script threw on `undefined.join`. A hand-edited fixture would
 * have hidden that for as long as anyone was willing to keep editing it.
 */
const LIVE_SOURCE_STATUS = `{"t":10,"i":0,"p":{"k":["result","error","context"],"v":[{"t":10,"i":1,"p":{"k":["usptoPatents","usptoTrademarkStatus","entityResolution","trademarkIndex","trademarkIndexKeyed","logoVision","notes"],"v":[{"t":2,"s":2},{"t":2,"s":3},{"t":2,"s":3},{"t":2,"s":2},{"t":2,"s":2},{"t":2,"s":2},{"t":9,"i":2,"a":[{"t":1,"s":"US patent applications and recorded assignments are live from the USPTO Open Data Portal."},{"t":1,"s":"US trademarks are searched through a third-party index of the USPTO register, because USPTO publishes no owner-name trademark search of its own. Each mark links to TSDR for verification, and completeness depends on that index — the count is a floor, not a guaranteed total."},{"t":1,"s":"EUIPO, UKIPO and WIPO are not connected. Only US records are searched, so cross-border counterparts are invisible here rather than absent."},{"t":1,"s":"Entities are resolved from owners recorded on US patents and trademarks, including by mark text — so searching a brand can find the company behind it. A company with no US filings of either kind will not appear."}],"o":0}]},"o":0},{"t":2,"s":1},{"t":11,"i":3,"p":{"k":[],"v":[]},"o":0}]},"o":0}`;

const LIVE_SUPABASE_CONFIG_NULL = `{"t":10,"i":0,"p":{"k":["result","error","context"],"v":[{"t":2,"s":0},{"t":2,"s":1},{"t":11,"i":1,"p":{"k":[],"v":[]},"o":0}]},"o":0}`;

const configured = {
  usptoPatents: true,
  usptoTrademarkStatus: false,
  entityResolution: false,
  trademarkIndex: true,
  trademarkIndexKeyed: true,
  euTrademarks: true,
  logoVision: true,
};

describe("decodeEnvelope", () => {
  it("reads a live status payload", () => {
    const { result } = decodeEnvelope(LIVE_SOURCE_STATUS);

    expect(result).toMatchObject({
      usptoPatents: true,
      trademarkIndexKeyed: true,
      logoVision: true,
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

  /*
   * It says WHETHER an image can be read, never by whom. § vendor anonymity is
   * about what a READER sees, and the operator's own terminal is not that —
   * but the label is no longer on `SourceStatus` to print, and reading a field
   * the server stopped sending is what broke this script silently.
   */
  it("says whether an image can be read, and names the key when it cannot", () => {
    expect(capabilityReport(configured, "x.supabase.co").join("\n")).toContain(
      "a vendor key reached the server",
    );

    const none = capabilityReport({ ...configured, logoVision: false }, "x.supabase.co").join("\n");
    expect(none).toContain("no vendor configured");
    expect(none).toContain("OPENAI_API_KEY");
  });

  /*
   * THE REGRESSION THIS FILE MISSED. The report must survive a status carrying
   * only the keys the server actually sends — the old version read
   * `visionProviders.join()` and threw on every real deployment while these
   * tests passed against a fixture that still had the field.
   */
  it("renders from the live payload itself, not from a hand-written shape", () => {
    const { result } = decodeEnvelope(LIVE_SOURCE_STATUS);
    const lines = capabilityReport(result as Parameters<typeof capabilityReport>[0], undefined);

    expect(lines.join("\n")).toContain("USPTO patents");
    expect(lines.join("\n")).toContain("PROP_SUPABASE_URL");
  });
});
