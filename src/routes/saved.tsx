import { createFileRoute, Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { AppShell } from "@/components/prop/AppShell";
import { EmptyState, SectionHeading } from "@/components/prop/primitives";
import {
  JobHistoryList,
  OpenJobList,
  RecentResearchList,
  SavedProfileList,
  SavedRecordList,
} from "@/components/prop/research-lists";
import { Button } from "@/components/ui/button";
import { loadProfile, useRefreshProfile, useSourceStatus } from "@/hooks/use-ip-data";
import { useSavedProfiles } from "@/hooks/use-saved-profiles";
import { useSavedRecords } from "@/hooks/use-saved-records";
import { useStoreSnapshot } from "@/hooks/use-store-snapshot";
import { exportProfile } from "@/services/export";
import type { OpenSearch } from "@/domain/types";
import {
  closeSearches,
  listJobs,
  listOpenSearches,
  listRecent,
  removeJobs,
  removeRecent,
} from "@/services/store";

const NO_CHECKS: OpenSearch[] = [];

export const Route = createFileRoute("/saved")({
  head: () => ({
    meta: [
      { title: "Saved research — Bird" },
      {
        name: "description",
        content: "Saved IP profiles, in-progress research jobs and recent searches on this device.",
      },
      { property: "og:title", content: "Saved research — Bird" },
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
  const { records, unsave: unsaveRecord } = useSavedRecords();
  const jobs = useStoreSnapshot(listJobs, []);
  const recent = useStoreSnapshot(listRecent, []);
  const refresh = useRefreshProfile();
  const { data: sourceStatus } = useSourceStatus();

  /*
    One instant for the whole render, so two lists on the same screen cannot
    disagree about what "yesterday" means. Safe to read the clock: every list
    below comes from `useStoreSnapshot`, whose server snapshot is empty, so
    none of these strings exists during SSR to hydrate against.
  */
  const now = new Date();

  /*
    The open job is pulled out and led with; the rest are history. They were one
    undifferentiated list, so the only job a reader could act on sat wherever
    its date happened to put it.
  */
  /*
    AND NOT THE ONES THE HISTORY IS ALREADY SHOWING. Every search that starts a
    job now leaves a row carrying that job's state, its rail and its progress —
    so a card for the same job put the same fact on screen twice, about 200px
    apart, which reads as a duplication bug rather than as two views.

    The region keeps its purpose for what the history CANNOT show: a job whose
    row has aged out of the eight kept rows, and open name checks, which is
    where the clear-all and the swipe still live.
  */
  const listedJobIds = new Set(recent.map((r) => r.researchId).filter(Boolean));
  const openJobs = jobs.filter((j) => j.state !== "done" && !listedJobIds.has(j.id));
  const openChecks = useStoreSnapshot(listOpenSearches, NO_CHECKS);
  const finished = jobs.filter((j) => j.state === "done");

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
            Saved here is a pointer, not a copy: every entry is re-retrieved from the registers when
            you open it, so a saved profile or record never goes stale.{" "}
            {source === "account"
              ? "These follow your account."
              : "These live in this browser — sign in to carry them between devices."}
          </p>
        </div>
      </div>

      {/*
        The unfinished job leads, because it is the only row on this page asking
        for anything. Same card as the landing, from the same component.
      */}
      <OpenJobList
        className="mt-6"
        jobs={openJobs}
        checks={openChecks}
        now={now}
        onDismiss={(id) => removeJobs([id])}
        onDismissCheck={(id) => closeSearches([id])}
        onClearAll={() => {
          removeJobs(openJobs.map((j) => j.id));
          closeSearches(openChecks.map((c) => c.id));
        }}
      />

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
          <SavedProfileList
            saved={saved}
            now={now}
            actions={(entry) => (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1"
                  onClick={() => void handleRefresh(entry.entityId, entry.displayName)}
                >
                  Refresh
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1"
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
              </>
            )}
          />
        )}
      </section>

      {/*
        RECORDS SIT UNDER PROFILES, AND THEY ARE A SEPARATE SECTION BECAUSE THEY
        ARE A SEPARATE THING. A profile is a company and a count of what it
        holds; a record is one mark or one filing. Merging them into "Saved"
        would put two shapes and two destinations in one list and leave the
        heading unable to say what its rows are.

        It renders only when there are any: a heading over an empty-state card
        for a feature a reader may never have used is 100px of the page spent
        saying nothing, which is the argument that took "What is missing" off
        the profile overview. The profiles section keeps its empty state
        because it is the one this page has always led with.
      */}
      {records.length > 0 ? (
        <section className="mt-6">
          <SectionHeading
            title="Saved records"
            hint="One mark or filing each. The status is on the record, not on the row."
          />
          <SavedRecordList
            records={records}
            now={now}
            actions={(entry) => (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  void unsaveRecord(entry.kind, entry.number);
                  toast("Removed from saved records");
                }}
              >
                Remove
              </Button>
            )}
          />
        </section>
      ) : null}

      <div className="mt-8 grid gap-6 sm:grid-cols-2">
        <section>
          {/*
            A DATE WAS THE ONLY THING A JOB ROW SAID, and from a finished job it
            is the one fact nobody needs. `jobCoverage` already computes what a
            reader wants — how many steps ran, how many were never checked — for
            the research screen, and it reconciles the same way here.
          */}
          <SectionHeading title="Research jobs" hint="Leave and resume any job." />
          {finished.length === 0 ? (
            <p className="text-sm text-muted-foreground">No research jobs on this device yet.</p>
          ) : (
            <JobHistoryList jobs={finished} now={now} />
          )}
        </section>

        <section>
          {/*
            The same list as the landing, from the same component. This copy
            still printed the typed query and a raw `2026-08-23`, so it showed
            "Pixate" twice — opening two unrelated companies — directly under a
            corrected copy of itself on the home page.
          */}
          <SectionHeading title="Recent research" />
          {recent.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing researched yet.</p>
          ) : (
            <RecentResearchList
              recent={recent}
              jobs={jobs}
              now={now}
              onDismiss={(id) => {
                removeRecent(id);
              }}
            />
          )}
        </section>
      </div>
    </AppShell>
  );
}
