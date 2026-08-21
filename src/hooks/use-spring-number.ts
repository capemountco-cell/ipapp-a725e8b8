/**
 * A number that springs to its target.
 *
 * Integrated per frame rather than expressed as a CSS transition, because what
 * is animating here is the *value* — a percentage counting up, a figure
 * settling — and CSS cannot interpolate the text content of an element. The
 * curve is the same damped-harmonic model as the `--ease-spring` tokens in
 * `styles.css`, so a number and the bar beneath it settle together.
 *
 *   a = −k(x − target) − c·v
 *
 * Semi-implicit Euler: velocity first, then position. It stays stable at the
 * stiffnesses used here where explicit Euler drifts, and unlike a duration-based
 * tween it handles a target that changes mid-flight — the velocity carries
 * through instead of restarting from zero.
 */
import { useEffect, useRef, useState } from "react";

export interface SpringOptions {
  /** Pull toward the target. Higher is faster and tighter. */
  stiffness?: number;
  /** Resistance. Higher settles sooner with less overshoot. */
  damping?: number;
  /** Below this distance, with velocity spent, the spring snaps and stops. */
  precision?: number;
}

const prefersReducedMotion = (): boolean => {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
};

export function useSpringNumber(target: number, options: SpringOptions = {}): number {
  const { stiffness = 120, damping = 20, precision = 0.4 } = options;

  /*
   * Starts at zero on both server and client, so hydration matches and the
   * first paint is a value the user watches arrive rather than one that was
   * already there. A profile served from cache still counts up.
   */
  const [value, setValue] = useState(0);
  const state = useRef({ x: 0, v: 0 });
  const frame = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (prefersReducedMotion()) {
      state.current = { x: target, v: 0 };
      setValue(target);
      return;
    }

    let last = performance.now();

    const step = (now: number) => {
      /*
       * Clamped to one 30fps frame. A backgrounded tab hands back a delta of
       * several seconds on return, and integrating that in one step throws the
       * spring past its target hard enough to look like a glitch.
       */
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;

      const { x, v } = state.current;
      const nextV = v + (-stiffness * (x - target) - damping * v) * dt;
      const nextX = x + nextV * dt;

      if (Math.abs(target - nextX) < precision && Math.abs(nextV) < precision) {
        state.current = { x: target, v: 0 };
        setValue(target);
        return;
      }

      state.current = { x: nextX, v: nextV };
      setValue(nextX);
      frame.current = requestAnimationFrame(step);
    };

    frame.current = requestAnimationFrame(step);
    return () => {
      if (frame.current !== undefined) cancelAnimationFrame(frame.current);
    };
  }, [target, stiffness, damping, precision]);

  return value;
}
