import { createFileRoute, Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { AppShell } from "@/components/prop/AppShell";
import { ShareButton } from "@/components/prop/ShareButton";
import { AssetCollection } from "@/components/prop/AssetCollection";
import { PortfolioReadingPanel } from "@/components/prop/PortfolioReading";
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
  BackLink,
  Chip,
  SourceBadge,
  EmptyState,
  LoadingState,
  ResearchDisclaimer,
  SegmentedControl,
} from "@/components/prop/primitives";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { AssetFilters, AssetSortKey } from "@/domain/types";
import { emptyFilters } from "@/domain/types";
import { useProfile, useRefreshProfile } from "@/hooks/use-ip-data";
import { useSavedProfiles } from "@/hooks/use-saved-profiles";
import { useStoreSnapshot } from "@/hooks/use-store-snapshot";
import { canonicalAdds, exactTime, relativeTime, visibleAliases } from "@/services/display";
import { exportProfile } from "@/services/export";
import { applyFilters, sortAssets } from "@/services/quantify";
import { pushRecent } from "@/services/store";

type Tab = "overview" | "assets";

type ProfileSearch = { [K in keyof AssetFilters]?: AssetFilters[K] | undefined } & {
  tab?: Tab | undefined;
  sort?: AssetSortKey | undefined;
};

export const Route = createFileRoute("/profile/$entityId")({
  validateSearch: (search: Record<string, unknown>): ProfileSearch => {
    const str = (v: unknown) => (v === undefined || v === null || v === "" ? undefined : String(v));
    return {
      tab: search["tab"] === "assets" ? "assets" : "overview",
      sort: str(search["sort"]) as AssetSortKey | undefined,
      q: str(search["q"]),
      type: str(search["type"]) as AssetFilters["type"] | undefined,
      status: str(search["status"]) as AssetFilters["status"] | undefined,
      ownerId: str(search["ownerId"]),
      jurisdiction: str(search["jurisdiction"]),
      filingYear: str(search["filingYear"]),
      classification: str(search["classification"]),
      assignmentHistory: str(search["assignmentHistory"]) as
        AssetFilters["assignmentHistory"] | undefined,
      confidence: str(search["confidence"]) as AssetFilters["confidence"] | undefined,
      conflicts: str(search["conflicts"]) as AssetFilters["conflicts"] | undefined,
    };
  },
  head: () => ({
    meta: [
      { title: "IP profile — Bird" },
      {
        name: "description",
        content:
          "Quantified IP profile: assets, ownership, assignments, jurisdictions, status and unresolved conflicts, with every count traceable to its records.",
      },
      { property: "og:title", content: "IP profile — Bird" },
      {
        property: "og:description",
        content:
          "A normalized, quantified intellectual-property profile with clickable supporting evidence.",
      },
    ],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const { entityId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();

  const { data: profile, isPending, isError } = useProfile(entityId);
  const refresh = useRefreshProfile();

  const { isSaved: isProfileSaved, save, unsave, source } = useSavedProfiles();
  const saved = isProfileSaved(entityId);

  const tab: Tab = search.tab ?? "overview";
  const sort: AssetSortKey = search.sort ?? "filed-desc";
  const filters: AssetFilters = {
    q: search.q ?? "",
    type: search.type ?? "all",
    status: search.status ?? "all",
    ownerId: search.ownerId ?? "all",
    jurisdiction: search.jurisdiction ?? "all",
    filingYear: search.filingYear ?? "all",
    classification: search.classification ?? "all",
    assignmentHistory: search.assignmentHistory ?? "all",
    confidence: search.confidence ?? "all",
    conflicts: search.conflicts ?? "all",
  };

  const patch = (next: Partial<AssetFilters & { tab: Tab; sort: AssetSortKey }>) =>
    void navigate({ to: ".", params: { entityId }, search: (prev) => ({ ...prev, ...next }) });

  const drill = (filter: Partial<AssetFilters>) =>
    patch({ ...emptyFilters, ...filter, tab: "assets" });

  if (isPending) {
    return (
      <AppShell>
        <LoadingState label="Assembling the quantified profile from the retrieved records…" />
      </AppShell>
    );
  }

  if (isError || !profile) {
    return (
      <AppShell>
        <EmptyState
          title="No records retrieved for this entity"
          body="A profile is rebuilt from the registers on every visit — nothing is stored — so a link from an earlier session resolves only while the registers still answer for that owner. Run a search and pick a candidate."
          action={
            <Button asChild size="sm">
              <Link to="/">Back to search</Link>
            </Button>
          }
        />
      </AppShell>
    );
  }

  const visible = sortAssets(applyFilters(profile.assets, filters), sort);

  /*
    One instant for the whole render. Safe to read the clock here: `profile` is
    a client query, so this branch is never reached during SSR — the loading
    state above is what the server renders.
  */
  const now = new Date();
  const aliases = visibleAliases(profile.entity.displayName, profile.entity.aliases);

  function handleSave() {
    if (saved) {
      void unsave(entityId);
      toast("Removed from saved profiles");
      return;
    }
    void save({
      entityId,
      displayName: profile!.entity.displayName,
      savedAt: new Date().toISOString(),
      lastCheckedAt: profile!.lastCheckedAt,
      assetCount: profile!.assets.length,
    });
    // Says where it actually went. "Saved to this device" was a lie once
    // accounts existed, and the difference is the whole point of signing in.
    toast.success(
      source === "account" ? "Saved to your account" : "Saved to this browser",
      source === "account"
        ? undefined
        : { description: "Sign in to carry saved research between devices." },
    );
  }

  async function handleRefresh() {
    await refresh(entityId);
    /*
      The entity's own name as the query. `pushRecent` restores whatever was
      actually typed to find it — a re-query changes nothing about how the
      entity was reached, and losing "searched Media Temple" is losing the one
      thing that tells this row apart from the other Media Temple on the
      register.
    */
    pushRecent({
      query: profile!.entity.displayName,
      displayName: profile!.entity.displayName,
      entityId,
      at: new Date().toISOString(),
    });
    toast.success("Re-queried the registers", {
      description: `${profile!.entity.displayName} re-checked against USPTO. Every total below reflects what the registers returned just now.`,
    });
  }

  return (
    <AppShell>
      <div className="print-hidden">
        <BackLink to="/" label="New search" />
      </div>

      <header className="mt-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          {/*
            `basis-full` on small screens, not just `flex-1`: a flex item that
            is allowed to shrink to zero will do exactly that rather than force
            the sibling to wrap, which crushed the entity name to one word per
            line next to the action buttons.
          */}
          <div className="min-w-0 flex-1 basis-full sm:basis-72">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="display text-2xl text-foreground sm:text-3xl">
                {profile.entity.displayName}
              </h1>
              <SourceBadge provenance={profile.provenance} />
            </div>

            {/*
              The header used to print the name twice — the title, then
              "Canonical / legal name: <the same string>" underneath it. That
              line carries information only when the canonical name DIFFERS,
              compared on the normalized owner key so a casing or punctuation
              respelling does not resurrect it.

              What it was really carrying alongside — the jurisdiction, and the
              aliases below it — survives as chips, which is what the rest of
              this app already uses for short facts about a subject.
            */}
            {canonicalAdds(profile.entity.displayName, profile.entity.canonicalName) ? (
              <p className="mt-1.5 text-sm text-muted-foreground">
                Recorded as <span className="text-foreground">{profile.entity.canonicalName}</span>
              </p>
            ) : null}

            {profile.entity.jurisdictionOfFormation || aliases.values.length ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {profile.entity.jurisdictionOfFormation ? (
                  <Chip>{profile.entity.jurisdictionOfFormation}</Chip>
                ) : null}
                {aliases.values.map((value) => (
                  <Chip key={value}>
                    {/*
                      The tag is printed only where it says something. Every
                      register name is a legal one, so "(legal) · (legal)" on
                      two spellings of one company distinguished nothing; a
                      FORMER name is worth marking.
                    */}
                    {aliases.sharedKind === "former" ? "Formerly " : "Also "}“{value}”
                  </Chip>
                ))}
              </div>
            ) : null}

            {/*
              "Last verified 8/22/2026, 9:05:58 PM" claimed a precision no
              verification has. How STALE it is, is the figure a reader wants;
              the exact stamp stays on the title for anyone who needs it.
            */}
            <p className="num mt-2 text-xs text-muted-foreground">
              <span title={exactTime(profile.lastCheckedAt)}>
                Verified {relativeTime(profile.lastCheckedAt, now)}
              </span>
            </p>
          </div>

          {/*
            FOUR CONTROLS, AND THE COMMENT ABOVE THEM SAID THREE FOR MONTHS.

            Two comments used to stand here — "Three controls, not six", then
            "THREE CONTROLS, NOT FOUR" — describing an architecture where Share
            and export were one folded control. Then `ShareButton` arrived as
            its own glyph and the reasoning did not move with it, so the header
            shipped four while explaining three. A stale rationale is worse than
            none: the next person reads it, believes the count, and does not
            look.

            Four is right, and the reason is that these are not four spellings
            of one verb — they are three:

              SAVE and REFRESH are what a reader DOES to the profile.
              SHARE hands the PAGE to someone else: one tap, the OS sheet, and
                nothing to choose.
              EXPORT hands the DATA away, and CSV / JSON / Print are three
                spellings of that one, so they fold behind the overflow.

            Share does not belong in that menu precisely because it needs no
            menu — burying a one-tap action behind a chooser is the cost the
            fold was meant to avoid.

            Only the overflow's LABEL is responsive: "Export" where there is
            room, an ellipsis where there is not. The two buttons stretch to
            fill a phone row and size to their content from `sm` up.
          */}
          <div className="print-hidden flex w-full gap-2 sm:w-auto">
            <Button
              size="sm"
              variant={saved ? "secondary" : "default"}
              onClick={handleSave}
              className="flex-1 sm:flex-none"
            >
              {saved ? "Saved" : "Save profile"}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void handleRefresh()}
              className="flex-1 sm:flex-none"
            >
              Refresh
            </Button>
            {/*
              A REAL SHARE, replacing one that only worked on the device that
              made it. The old menu item minted a localStorage token and said so
              in its own subtitle — "resolves on this device" — which is not a
              link anybody can send. Export keeps the menu; sharing gets the
              control, because it is one tap and the OS sheet does the rest.
            */}
            <ShareButton
              path={`/profile/${entityId}`}
              label={`Share ${profile.entity.displayName}'s IP profile`}
              /*
                THE ONE PLACE IT KEEPS A SHELL. Everywhere else this glyph sits
                alone on a panel; here it is the middle of three actions between
                two outline buttons, and an unchromed icon between them reads as
                a control that failed to render rather than as a quiet one.
                Matched to `Button size="sm" variant="outline"` — h-8, the same
                border and the same hover.
              */
              className="size-8 rounded-md border border-input bg-background shadow-sm hover:bg-accent hover:text-accent-foreground"
            />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="outline" aria-label="Export">
                  <span className="hidden sm:inline">Export</span>
                  <span className="sm:hidden" aria-hidden>
                    &#8943;
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuItem onSelect={() => exportProfile(profile, visible, "csv")}>
                  <span>
                    CSV
                    <span className="block text-xs text-muted-foreground">
                      {visible.length} row{visible.length === 1 ? "" : "s"} — exactly what the
                      filters show
                    </span>
                  </span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => exportProfile(profile, visible, "json")}>
                  <span>
                    JSON
                    <span className="block text-xs text-muted-foreground">
                      Same rows, with owners and provenance
                    </span>
                  </span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => typeof window !== "undefined" && window.print()}>
                  <span>
                    Print report
                    <span className="block text-xs text-muted-foreground">
                      Full profile, every measure expanded
                    </span>
                  </span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      <div className="print-hidden mt-5 flex justify-center sm:justify-start">
        {/*
          FULL WIDTH, BECAUSE IT SWITCHES THE PAGE. Centred and shrink-wrapped
          it read as a floating pill with no relationship to the panels beneath
          it — and its two targets were 36px on a screen where § Design puts
          the floor at 44. `fill` is the prop that already existed for this.
        */}
        <SegmentedControl
          fill
          label="Profile sections"
          value={tab}
          onChange={(value) => patch({ tab: value })}
          options={[
            { value: "overview", label: "Overview" },
            { value: "assets", label: `Records (${profile.assets.length})` },
          ]}
        />
      </div>

      {tab === "overview" ? (
        /*
          Ordered by what a reader has to know to read the number above it.
          The counts come first; what those counts exclude comes second, because
          several of these notes are the reason a figure here is a floor rather
          than a total. Then the status split, which is the only breakdown the
          headline row does not already carry. Everything after is supporting
          detail and folds.
        */
        <div className="mt-5 space-y-4">
          <MetricGrid profile={profile} onDrill={drill} />
          <CoverageLimitsPanel profile={profile} />
          <DistributionPanel
            profile={profile}
            onPickType={(key) => drill({ type: key as AssetFilters["type"] })}
            onPickStatus={(key) => drill({ status: key as AssetFilters["status"] })}
            onPickJurisdiction={(key) => drill({ jurisdiction: key })}
          />
          <ConflictsPanel
            profile={profile}
            onShowConflicts={() => drill({ conflicts: "unresolved" })}
          />
          <OwnershipPanel profile={profile} onPickOwner={(ownerId) => drill({ ownerId })} />
          <TrendPanel profile={profile} />
          <ActivityPanel profile={profile} />
          <CoveragePanel profile={profile} />
          {/*
            LAST among the panels, and deliberately after the coverage notes.
            It is the only thing on this page a reader cannot recompute from the
            records, so it comes after everything that says what the records are
            and are not — never above them, where it would read as another
            measurement.
          */}
          <PortfolioReadingPanel profile={profile} />
          <SourcesPanel profile={profile} />
          <div className="print-hidden flex justify-center sm:justify-start">
            <Button variant="outline" size="sm" onClick={() => patch({ tab: "assets" })}>
              Open the asset explorer →
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-5">
          <AssetCollection
            assets={profile.assets}
            visible={visible}
            filters={filters}
            sort={sort}
            owners={profile.owners}
            onChange={(next) => patch(next)}
            onSort={(key) => patch({ sort: key })}
            onReset={() => patch({ ...emptyFilters, sort: "filed-desc" })}
            onExport={() => exportProfile(profile, visible, "csv")}
            fromEntityId={entityId}
          />
        </div>
      )}

      {/*
        The standing disclaimer, at the foot of the page rather than under the
        action buttons.

        It is four lines of legal text, and above the fold it was the first
        thing between the entity name and the numbers the reader came for — on
        every visit, on a screen where four lines is most of the viewport. It
        loses nothing down here: provenance is still counted from the records
        rather than asserted, the compressed form sits in the footer on every
        screen, and a disclosure that gets scrolled past is worth less than one
        placed where a reader lands after reading.
      */}
      <ResearchDisclaimer
        provenance={profile.provenance}
        className="mt-8 max-w-3xl border-t border-border pt-4"
      />
    </AppShell>
  );
}
