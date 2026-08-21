/**
 * The signed-in account, as React state.
 *
 * Subscribes to Supabase's own auth events rather than polling, so a sign-out
 * in another tab, or a refresh token Supabase gives up on, propagates here
 * without the UI having to ask.
 */
import { useEffect, useState } from "react";
import { getClient, isAccountsConfigured } from "@/services/account/client";
import { usernameFromAddress } from "@/services/account/identity";
import type { Account } from "@/services/account/account";

export interface AccountState {
  account: Account | undefined;
  /** True until the first answer arrives, so the UI never flashes signed-out. */
  loading: boolean;
  configured: boolean;
}

export function useAccount(): AccountState {
  const [account, setAccount] = useState<Account | undefined>(undefined);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const client = getClient();
    if (!client) {
      setLoading(false);
      return;
    }

    let active = true;
    const read = (email: string | undefined, id: string | undefined) =>
      id ? { id, username: usernameFromAddress(email ?? "") ?? "account" } : undefined;

    void client.auth.getSession().then(({ data }) => {
      if (!active) return;
      setAccount(read(data.session?.user.email, data.session?.user.id));
      setLoading(false);
    });

    const { data: sub } = client.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setAccount(read(session?.user.email, session?.user.id));
      setLoading(false);
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  return { account, loading, configured: isAccountsConfigured() };
}
