/**
 * Milliseconds since a start mark, ticking while the work is live.
 *
 * This exists because it is the one thing about a running retrieval that prop
 * can state truthfully in realtime. The retrieval is a single server request
 * that reports no milestones on the way, so how far along it is genuinely
 * unknown — but how long it has been running is not, and a reader watching a
 * number move learns the thing they actually wanted to know: it is still going.
 *
 * Ticks at 10Hz. The display shows tenths, so anything faster is renders the
 * user cannot see; anything slower and the tenths digit visibly stutters.
 */
import { useEffect, useState } from "react";

const TICK_MS = 100;

export function useElapsed(startedAt: number | undefined, running: boolean): number {
  const [now, setNow] = useState(() => startedAt ?? 0);

  useEffect(() => {
    if (!running || startedAt === undefined) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(id);
  }, [running, startedAt]);

  if (startedAt === undefined) return 0;
  // Clamped at zero: a job created on another device, or a clock that stepped
  // backwards, would otherwise render a negative duration.
  return Math.max(0, now - startedAt);
}

/** `4.2s`, or `1m 04s` past a minute where tenths stop being useful. */
export function formatElapsed(ms: number): string {
  const seconds = ms / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes}m ${String(Math.floor(seconds % 60)).padStart(2, "0")}s`;
}
