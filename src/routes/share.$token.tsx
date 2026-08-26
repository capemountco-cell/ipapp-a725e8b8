import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/prop/AppShell";
import {
  ActivityPanel,
  ConflictsPanel,
  CoverageLimitsPanel,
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
import {
  CONFIDENCE_BASELINE,
  assetSubtitle,
  isNotableConfidence,
} from "@/components/prop/asset-view";
import { Button } from "@/components/ui/button";
import { useProfile } from "@/hooks/use-ip-data";
import { useStoreSnapshot } from "@/hooks/use-store-snapshot";
import { getShare } from "@/services/store";

export const Route = createFileRoute("/share/$token")({
  head: () => ({
    meta: [
      { title: "Shared IP profile — Bird" },
      {
        name: "description",
        content: "Read-only shared view of a quantified IP profile researched with Bird.",
      },
      { property: "og:title", content: "Shared IP profile — Bird" },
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
          body="This is an old share link. Tokens in this form were stored in the browser that created them, so they only ever resolved on that device. Sharing now hands out a short prop.link-style address that works anywhere — open a profile and press Share for one."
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
        This is an old, device-local share link: the token lives in the browser that generated it,
        so it resolves here and nowhere else. Press Share on a profile for a short link that works
        on any device.
      </div>

      <header className="mt-5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="display text-2xl text-foreground sm:text-3xl">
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
        {/* Same order as the owner's view — see the note in profile.$entityId.tsx. */}
        <MetricGrid profile={profile} />
        <CoverageLimitsPanel profile={profile} />
        <DistributionPanel profile={profile} />
        <ConflictsPanel profile={profile} />
        <OwnershipPanel profile={profile} />
        <TrendPanel profile={profile} />
        <ActivityPanel profile={profile} />
        <CoveragePanel profile={profile} />
        <SourcesPanel profile={profile} />

        <Panel>
          <SectionHeading
            title={`Records (${profile.assets.length})`}
            hint={`Read-only list of every canonical record behind these totals. ${CONFIDENCE_BASELINE}`}
          />
          {/*
            Stacked, not a two-column row. `flex-1` + `min-w-0` on the text let
            it shrink to nothing while the chips refused to, so a mark name
            broke one word per line and the status chip rendered on top of it.
            Giving the text its own full-width row removes the competition
            entirely rather than tuning the ratio.
          */}
          <ul className="divide-y divide-border">
            {profile.assets.map((asset) => (
              <li key={asset.id} className="py-2.5">
                <p className="text-sm font-medium text-foreground">{asset.title}</p>
                <p className="num mt-0.5 text-xs text-muted-foreground">{assetSubtitle(asset)}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <StatusPill status={asset.status} />
                  {/*
                    Only when it departs from the norm. Every record in a
                    typical portfolio carries the same medium confidence, and 53
                    identical chips are what crushed the names in the first
                    place. The baseline is stated once, on the panel.
                  */}
                  {isNotableConfidence(asset.confidence) ? (
                    <ConfidencePill level={asset.confidence} />
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </AppShell>
  );
}
