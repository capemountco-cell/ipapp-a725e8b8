import { createFileRoute, Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { AppShell } from "@/components/prop/AppShell";
import { AssetCollection } from "@/components/prop/AssetCollection";
import {
  ActivityPanel,
  ConflictsPanel,
  DistributionPanel,
  MetricGrid,
  OwnershipPanel,
  TrendPanel,
} from "@/components/prop/ProfileSections";
import { BackLink, DemoBadge, EmptyState, Panel, SectionHeading } from "@/components/prop/primitives";
import { Button } from "@/components/ui/button";
import type { AssetFilters } from "@/domain/types";
import { emptyFilters } from "@/domain/types";
import { useStoreSnapshot } from "@/hooks/use-store-snapshot";
import { exportProfile } from "@/services/export";
import { applyFilters, buildProfile } from "@/services/quantify";
import { createShare, isSaved, listShares, markRefreshed, pushRecent, saveProfile, unsaveProfile } from "@/services/store";

type Tab = "overview" | "assets";

type ProfileSearch = { [K in keyof AssetFilters]?: AssetFilters[K] | undefined } & {
  tab?: Tab | undefined;
};

export const Route = createFileRoute("/profile/$entityId")({
  validateSearch: (search: Record<string, unknown>): ProfileSearch => {
    const str = (v: unknown) => (v === undefined || v === null || v === "" ? undefined : String(v));
    return {
      tab: search["tab"] === "assets" ? "assets" : "overview",
      q: str(search["q"]),
      type: str(search["type"]) as AssetFilters["type"] | undefined,
      status: str(search["status"]) as AssetFilters["status"] | undefined,
      ownerId: str(search["ownerId"]),
      jurisdiction: str(search["jurisdiction"]),
      filingYear: str(search["filingYear"]),
      niceClass: str(search["niceClass"]),
      assignmentHistory: str(search["assignmentHistory"]) as AssetFilters["assignmentHistory"] | undefined,
      confidence: str(search["confidence"]) as AssetFilters["confidence"] | undefined,
    };
  },
  head: () => ({
    meta: [
      { title: "IP profile — prop" },
      { name: "description", content: "Quantified IP profile: assets, ownership, assignments, jurisdictions, status and unresolved conflicts." },
      { property: "og:title", content: "IP profile — prop" },
      { property: "og:description", content: "A normalized, quantified intellectual-property profile with clickable supporting evidence." },
    ],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const { entityId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();

  const profile = buildProfile(entityId);
  const saved = useStoreSnapshot(() => (profile ? isSaved(entityId) : false), false);
  const shares = useStoreSnapshot(listShares, []);
  const shareLink = shares.find((s) => s.entityId === entityId);

  if (!profile) {
    return (
      <AppShell>
        <EmptyState
          title="Entity not found"
          body="This demo build covers OpenAI, Nike and Zune. Run a search to pick a resolved entity."
          action={
            <Button asChild size="sm">
              <Link to="/">Back to search</Link>
            </Button>
          }
        />
      </AppShell>
    );
  }

  const p = profile;
  const tab: Tab = search.tab ?? "overview";
  const filters: AssetFilters = {
    q: search.q ?? "",
    type: search.type ?? "all",
    status: search.status ?? "all",
    ownerId: search.ownerId ?? "all",
    jurisdiction: search.jurisdiction ?? "all",
    filingYear: search.filingYear ?? "all",
    niceClass: search.niceClass ?? "all",
    assignmentHistory: search.assignmentHistory ?? "all",
    confidence: search.confidence ?? "all",
  };
  const filtered = applyFilters(profile.assets, filters);

  const patch = (next: Partial<AssetFilters & { tab: Tab }>) =>
    void navigate({ to: ".", params: { entityId }, search: (prev) => ({ ...prev, ...next }) });

  const drill = (filter: Partial<AssetFilters>) => patch({ ...emptyFilters, ...filter, tab: "assets" });

  function handleSave() {
    if (saved) {
      unsaveProfile(entityId);
      toast("Removed from saved profiles");
      return;
    }
    saveProfile({
      entityId,
      displayName: p.entity.displayName,
      savedAt: new Date().toISOString(),
      lastCheckedAt: p.lastCheckedAt,
      assetCount: p.assets.length,
    });
    toast.success("Profile saved to this device");
  }

  function handleRefresh() {
    const at = new Date().toISOString();
    markRefreshed(entityId, at);
    pushRecent({ query: p.entity.displayName, entityId, at });
    toast.success("Refresh simulated", {
      description: "Demo adapters re-ran and returned the same seeded record set.",
    });
  }

  function handleShare() {
    const link = createShare(entityId);
    const url = `${typeof window !== "undefined" ? window.location.origin : ""}/share/${link.token}`;
    if (typeof navigator !== "undefined" && navigator.clipboard) void navigator.clipboard.writeText(url);
    toast.success("Read-only share link ready", { description: url });
  }

  return (
    <AppShell>
      <BackLink to="/" label="New search" />

      <header className="mt-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">{profile.entity.displayName}</h1>
              <DemoBadge />
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Canonical / legal name: <span className="text-foreground">{profile.entity.canonicalName}</span>
            </p>
            {profile.entity.aliases.length ? (
              <p className="mt-1 text-xs text-muted-foreground">
                Aliases: {profile.entity.aliases.map((a) => `${a.value} (${a.kind})`).join(" · ")}
              </p>
            ) : null}
            <p className="num mt-1 text-xs text-muted-foreground">
              Last checked {new Date(profile.lastCheckedAt).toLocaleString()}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant={saved ? "secondary" : "default"} onClick={handleSave}>
              {saved ? "Saved" : "Save profile"}
            </Button>
            <Button size="sm" variant="outline" onClick={handleRefresh}>
              Refresh
            </Button>
            <Button size="sm" variant="outline" onClick={handleShare}>
              Share
            </Button>
            <Button size="sm" variant="outline" onClick={() => exportProfile(profile, filtered, "csv")}>
              Export CSV
            </Button>
            <Button size="sm" variant="ghost" onClick={() => exportProfile(profile, filtered, "json")}>
              Export JSON
            </Button>
          </div>
        </div>
        {shareLink ? (
          <p className="mt-2 text-xs text-muted-foreground">
            Read-only view:{" "}
            <Link to="/share/$token" params={{ token: shareLink.token }} className="text-primary hover:underline">
              /share/{shareLink.token}
            </Link>
          </p>
        ) : null}
      </header>

      <nav className="mt-5 flex gap-1 border-b border-border" aria-label="Profile sections">
        {(["overview", "assets"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => patch({ tab: t })}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium capitalize transition-colors ${
              tab === t
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {t === "assets" ? `Asset explorer (${profile.assets.length})` : "Overview"}
          </button>
        ))}
      </nav>

      {tab === "overview" ? (
        <div className="mt-5 space-y-4">
          <SectionHeading
            title="Quantified overview"
            hint="Every count is calculated from the same record set — tap a count to drill into the matching records."
          />
          <MetricGrid profile={profile} onDrill={drill} />
          <div className="grid gap-4 lg:grid-cols-2">
            <OwnershipPanel profile={profile} />
            <TrendPanel profile={profile} />
          </div>
          <DistributionPanel
            profile={profile}
            onPickType={(key) => drill({ type: key as AssetFilters["type"] })}
            onPickJurisdiction={(key) => drill({ jurisdiction: key })}
          />
          <div className="grid gap-4 lg:grid-cols-2">
            <ActivityPanel profile={profile} />
            <ConflictsPanel profile={profile} />
          </div>
          <Panel>
            <SectionHeading title="Sources" hint="Each record links back to the register it was retrieved from." />
            <ul className="space-y-1.5">
              {profile.sources.map((s) => (
                <li key={s.id} className="text-xs text-muted-foreground">
                  <a href={s.url} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                    {s.register}
                  </a>{" "}
                  — {s.label} · retrieved {new Date(s.retrievedAt).toLocaleDateString()} · demo record
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      ) : (
        <div className="mt-5">
          <AssetCollection
            assets={profile.assets}
            filtered={filtered}
            filters={filters}
            owners={profile.owners}
            onChange={(next) => patch(next)}
            onReset={() => patch({ ...emptyFilters })}
          />
        </div>
      )}
    </AppShell>
  );
}
