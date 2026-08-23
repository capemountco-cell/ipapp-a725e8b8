/**
 * The arithmetic half of the swipe-to-clear gesture.
 *
 * The rest of it — pointer capture, the vertical-versus-horizontal decision,
 * the spring back on release — needs a touch device and a DOM, and this
 * project's runner has neither. What is testable here is the curve, and the
 * curve is where the two numbers that must not drift apart live: how far the
 * card is DRAWN, and how far it has actually TRAVELLED.
 */
import { describe, expect, it } from "vitest";
import { SWIPE_THRESHOLD, swipeOffset } from "./research-lists";

describe("swipeOffset", () => {
  it("does not move on a rightward drag", () => {
    // There is no action behind the right edge, so the card must not come off
    // that side at all.
    expect(swipeOffset(40)).toBe(0);
    expect(swipeOffset(0)).toBe(0);
  });

  it("tracks the finger exactly up to the threshold", () => {
    // Below the point of no return the card is simply held, so any lag or lead
    // here reads as the gesture not being connected to the thumb.
    expect(swipeOffset(-10)).toBe(-10);
    expect(swipeOffset(-71)).toBe(-71);
    expect(swipeOffset(-SWIPE_THRESHOLD)).toBe(-SWIPE_THRESHOLD);
  });

  it("resists past the threshold rather than stopping", () => {
    /*
      A hard stop reads as the card having jammed. A third of the travel says
      "you have done enough" while still responding, which is what makes the
      gesture feel attached to the finger past the commit point.
    */
    expect(swipeOffset(-72 - 30)).toBeCloseTo(-82, 5);
    expect(swipeOffset(-72 - 300)).toBeCloseTo(-172, 5);
  });

  it("stays continuous at the threshold, so there is no visible jump", () => {
    const before = swipeOffset(-SWIPE_THRESHOLD);
    const after = swipeOffset(-SWIPE_THRESHOLD - 0.001);
    expect(Math.abs(after - before)).toBeLessThan(0.001);
  });

  it("is monotonic, so the card never travels backwards mid-drag", () => {
    let previous = 0;
    for (let drag = 0; drag > -400; drag -= 7) {
      const offset = swipeOffset(drag);
      expect(offset).toBeLessThanOrEqual(previous);
      previous = offset;
    }
  });
});
