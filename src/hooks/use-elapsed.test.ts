/**
 * The elapsed readout is the only live figure a running retrieval can honestly
 * report, so it has to stay readable for the whole range a retrieval can take —
 * a cached profile that resolves in 200ms and a cold multi-register search that
 * runs past a minute.
 */
import { describe, expect, it } from "vitest";
import { formatElapsed } from "./use-elapsed";

describe("formatElapsed", () => {
  it("shows tenths under a minute", () => {
    expect(formatElapsed(0)).toBe("0.0s");
    expect(formatElapsed(240)).toBe("0.2s");
    expect(formatElapsed(4_230)).toBe("4.2s");
    expect(formatElapsed(59_900)).toBe("59.9s");
  });

  it("switches to minutes where tenths stop being useful", () => {
    // A digit changing ten times a second past the one-minute mark is motion
    // carrying no information — by then the reader wants a magnitude.
    expect(formatElapsed(60_000)).toBe("1m 00s");
    expect(formatElapsed(64_000)).toBe("1m 04s");
    expect(formatElapsed(125_000)).toBe("2m 05s");
  });

  it("pads the seconds so the readout never changes width", () => {
    // Tabular numerals only stop a figure jittering if the digit COUNT is
    // stable too. "1m 4s" -> "1m 10s" would shift the whole line.
    expect(formatElapsed(61_000)).toMatch(/^\d+m \d{2}s$/);
    expect(formatElapsed(70_000)).toMatch(/^\d+m \d{2}s$/);
  });
});
