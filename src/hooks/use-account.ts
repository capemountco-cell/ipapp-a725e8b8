/**
 * The signed-in account, as React state.
 *
 * Subscribes to Supabase's own auth events rather than polling, so a sign-out
 * in another tab, or a refresh token Supabase gives up on, propagates here
 * without the UI having to ask.
 *
 * IT ASKS THE SERVER FOR CONFIGURATION, WHICH IS WHY IT IS ASYNC AT ALL, and
 * that is the whole reason accounts were dark. `getClient` and
 * `isAccountsConfigured` read BUILD-TIME `VITE_` values only; a host that
 * supplies configuration as runtime secrets leaves those empty, so the hook
 * reported "no account service attached" on a deployment where one was
 * attached and working. `/account` printed that as a finished sentence and the
 * menu toasted it — a definite refusal from a question nobody had asked.
 */
import { useCallback, useEffect, useState } from "react";
import { configuredState, ensureClient, type ConfiguredState } from "@/services/account/client";
import { usernameFromAddress } from "@/services/account/identity";
import type { Account } from "@/services/account/account";

export interface AccountState {
  account: Account | undefined;
  /** True until the first answer arrives, so the UI never flashes signed-out. */
  loading: boolean;
  /**
   * Four states, and only one of them is "no". `checking` must render no claim
   * at all; `unreachable` is a request that did not complete, which is not the
   * same fact as `absent` and must not be printed as one.
   */
  configured: ConfiguredState;
  /** Re-asks after an `unreachable`. The screen offers this as a retry. */
  recheck: () => void;
}

export function useAccount(): AccountState {
  const [account, setAccount] = useState<Account | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [configured, setConfigured] = useState<ConfiguredState>(() => configuredState());
  const [attempt, setAttempt] = useState(0);

  const recheck = useCallback(() => {
    setConfigured("checking");
    setLoading(true);
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;

    const read = (email: string | undefined, id: string | undefined) =>
      id ? { id, username: usernameFromAddress(email ?? "") ?? "account" } : undefined;

    void (async () => {
      const client = await ensureClient();
      if (!active) return;
      setConfigured(configuredState());

      if (!client) {
        setLoading(false);
        return;
      }

      /*
        A THROW HERE USED TO HANG THE SCREEN ON "loading" FOREVER. supabase-js
        rejects on a transport fault, and this promise was floated, so an
        unreachable project left `/account` on its pending band with nothing to
        press — worse than an error, because it never resolves into one.
      */
      try {
        const { data } = await client.auth.getSession();
        if (!active) return;
        setAccount(read(data.session?.user.email, data.session?.user.id));
      } catch (error) {
        console.error("session lookup failed", error);
      } finally {
        if (active) setLoading(false);
      }
    })();

    /*
     * The subscription is attached separately and only once a client exists.
     * Awaiting it inside the effect body would make the cleanup unable to reach
     * it — the effect can be torn down while the config request is still open,
     * which is exactly what a fast navigation does.
     */
    let unsubscribe: (() => void) | undefined;
    void ensureClient().then((client) => {
      if (!active || !client) return;
      const { data: sub } = client.auth.onAuthStateChange((_event, session) => {
        if (!active) return;
        setAccount(read(session?.user.email, session?.user.id));
        setLoading(false);
      });
      unsubscribe = () => sub.subscription.unsubscribe();
    });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [attempt]);

  return { account, loading, configured, recheck };
}
