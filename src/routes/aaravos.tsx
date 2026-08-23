/**
 * The operator panel.
 *
 * NOT LINKED FROM ANYWHERE, and that is not the security. The path is known to
 * whoever needs it and would be known to anyone who read a bundle; what keeps
 * this shut is that every handler behind it checks a sealed session, and that
 * the session can only be sealed by a password and PIN the server compares in
 * constant time against values only the deployment holds. Obscurity is the
 * reason it is not in the nav, not the reason it is safe.
 *
 * `noindex` because a panel that turns up in a search result is one more person
 * finding the door, for no benefit to anybody.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/prop/AppShell";
import { Panel, SectionHeading } from "@/components/prop/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  adminSignIn,
  adminSignOut,
  getAdminStatus,
  getSiteSettings,
  setSiteSetting,
  type AdminStatus,
} from "@/services/admin/admin";
import { SETTING_KEYS, SETTING_SPEC, type SettingKey } from "@/services/admin/settings";

export const Route = createFileRoute("/aaravos")({
  head: () => ({
    meta: [{ title: "prop" }, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: AdminPage,
});

function AdminPage() {
  const { data: status, isPending } = useQuery<AdminStatus>({
    queryKey: ["admin-status"],
    queryFn: () => getAdminStatus(),
    staleTime: 0,
    retry: false,
  });

  if (isPending) {
    return (
      <AppShell>
        <p className="text-sm text-muted-foreground" role="status">
          Checking…
        </p>
      </AppShell>
    );
  }

  /*
    A deployment with no credential says so instead of showing a form that
    cannot succeed — the same three-state honesty the account menu uses for
    "accounts are not configured here".
  */
  if (!status?.configured) {
    return (
      <AppShell>
        <SectionHeading title="Not configured" />
        <Panel>
          <p className="text-sm leading-relaxed text-muted-foreground">
            This deployment has no operator credential, so there is nothing to sign in to. Set{" "}
            <code className="text-foreground">PROP_ADMIN_PASSWORD</code> and{" "}
            <code className="text-foreground">PROP_ADMIN_PIN</code> as server secrets, then publish.
            Neither is prefixed <code className="text-foreground">VITE_</code>, so neither reaches
            the browser.
          </p>
        </Panel>
      </AppShell>
    );
  }

  return status.signedIn ? <SettingsPanel writable={status.writable} /> : <SignIn />;
}

function SignIn() {
  const queryClient = useQueryClient();
  const [password, setPassword] = useState("");
  const [pin, setPin] = useState("");

  const signIn = useMutation({
    mutationFn: () => adminSignIn({ data: { password, pin } }),
    onSuccess: (result) => {
      if (result === "ok") {
        setPassword("");
        setPin("");
        void queryClient.invalidateQueries({ queryKey: ["admin-status"] });
        return;
      }
      /*
        One message for a wrong password and a wrong PIN alike. Saying which
        half was right halves the work of guessing the pair.
      */
      toast.error(
        result === "not-configured" ? "No operator credential is set" : "That did not match",
      );
    },
    onError: () => toast.error("Could not reach the server"),
  });

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!password || !pin || signIn.isPending) return;
    signIn.mutate();
  }

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-sm">
        <h1 className="display text-2xl text-foreground">prop</h1>
        <p className="mt-1 text-sm text-muted-foreground">Operator settings.</p>

        <Panel className="mt-5">
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="admin-password" className="text-sm font-medium text-foreground">
                Password
              </label>
              <Input
                id="admin-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                autoFocus
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="admin-pin" className="text-sm font-medium text-foreground">
                PIN
              </label>
              {/*
                `inputMode` rather than `type="number"`: a number input strips a
                leading zero and offers spinner arrows on a PIN, and both are
                wrong. `one-time-code` keeps a password manager from filing this
                as a second password for the same site.
              */}
              <Input
                id="admin-pin"
                type="password"
                inputMode="numeric"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                autoComplete="one-time-code"
              />
            </div>

            <Button type="submit" className="w-full" disabled={signIn.isPending}>
              {signIn.isPending ? "Checking…" : "Unlock"}
            </Button>
          </form>
        </Panel>
      </div>
    </AppShell>
  );
}

function SettingsPanel({ writable }: { writable: boolean }) {
  const queryClient = useQueryClient();
  const { data: settings } = useQuery({
    queryKey: ["site-settings"],
    queryFn: () => getSiteSettings(),
    staleTime: 0,
  });

  const save = useMutation({
    mutationFn: (input: { key: SettingKey; value: boolean }) => setSiteSetting({ data: input }),
    onSuccess: (result, input) => {
      if (result === "ok") {
        void queryClient.invalidateQueries({ queryKey: ["site-settings"] });
        toast.success(`${SETTING_SPEC[input.key].label} ${input.value ? "on" : "off"}`);
        return;
      }
      /*
        Each failure says which it was. "Could not save" over a missing
        service-role key would send an operator hunting a bug that is a
        configuration gap — the same distinction `describeUnreadable` draws for
        the vision chain.
      */
      toast.error(
        result === "denied"
          ? "That session is no longer signed in"
          : result === "not-configured"
            ? "No service-role key is set, so settings are read-only"
            : "Could not save that",
      );
      if (result === "denied") void queryClient.invalidateQueries({ queryKey: ["admin-status"] });
    },
    onError: () => toast.error("Could not reach the server"),
  });

  const signOut = useMutation({
    mutationFn: () => adminSignOut(),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["admin-status"] }),
  });

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-2xl">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="display text-2xl text-foreground">Operator settings</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              These apply to everyone, not to this browser.
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={() => signOut.mutate()}>
            Sign out
          </Button>
        </div>

        {/*
          Stated once, at the top, rather than as a failure on the first toggle
          somebody tries. A panel whose controls all silently do nothing is the
          worst version of this.
        */}
        {!writable ? (
          <div className="mt-4 rounded-lg border border-warning/60 bg-warning/22 p-3 text-xs leading-relaxed text-warning-foreground">
            {/*
              The variable is NOT named here on purpose. `server-only.test.ts`
              refuses any mention of that credential in client-reachable code —
              rightly, because a component that names it is one edit away from a
              component that holds it. The exact spelling lives in
              `.env.example` and the README, which is where an operator setting
              this up is looking anyway.
            */}
            No write credential is configured, so these are read-only. The Supabase secret key goes
            in as a server secret — see <code>.env.example</code> — and then publish. Settings are
            written with it because the table grants write access to nobody: a publishable key that
            could change what the site says about its own coverage would undo the point of saying
            it.
          </div>
        ) : null}

        <ul className="mt-5 space-y-3">
          {SETTING_KEYS.map((key) => {
            const spec = SETTING_SPEC[key];
            const value = settings?.[key] ?? spec.default;
            return (
              <li key={key}>
                <Panel>
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground">{spec.label}</p>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        {spec.detail}
                      </p>
                    </div>
                    <Switch
                      checked={value}
                      disabled={!writable || save.isPending}
                      aria-label={spec.label}
                      onCheckedChange={(next) => save.mutate({ key, value: next })}
                    />
                  </div>
                </Panel>
              </li>
            );
          })}
        </ul>
      </div>
    </AppShell>
  );
}
