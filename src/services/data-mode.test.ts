/**
 * Live-only mode exists to make gaps visible, so its guarantees are the ones
 * worth pinning: nothing seeded leaks in, and every gap is stated as a gap
 * rather than left as an empty result the reader will mistake for a finding.
 */
import { describe, expect, it } from "vitest";
import { demoSourceRecords } from "@/domain/demo-data";
import { LIVE_ONLY_NOTES, demoDataEnabled, liveOnly } from "./data-mode";

describe("data mode", () => {
  it("defaults to demo data on, so a first run is never empty", () => {
    // The test env sets no VITE_DEMO_DATA, which is the default path.
    expect(demoDataEnabled).toBe(true);
    expect(liveOnly).toBe(false);
  });

  it("keeps the two flags in step", () => {
    expect(liveOnly).toBe(!demoDataEnabled);
  });

  it("names every source that live-only mode cannot reach", () => {
    const combined = Object.values(LIVE_ONLY_NOTES).join(" ");
    for (const register of ["EUIPO", "UKIPO", "WIPO"]) {
      expect(combined, `${register} is unreachable and must be named`).toContain(register);
    }
    expect(combined).toMatch(/trademark/i);
  });

  it("states each gap as a coverage limit, never as a finding", () => {
    // The distinction the whole mode exists to preserve: "not searched" is not
    // "none found". Each note has to carry that in words.
    //
    // Trademarks ARE searched now, so the limit is different in kind: coverage
    // depends on a third-party index, which makes the count a floor rather than
    // a total. That has to be said just as plainly as "not checked" was.
    expect(LIVE_ONLY_NOTES.trademarks).toMatch(/floor, not a guaranteed total/i);
    expect(LIVE_ONLY_NOTES.trademarks).toMatch(/third-party index/i);
    expect(LIVE_ONLY_NOTES.international).toMatch(/invisible here rather than absent/i);
    expect(LIVE_ONLY_NOTES.entities).toMatch(/will not appear/i);
  });

  it("does not claim a register it cannot actually search", () => {
    // Non-US registers have no adapter at all, so nothing may imply otherwise.
    const combined = Object.values(LIVE_ONLY_NOTES).join(" ");
    expect(combined).toMatch(/not connected|not searched/i);
  });

  it("has seeded data to exclude, so the mode is not vacuous", () => {
    // If the seed set were empty, live-only would be indistinguishable from
    // normal operation and every assertion above would prove nothing.
    expect(demoSourceRecords.length).toBeGreaterThan(0);
    expect(demoSourceRecords.every((r) => r.isDemo)).toBe(true);
  });
});
