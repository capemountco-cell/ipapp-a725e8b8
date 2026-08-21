import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/prop/AppShell";
import {
  ActivityPanel,
  ConflictsPanel,
  CoveragePanel,
  DistributionPanel,
  MetricGrid,
  OwnershipPanel,
  SourcesPanel,
  TrendPanel,
} from "@/components/prop/ProfileSections";
import {
  ConfidencePill,
  SourceBadge,
  EmptyState,
  LoadingState,
  Panel,
  ResearchDisclaimer,
  SectionHeading,
  StatusPill,
  Wordmark,
} from "@/components/prop/primitives";
import { Button } from "@/components/ui/button";
import { useProfile } from "@/hooks/use-ip-data";
import { useStoreSnapshot } from "@/hooks/use-store-snapshot";
import { getShare } from "@/services/store";

export const Route = createFileRoute("/share/$token")({
  head: () => ({
    meta: [
      { title: "Shared IP profile — prop" },
      {
        name: "description",
        content: "Read-only shared view of a quantified IP profile researched with prop.",
      },
      { property: "og:title", content: "Shared IP profile — prop" },
      {
        property: "og:description",
        content: "A read-only snapshot of trademark and patent records, ownership and totals.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SharePage,
});

function SharePage() {
  const { token } = Route.useParams();
  const share = useStoreSnapshot(() => getShare(token), undefined);
  const { data: profile, isPending } = useProfile(share?.entityId ?? "");

  if (!share) {
    return (
      <AppShell>
        <EmptyState
          title="Share link not available on this device"
          body="A share token is stored in the browser that created it — prop has no server-side share store yet — so a link only resolves on the device that generated it. Open a profile and press Share to create one here."
          action={
            <Button asChild size="sm">
              <Link to="/">Go to search</Link>
            </Button>
          }
        />
      </AppShell>
    );
  }

  if (isPending) {
    return (
      <AppShell>
        <LoadingState label="Loading the shared profile…" />
      </AppShell>
    );
  }

  if (!profile) {
    return (
      <AppShell>
        <EmptyState
          title="Shared profile not found"
          body="No records could be retrieved for the entity behind this share token."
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
      <div className="rounded-lg border border-border bg-surface/70 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
        <span className="font-medium text-foreground">Read-only shared view</span> · created{" "}
        {new Date(share.createdAt).toLocaleString()} · no editing, saving or refreshing.
        <br />
        The token is stored in the browser that generated it, so this link resolves on that device
        only. Sharing across devices needs a server-side share record, which is not built yet.
      </div>

      <header className="mt-5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              {profile.entity.displayName}
            </h1>
            <SourceBadge provenance={profile.provenance} />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{profile.entity.canonicalName}</p>
          <p className="num mt-1 text-xs text-muted-foreground">
            Last verified {new Date(profile.lastCheckedAt).toLocaleString()}
          </p>
        </div>
        <p className="text-xs text-muted-foreground">
          Researched with <Wordmark className="text-xs" />
        </p>
      </header>

      <ResearchDisclaimer
        provenance={profile.provenance}
        className="mt-3 max-w-3xl border-t border-border pt-3"
      />

      <div className="mt-5 space-y-4">
        <MetricGrid profile={profile} />
        <CoveragePanel profile={profile} />
        <div className="grid gap-4 lg:grid-cols-2">
          <OwnershipPanel profile={profile} />
          <TrendPanel profile={profile} />
        </div>
        <DistributionPanel profile={profile} />
        <div className="grid gap-4 lg:grid-cols-2">
          <ActivityPanel profile={profile} />
          <ConflictsPanel profile={profile} />
        </div>
        <SourcesPanel profile={profile} />

        <Panel>
          <SectionHeading
            title={`Records (${profile.assets.length})`}
            hint="Read-only list of every canonical record behind these totals."
          />
          <ul className="divide-y divide-border">
            {profile.assets.map((asset) => (
              <li
                key={asset.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">{asset.title}</p>
                  <p className="num text-xs text-muted-foreground">
                    {asset.type} · {asset.jurisdiction} · filed {asset.filingDate ?? "—"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill status={asset.status} />
                  <ConfidencePill level={asset.confidence} />
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </AppShell>
  );
}
