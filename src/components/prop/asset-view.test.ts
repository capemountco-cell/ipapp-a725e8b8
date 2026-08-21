/**
 * How a record reads in a list.
 *
 * Every rule here removes something from the screen, so every one of them can
 * remove the wrong thing. The failure mode is uniform: a value that is present
 * on every record carries no information and crowds out the one that does — but
 * the moment a record departs from that baseline, the same value is the most
 * important thing on the row. These tests pin the departures.
 */
import { describe, expect, it } from "vitest";
import type { AssetStatus, Confidence, SourceProvenance } from "@/domain/types";
import {
  CONFIDENCE_BASELINE,
  assetSubtitle,
  isNotableConfidence,
  isNotableProvenance,
  statusLabel,
} from "./asset-view";

describe("assetSubtitle", () => {
  it("names the type and jurisdiction, and the filing date when there is one", () => {
    expect(
      assetSubtitle({ type: "patent", jurisdiction: "United States", filingDate: "2019-03-04" }),
    ).toBe("Patent · United States · filed 2019-03-04");
  });

  it("says nothing at all about a filing date the register did not publish", () => {
    // The trademark index publishes none, so "filed —" rendered on every row of
    // a 53-record portfolio: an em dash repeated fifty-three times, in a line
    // that had no width to spare.
    expect(assetSubtitle({ type: "trademark", jurisdiction: "United States" })).toBe(
      "Trademark · United States",
    );
    expect(
      assetSubtitle({ type: "trademark", jurisdiction: "United States", filingDate: undefined }),
    ).toBe("Trademark · United States");
  });

  it("never emits a dash for a missing value", () => {
    expect(assetSubtitle({ type: "trademark", jurisdiction: "United States" })).not.toMatch(/—/);
  });
});

describe("isNotableConfidence", () => {
  it("hides the baseline and shows both departures from it", () => {
    // `medium` is what nearly every record carries; a chip for it is visual
    // weight spent on a constant. High and low are the ones that mean
    // something.
    expect(isNotableConfidence("medium")).toBe(false);
    expect(isNotableConfidence("high")).toBe(true);
    expect(isNotableConfidence("low")).toBe(true);
  });

  it("has a stated baseline, so an absent chip is never ambiguous", () => {
    // Hiding a value is only safe while the screen says what its absence means.
    expect(CONFIDENCE_BASELINE).toMatch(/medium/i);
  });

  it("covers every confidence level the domain defines", () => {
    const levels: Confidence[] = ["high", "medium", "low"];
    for (const level of levels) {
      expect(typeof isNotableConfidence(level)).toBe("boolean");
    }
  });
});

describe("isNotableProvenance", () => {
  const provenance = (mode: SourceProvenance["mode"]): SourceProvenance => ({
    mode,
    liveRecords: mode === "demo" ? 0 : 3,
    demoRecords: mode === "live" ? 0 : 2,
  });

  it("drops the badge only when everything was freshly retrieved", () => {
    expect(isNotableProvenance(provenance("live"))).toBe(false);
  });

  it("shows it the moment a record was not a live retrieval", () => {
    // This is the enforcement point CLAUDE.md § Live sources rule 4 protects:
    // a cache, a fixture or an offline mode must be labelled on screen, and the
    // badge is what labels it. Hiding the `live` case must not hide these.
    expect(isNotableProvenance(provenance("demo"))).toBe(true);
    expect(isNotableProvenance(provenance("mixed"))).toBe(true);
  });
});

describe("statusLabel", () => {
  it("calls an unresolved status undetermined, not unknown", () => {
    // `unknown` is the internal bucket name and it was reaching the screen. A
    // reader seeing "Normalized status: unknown" learns only that some software
    // gave up; undetermined says the specific thing that is true — the right
    // may well be alive, prop cannot say.
    expect(statusLabel("unknown")).toBe("undetermined");
  });

  it("passes every register-published status through untouched", () => {
    const statuses: AssetStatus[] = [
      "registered",
      "granted",
      "allowed",
      "pending",
      "abandoned",
      "expired",
      "cancelled",
    ];
    for (const status of statuses) {
      expect(statusLabel(status)).toBe(status);
    }
  });
});
