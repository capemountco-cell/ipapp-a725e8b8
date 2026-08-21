import { createFileRoute, Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { AppShell } from "@/components/prop/AppShell";
import { EmptyState, SectionHeading, SourceDisclosure } from "@/components/prop/primitives";
import { Button } from "@/components/ui/button";
import { loadProfile, useRefreshProfile, useSourceStatus } from "@/hooks/use-ip-data";
import { useSavedProfiles } from "@/hooks/use-saved-profiles";
import { useStoreSnapshot } from "@/hooks/use-store-snapshot";
import { exportProfile } from "@/services/export";
import { listJobs, listRecent } from "@/services/store";

export const Route = createFileRoute("/saved")({
  head: () => ({
    meta: [
      { title: "Saved research — prop" },
      {
        name: "description",
        content: "Saved IP profiles, in-progress research jobs and recent searches on this device.",
      },
      { property: "og:title", content: "Saved research — prop" },
      {
        property: "og:description",
        content: "Pin IP profiles, resume research jobs and re-run refreshes.",
      },
    ],
  }),
  component: SavedPage,
});

function SavedPage() {
  const { saved, source, unsave } = useSavedProfiles();
  const jobs = useStoreSnapshot(listJobs, []);
  const recent = useStoreSnapshot(listRecent, []);
  const refresh = useRefreshProfile();
  const { data: sourceStatus } = useSourceStatus();

  async function handleRefresh(entityId: string, displayName: string) {
    await refresh(entityId);
    toast.success("Re-queried the registers", {
      description: `${displayName} re-checked against USPTO.`,
    });
  }

  async function handleExport(entityId: string) {
    const profile = await loadProfile(entityId);
    if (!profile) {
      toast.error("Could not load that profile");
      return;
    }
    exportProfile(profile, profile.assets, "csv");
  }

  return (
    <AppShell>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="display text-2xl text-foreground sm:text-3xl">Saved research</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Saved here is a pointer, not a copy: each profile is re-retrieved from the registers
            when you open it, so a saved entry never goes stale.{" "}
            {source === "account"
              ? "These follow your account."
              : "These live in this browser — sign in to carry them between devices."}
          </p>
        </div>
      </div>

      {sourceStatus ? <SourceDisclosure status={sourceStatus} className="mt-4" /> : null}

      <section className="mt-6">
        <SectionHeading title="Saved profiles" />
        {saved.length === 0 ? (
          <EmptyState
            title="No saved profiles yet"
            body="Save a profile from any research result to pin it here for quick refreshes and exports."
            action={
              <Button asChild size="sm">
                <Link to="/">Start researching</Link>
              </Button>
            }
          />
        ) : (
          <ul className="space-y-3">
            {saved.map((entry) => (
              <li
                key={entry.entityId}
                className="rounded-lg border border-border bg-card p-4 shadow-panel"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <Link
                      to="/profile/$entityId"
                      params={{ entityId: entry.entityId }}
                      className="text-sm font-semibold text-foreground underline-offset-4 hover:text-primary hover:underline"
                    >
                      {entry.displayName}
                    </Link>
                    <p className="num mt-1 text-xs text-muted-foreground">
                      {entry.assetCount} records · saved{" "}
                      {new Date(entry.savedAt).toLocaleDateString()} · last verified{" "}
                      {new Date(entry.lastCheckedAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void handleRefresh(entry.entityId, entry.displayName)}
                    >
                      Refresh
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void handleExport(entry.entityId)}
                    >
                      Export CSV
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        void unsave(entry.entityId);
                        toast("Removed from saved profiles");
                      }}
                    >
                      Remove
                    </Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="mt-8 grid gap-6 sm:grid-cols-2">
        <section>
          <SectionHeading title="Research jobs" hint="Leave and resume any job." />
          {jobs.length === 0 ? (
            <p className="text-sm text-muted-foreground">No research jobs on this device yet.</p>
          ) : (
            <ul className="space-y-2">
              {jobs.map((job) => (
                <li key={job.id}>
                  <Link
                    to="/research/$researchId"
                    params={{ researchId: job.id }}
                    className="flex items-center justify-between rounded-md border border-border bg-card px-3 py-2 text-sm transition-colors hover:border-border-strong"
                  >
                    <span className="truncate text-foreground">{job.query}</span>
                    <span className="num shrink-0 pl-3 text-[11px] text-muted-foreground">
                      {new Date(job.createdAt).toLocaleDateString()}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <SectionHeading title="Recent searches" />
          {recent.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing yet.</p>
          ) : (
            <ul className="space-y-2">
              {recent.map((entry) => (
                <li key={`${entry.entityId}-${entry.at}`}>
                  <Link
                    to="/profile/$entityId"
                    params={{ entityId: entry.entityId }}
                    className="flex items-center justify-between rounded-md border border-border bg-card px-3 py-2 text-sm transition-colors hover:border-border-strong"
                  >
                    <span className="truncate text-foreground">{entry.query}</span>
                    <span className="num shrink-0 pl-3 text-[11px] text-muted-foreground">
                      {entry.at.slice(0, 10)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </AppShell>
  );
}
