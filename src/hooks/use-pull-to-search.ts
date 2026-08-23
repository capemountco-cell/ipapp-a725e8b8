/**
 * Pull down at the top of the page to reach the search box.
 *
 * WHY THIS IS NOT THE SAME AS `autoFocus`, WHICH THE BOX ALREADY HAS. iOS
 * refuses to focus an input and raise the keyboard without a user gesture, so
 * `autoFocus` works on a desktop and does nothing on the device where reaching
 * the box is actually awkward. A touch IS that gesture — which is the whole
 * mechanism here: `focus()` is called synchronously inside the touch handler,
 * because deferring it by even a `setTimeout` puts it outside the activation
 * window and iOS silently declines.
 *
 * IT IS A SHORTCUT, NEVER THE AFFORDANCE. The same rule the swipe-to-clear
 * gesture states: a gesture is invisible, unavailable to a keyboard and to a
 * screen reader, and absent from a desktop pointer entirely. The box is still
 * there and still tappable; this only saves a reach on a tall phone, where the
 * one-thumb path to something near the top of the screen is a stretch.
 *
 * ON RELEASE, NOT MID-PULL. Firing at the threshold while the finger is still
 * down raises the keyboard into a page that is still rubber-banding, and the
 * reflow under a moving thumb reads as the page having lurched. Waiting for the
 * lift also makes the gesture abandonable, which is what lets the hint say
 * "release to search" and mean it.
 *
 * `progress` is returned so the caller can show that hint. A gesture nobody can
 * discover is a gesture nobody uses.
 */
import { useEffect, useRef, useState, type RefObject } from "react";

/**
 * How far the pull has to travel. Far enough that the first centimetre of an
 * ordinary scroll never arms it, short enough to be one comfortable thumb
 * stroke.
 */
export const PULL_THRESHOLD = 64;

/**
 * Whether a touch may begin a pull at all.
 *
 * FOUR DISQUALIFICATIONS, EACH ONE A CASE WHERE THE KEYBOARD APPEARING WOULD BE
 * A SURPRISE RATHER THAN A SHORTCUT: not at the top, where a downward drag is
 * an ordinary scroll; more than one finger, which is a pinch; something already
 * being edited, where stealing focus loses what someone was doing and the
 * keyboard is up anyway; and nothing to focus.
 *
 * Pulled out of the handler so the guards are checkable. The listener plumbing
 * around it is not — this project's runner is `environment: "node"` with no DOM
 * testing library, and adding one for a single hook was not worth the
 * dependency. The decisions are here; the wiring needs a thumb.
 */
export function canBeginPull(at: {
  scrollY: number;
  touches: number;
  editing: boolean;
  hasTarget: boolean;
}): boolean {
  return at.scrollY <= 0 && at.touches === 1 && !at.editing && at.hasTarget;
}

/**
 * How far along the pull is, or `null` when the gesture has been abandoned.
 *
 * An upward drag is a scroll, and it releases the gesture rather than holding
 * it open — a pull that turned into a scroll is not coming back, and leaving it
 * armed would fire the keyboard on a later downward flick of the same stroke.
 */
export function pullProgress(distance: number, threshold = PULL_THRESHOLD): number | null {
  if (distance <= 0) return null;
  return Math.min(1, distance / threshold);
}

export function usePullToSearch(
  target: RefObject<HTMLInputElement | null>,
  enabled = true,
): { progress: number } {
  const [progress, setProgress] = useState(0);
  /*
    The distance lives in a ref as well as in state because `touchend` decides
    on it. Reading it out of the closure would take the value from the render
    that installed the listener, and a quick pull is exactly the gesture where
    those differ — the same trap the swipe-to-clear handler fell into.
  */
  const pulled = useRef(0);
  const from = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled) return;

    const reset = () => {
      from.current = null;
      pulled.current = 0;
      setProgress(0);
    };

    const onStart = (event: TouchEvent) => {
      const active = document.activeElement;
      const editing =
        active instanceof HTMLElement &&
        (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.isContentEditable);

      if (
        !canBeginPull({
          scrollY: window.scrollY,
          touches: event.touches.length,
          editing,
          hasTarget: target.current !== null,
        })
      ) {
        return;
      }

      from.current = event.touches[0]?.clientY ?? null;
      pulled.current = 0;
    };

    const onMove = (event: TouchEvent) => {
      const start = from.current;
      if (start === null) return;

      const y = event.touches[0]?.clientY;
      if (y === undefined) return;

      const distance = y - start;
      const next = pullProgress(distance);
      if (next === null) {
        reset();
        return;
      }

      pulled.current = distance;
      setProgress(next);
    };

    const onEnd = () => {
      const past = pulled.current >= PULL_THRESHOLD;
      const input = target.current;
      reset();
      /*
        SYNCHRONOUS, and that is the load-bearing word. This call is inside the
        touch handler and inside the user-activation window it opens; moving it
        into a timeout, a microtask or an effect would make it a focus that
        works everywhere except the platform this exists for.
      */
      if (past && input) input.focus();
    };

    /*
      Passive throughout: nothing here calls `preventDefault`, and saying so
      lets the browser keep scrolling on the compositor. The native rubber-band
      at the top is not suppressed — it is the gesture's own feedback, and
      fighting it would make the pull feel heavier than the page.
    */
    const options = { passive: true } as const;
    window.addEventListener("touchstart", onStart, options);
    window.addEventListener("touchmove", onMove, options);
    window.addEventListener("touchend", onEnd, options);
    window.addEventListener("touchcancel", reset, options);

    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", reset);
    };
  }, [enabled, target]);

  return { progress };
}
