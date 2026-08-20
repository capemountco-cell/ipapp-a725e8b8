import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/prop/AppShell";
import { ActivityPanel, ConflictsPanel, DistributionPanel, MetricGrid, OwnershipPanel, TrendPanel } from "@/components/prop/ProfileSections";
import { ConfidencePill, DemoBadge, EmptyState, Panel, SectionHeading, StatusPill } from "@/components/prop/primitives";
import { Button } from "@/components/ui/button";
import { useStoreSnapshot } from "@/hooks/use-store-snapshot";
import { buildProfile } from "@/services/quantify";
import { getShare } from "@/services/store";

export const Route = createFileRoute("/share/$token")({
  head: () => ({
    meta: [
      { title: "Shared IP profile — prop" },
      { name: "description", content: "Read-only shared view of a quantified IP profile researched with prop." },
      { property: "og:title", content: "Shared IP profile — prop" },
      { property: "og:description", content: "A read-only snapshot of trademark and patent records, ownership and totals." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SharePage,
});

function SharePage() {
  const { token } = Route.useParams();
  const share = useStoreSnapshot(() => getShare(token), undefined);
  const profile = share ? buildProfile(share.entityId) : undefined;

  if (!profile || !share) {
    return (
      <AppShell>
        <EmptyState
          title="Share link not available"
          body="Share links are created on the device that generated them in this demo build. Open a profile and press Share to create one."
          action={
            <Button asChild size="sm">
              <Link to="/">Go to search</Link>
            </Button>
          }
        />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="rounded-lg border border-border bg-surface/70 px-4 py-3 text-xs text-muted-foreground">
        Read-only shared view · created {new Date(share.createdAt).toLocaleString()} · no editing, saving or refreshing
      </div>

      <header className="mt-5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">{profile.entity.displayName}</h1>
            <DemoBadge />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{profile.entity.canonicalName}</p>
          <p className="num mt-1 text-xs text-muted-foreground">Last checked {new Date(profile.lastCheckedAt).toLocaleString()}</p>
        </div>
      </header>

      <div className="mt-5 space-y-4">
        <MetricGrid profile={profile} />
        <div className="grid gap-4 lg:grid-cols-2">
          <OwnershipPanel profile={profile} />
          <TrendPanel profile={profile} />
        </div>
        <DistributionPanel profile={profile} />
        <div className="grid gap-4 lg:grid-cols-2">
          <ActivityPanel profile={profile} />
          <ConflictsPanel profile={profile} />
        </div>
        <Panel>
          <SectionHeading title="Records" hint="Read-only list of every record behind these totals." />
          <ul className="divide-y divide-border">
            {profile.assets.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">{a.title}</p>
                  <p className="num text-xs text-muted-foreground">
                    {a.type} · {a.jurisdiction} · filed {a.filingDate}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusPill status={a.status} />
                  <ConfidencePill level={a.confidence} />
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </AppShell>
  );
}
