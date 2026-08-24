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
 *
 * The route is the three states and nothing else: not configured, locked, or
 * open. `OperatorLock` and `OperatorPanel` hold the screens, because this file
 * had grown a sign-in form, a settings list and their two mutations, and the
 * panel it now shows is several times either.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppShell } from "@/components/prop/AppShell";
import { OperatorLock } from "@/components/prop/OperatorLock";
import { OperatorPanel } from "@/components/prop/OperatorPanel";
import { Panel, SectionHeading } from "@/components/prop/primitives";
import { adminSignOut, getAdminStatus, type AdminStatus } from "@/services/admin/admin";

export const Route = createFileRoute("/aaravos")({
  head: () => ({
    meta: [{ title: "prop" }, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: AdminPage,
});

function AdminPage() {
  const queryClient = useQueryClient();
  const { data: status, isPending } = useQuery<AdminStatus>({
    queryKey: ["admin-status"],
    queryFn: () => getAdminStatus(),
    staleTime: 0,
    retry: false,
  });

  const signOut = useMutation({
    mutationFn: () => adminSignOut(),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["admin-status"] }),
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

  return (
    <AppShell>
      {status.signedIn ? (
        <OperatorPanel writable={status.writable} onSignOut={() => signOut.mutate()} />
      ) : (
        /*
          `min-h` rather than a plain block: the PIN pad pushes itself to the
          bottom of the screen with `flex-1`, and a container that only wraps
          its content gives it nothing to push against.
        */
        <div className="flex min-h-[calc(100svh-14rem)] flex-col">
          <OperatorLock />
        </div>
      )}
    </AppShell>
  );
}
