import { createFileRoute, Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { AppShell } from "@/components/prop/AppShell";
import { DemoBadge, EmptyState, SectionHeading } from "@/components/prop/primitives";
import { Button } from "@/components/ui/button";
import { useStoreSnapshot } from "@/hooks/use-store-snapshot";
import { buildProfile } from "@/services/quantify";
import { exportProfile } from "@/services/export";
import { listJobs, listRecent, listSaved, markRefreshed, unsaveProfile } from "@/services/store";

export const Route = createFileRoute("/saved")({
  head: () => ({
    meta: [
      { title: "Saved research — prop" },
      { name: "description", content: "Saved IP profiles, in-progress research jobs and recent searches on this device." },
      { property: "og:title", content: "Saved research — prop" },
      { property: "og:description", content: "Pin IP profiles, resume research jobs and re-run refreshes." },
    ],
  }),
  component: SavedPage,
});

function SavedPage() {
  const saved = useStoreSnapshot(listSaved, []);
  const jobs = useStoreSnapshot(listJobs, []);
  const recent = useStoreSnapshot(listRecent, []);

  return (
    <AppShell>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">Saved research</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Stored locally on this device in the demo build. A database can back this without UI changes.
          </p>
        </div>
        <DemoBadge />
      </div>

      <div className="mt-6">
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
            {saved.map((s) => (
              <li key={s.entityId} className="rounded-lg border border-border bg-card p-4 shadow-panel">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link
                      to="/profile/$entityId"
                      params={{ entityId: s.entityId }}
                      className="text-sm font-semibold text-foreground underline-offset-4 hover:text-primary hover:underline"
                    >
                      {s.displayName}
                    </Link>
                    <p className="num mt-1 text-xs text-muted-foreground">
                      {s.assetCount} records · saved {new Date(s.savedAt).toLocaleDateString()} · last checked{" "}
                      {new Date(s.lastCheckedAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        markRefreshed(s.entityId);
                        toast.success("Refresh simulated", { description: `${s.displayName} re-checked against demo adapters.` });
                      }}
                    >
                      Refresh
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const profile = buildProfile(s.entityId);
                        if (!profile) return;
                        exportProfile(profile, profile.assets, "csv");
                      }}
                    >
                      Export
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        unsaveProfile(s.entityId);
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
      </div>

      <div className="mt-8 grid gap-6 sm:grid-cols-2">
        <div>
          <SectionHeading title="Research jobs" hint="Leave and resume any job." />
          {jobs.length === 0 ? (
            <p className="text-sm text-muted-foreground">No research jobs on this device yet.</p>
          ) : (
            <ul className="space-y-2">
              {jobs.map((j) => (
                <li key={j.id}>
                  <Link
                    to="/research/$researchId"
                    params={{ researchId: j.id }}
                    className="flex items-center justify-between rounded-md border border-border bg-card px-3 py-2 text-sm transition-colors hover:border-border-strong"
                  >
                    <span className="truncate text-foreground">{j.query}</span>
                    <span className="num shrink-0 pl-3 text-[11px] text-muted-foreground">
                      {new Date(j.createdAt).toLocaleDateString()}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <SectionHeading title="Recent searches" />
          {recent.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing yet.</p>
          ) : (
            <ul className="space-y-2">
              {recent.map((r) => (
                <li key={`${r.entityId}-${r.at}`}>
                  <Link
                    to="/profile/$entityId"
                    params={{ entityId: r.entityId }}
                    className="flex items-center justify-between rounded-md border border-border bg-card px-3 py-2 text-sm transition-colors hover:border-border-strong"
                  >
                    <span className="truncate text-foreground">{r.query}</span>
                    <span className="num shrink-0 pl-3 text-[11px] text-muted-foreground">{r.at.slice(0, 10)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </AppShell>
  );
}
