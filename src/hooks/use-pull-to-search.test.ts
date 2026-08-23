/**
 * The decisions inside the pull-to-search gesture.
 *
 * WHAT IS NOT COVERED, AND WHY IT SAYS SO. The listener plumbing — attaching to
 * `window`, reading `touches[0].clientY`, calling `focus()` inside the
 * activation window — needs a DOM and a touch device, and this project's runner
 * is `environment: "node"` with neither. Adding a DOM testing library for one
 * hook was not worth the dependency, so the guards were pulled out instead:
 * every case below is one where the keyboard would otherwise appear when it
 * should not, which is the part worth pinning.
 */
import { describe, expect, it } from "vitest";
import { PULL_THRESHOLD, canBeginPull, pullProgress } from "./use-pull-to-search";

const at = (over: Partial<Parameters<typeof canBeginPull>[0]> = {}) =>
  canBeginPull({ scrollY: 0, touches: 1, editing: false, hasTarget: true, ...over });

describe("PULL_THRESHOLD", () => {
  it("is far enough that the first centimetre of a scroll never arms it", () => {
    // Roughly one thumb stroke, and well past the few pixels a tap wobbles by.
    expect(PULL_THRESHOLD).toBeGreaterThanOrEqual(48);
    expect(PULL_THRESHOLD).toBeLessThanOrEqual(120);
  });
});

describe("canBeginPull", () => {
  it("allows a single finger at the top of the page", () => {
    expect(at()).toBe(true);
  });

  it("refuses when the page is scrolled down", () => {
    // There, a downward drag is an ordinary scroll and nothing else.
    expect(at({ scrollY: 1 })).toBe(false);
    expect(at({ scrollY: 400 })).toBe(false);
  });

  it("refuses more than one finger, which is a pinch rather than a pull", () => {
    expect(at({ touches: 2 })).toBe(false);
    expect(at({ touches: 0 })).toBe(false);
  });

  it("refuses while something is already being edited", () => {
    /*
      Two reasons and either is enough: the keyboard is already up, so the
      gesture has nothing to add; and stealing focus mid-edit would lose what
      the reader was doing.
    */
    expect(at({ editing: true })).toBe(false);
  });

  it("refuses when there is nothing to focus", () => {
    // A gesture whose whole effect is `focus()` must not arm without a target,
    // or the hint appears and then nothing happens.
    expect(at({ hasTarget: false })).toBe(false);
  });
});

describe("pullProgress", () => {
  it("reports how far along the pull is", () => {
    expect(pullProgress(PULL_THRESHOLD / 2)).toBeCloseTo(0.5, 5);
    expect(pullProgress(PULL_THRESHOLD)).toBe(1);
  });

  it("caps at 1, so the hint does not keep brightening past the point of no return", () => {
    expect(pullProgress(PULL_THRESHOLD * 10)).toBe(1);
  });

  it("ABANDONS the gesture on an upward drag rather than holding it open", () => {
    /*
      A pull that turned into a scroll is not coming back. Leaving it armed
      would fire the keyboard on a later downward flick of the same stroke —
      the reader scrolls back up, and a keyboard they never asked for arrives.
    */
    expect(pullProgress(-1)).toBeNull();
    expect(pullProgress(-200)).toBeNull();
    expect(pullProgress(0)).toBeNull();
  });

  it("is monotonic, so the hint never fades backwards mid-pull", () => {
    let previous = 0;
    for (let distance = 1; distance < PULL_THRESHOLD * 2; distance += 3) {
      const progress = pullProgress(distance) ?? 0;
      expect(progress).toBeGreaterThanOrEqual(previous);
      previous = progress;
    }
  });
});
