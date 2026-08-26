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
    UNREACHABLE IS NOT UNCLAIMED, and this is the one screen where confusing
    them does real damage: rendering an unreachable database as "nobody has
    claimed this" invites a stranger to take a panel that already has an owner.
    § Live sources rule 6, arriving at the front door.

    It also says nothing about which setting is missing — § What a reader is
    never told — because there is nothing an operator can DO about it from here
    beyond try again, and the panel's own diagnostics live behind the lock.
  */
  if (!status?.reachable) {
    return (
      <AppShell>
        <SectionHeading title="Not available" />
        <Panel>
          <p className="text-pretty text-sm leading-relaxed text-muted-foreground">
            This panel could not be reached just now, so prop cannot tell whether it has an operator
            — a gap rather than an answer. Reloading may be enough.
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
          <OperatorLock claimed={status.claimed} claimedAt={status.claimedAt} />
        </div>
      )}
    </AppShell>
  );
}
