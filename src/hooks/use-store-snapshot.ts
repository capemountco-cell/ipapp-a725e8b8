import { useCallback, useRef, useSyncExternalStore } from "react";
import { subscribe } from "@/services/store";

/**
 * SSR-safe subscription to the local demo store.
 * `server` is the value rendered on the server / first hydration pass.
 */
export function useStoreSnapshot<T>(read: () => T, server: T): T {
  const serverRef = useRef(server);
  const getServerSnapshot = useCallback(() => serverRef.current, []);
  return useSyncExternalStore(subscribe, read, getServerSnapshot);
}

export function useNow(intervalMs = 700, enabled = true) {
  return useSyncExternalStore(
    (onChange) => {
      if (!enabled) return () => {};
      const id = setInterval(onChange, intervalMs);
      return () => clearInterval(id);
    },
    () => Math.floor(Date.now() / 100) * 100,
    () => 0,
  );
}
