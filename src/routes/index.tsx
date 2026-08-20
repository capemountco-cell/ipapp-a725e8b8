import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { AppShell } from "@/components/prop/AppShell";
import { Panel, SectionHeading, SourceDisclosure, Wordmark } from "@/components/prop/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Candidate } from "@/domain/types";
import { useCandidates, useSearchExamples, useSourceStatus } from "@/hooks/use-ip-data";
import { useStoreSnapshot } from "@/hooks/use-store-snapshot";
import { createResearchJob } from "@/services/research";
import { listJobs, listRecent, listSaved, pushRecent } from "@/services/store";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "prop — research and quantify intellectual property" },
      {
        name: "description",
        content:
          "Search a company, person, brand, product, trademark or patent. prop resolves the entity, retrieves register records, normalizes them and returns a quantified IP profile with clickable supporting evidence.",
      },
      { property: "og:title", content: "prop — research and quantify intellectual property" },
      {
        property: "og:description",
        content:
          "Search a company, brand, trademark or patent and get a normalized, quantified IP profile.",
      },
    ],
  }),
  component: Home,
});

const researchScope = [
  "Trademark records",
  "Patent records & families",
  "Recorded ownership",
  "Assignment chains",
  "Jurisdictions",
  "Register status",
];

const strengthLabel: Record<Candidate["matchStrength"], string> = {
  high: "Strong match",
  medium: "Partial match",
  low: "Weak match",
};

function Home() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");

  const { data: candidates, isFetching } = useCandidates(submitted);
  const { data: examples } = useSearchExamples();
  const { data: sourceStatus } = useSourceStatus();

  const recent = useStoreSnapshot(listRecent, []);
  const saved = useStoreSnapshot(listSaved, []);
  const jobs = useStoreSnapshot(listJobs, []);
  const openJob = jobs.find((j) => j.state !== "done");

  function runSearch(value: string) {
    const trimmed = value.trim();
    if (!trimmed) return;
    setQuery(value);
    setSubmitted(trimmed);
  }

  function startResearch(candidate: Candidate) {
    const job = createResearchJob(
      submitted,
      candidate.entityId,
      candidate.kind === "ecosystem" ? "ecosystem" : "legal-entity",
    );
    pushRecent({
      query: submitted,
      entityId: candidate.entityId,
      at: new Date().toISOString(),
      researchId: job.id,
    });
    void navigate({ to: "/research/$researchId", params: { researchId: job.id } });
  }

  const showResults = submitted.length > 0 && !isFetching && candidates !== undefined;

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl">
        <div className="flex items-center gap-2">
          <Wordmark className="text-4xl sm:text-5xl" />
        </div>
        <h1 className="mt-3 text-balance text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          Research and quantify intellectual property.
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
          Search a company, person, brand, product, trademark or patent. prop resolves the legal
          entity, retrieves register records, normalizes them and returns a quantified profile with
          clickable supporting evidence.
        </p>

        <form
          className="mt-6 flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            runSearch(query);
          }}
          role="search"
        >
          <label className="flex-1">
            <span className="sr-only">Search a company, person, trademark, patent or product</span>
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search a company, person, trademark, patent, or product"
              className="h-12 text-base"
              autoComplete="off"
              type="search"
            />
          </label>
          <Button type="submit" size="lg" className="h-12 sm:w-32">
            Research
          </Button>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {(examples ?? []).length ? (
            <span className="text-xs text-muted-foreground">Try</span>
          ) : (
            <span className="text-xs text-muted-foreground">
              Search any company recorded as an applicant on a US patent.
            </span>
          )}
          {(examples ?? []).map((example) => (
            <button
              key={example.query}
              type="button"
              onClick={() => runSearch(example.query)}
              title={example.note}
              className="rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-foreground transition-colors hover:border-border-strong hover:bg-secondary"
            >
              {example.query}
            </button>
          ))}
          <Link
            to="/register"
            className="ml-auto text-xs font-medium text-primary underline-offset-4 hover:underline"
          >
            Register a trademark →
          </Link>
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {researchScope.map((item) => (
            <span
              key={item}
              className="rounded-md bg-surface px-2 py-1 text-[11px] text-muted-foreground"
            >
              {item}
            </span>
          ))}
        </div>

        {sourceStatus ? <SourceDisclosure status={sourceStatus} className="mt-4" /> : null}

        {isFetching && submitted ? (
          <p className="mt-8 text-sm text-muted-foreground" role="status">
            Resolving “{submitted}”…
          </p>
        ) : null}

        {showResults ? (
          <section className="mt-8">
            <SectionHeading
              title="Which entity should prop research?"
              hint={
                candidates.length === 0
                  ? `Nothing matched “${submitted}” in the sources prop can currently search.`
                  : `“${submitted}” matches ${candidates.length} candidate${candidates.length > 1 ? "s" : ""}. Pick one — prop never combines unrelated entities on its own.`
              }
            />
            {candidates.length === 0 ? (
              <Panel>
                {(examples ?? []).length ? (
                  <p className="text-sm text-muted-foreground">
                    This build ships a seeded demo dataset. Try{" "}
                    {(examples ?? []).map((example, i) => (
                      <span key={example.query}>
                        {i > 0 ? ", " : ""}
                        <button
                          type="button"
                          onClick={() => runSearch(example.query)}
                          className="font-medium text-primary hover:underline"
                        >
                          {example.query}
                        </button>
                      </span>
                    ))}{" "}
                    to walk the full research flow.
                  </p>
                ) : (
                  /* Live-only: an empty result is a real statement about
                     coverage, so it has to say what was and was not searched. */
                  <div className="space-y-2 text-sm text-muted-foreground">
                    <p>No owner matching “{submitted}” is recorded on a US patent or trademark.</p>
                    <p className="text-xs leading-relaxed">
                      That is not evidence the company holds no IP. Only US registers are searched,
                      so a company whose rights are held outside the United States cannot appear
                      here — and trademark coverage depends on a third-party index of the USPTO
                      register rather than the register’s own search.
                    </p>
                  </div>
                )}
              </Panel>
            ) : (
              <ul className="space-y-2">
                {candidates.map((candidate) => (
                  <li key={candidate.entityId}>
                    <button
                      type="button"
                      onClick={() => startResearch(candidate)}
                      className="w-full rounded-lg border border-border bg-card p-4 text-left shadow-panel transition-colors hover:border-primary/40 hover:bg-accent/40"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-foreground">{candidate.title}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {candidate.entityTypeLabel} · {candidate.jurisdiction}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-md border border-border bg-surface px-2 py-0.5 text-[11px] text-muted-foreground">
                          {strengthLabel[candidate.matchStrength]}
                        </span>
                      </div>

                      <p className="mt-2 text-xs leading-relaxed text-foreground">
                        {candidate.summary}
                      </p>

                      {candidate.aliases.length ? (
                        <p className="mt-1.5 text-[11px] text-muted-foreground">
                          Known aliases: {candidate.aliases.join(" · ")}
                        </p>
                      ) : null}

                      <p className="mt-1.5 text-[11px] italic text-muted-foreground">
                        {candidate.matchReason}
                      </p>

                      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border pt-2 text-[11px] text-muted-foreground">
                        <span className="num">{candidate.recordHint}</span>
                        <span className="ml-auto font-medium text-primary">
                          {candidate.kind === "ecosystem"
                            ? "Research brand ecosystem →"
                            : "Research this entity →"}
                        </span>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : null}

        {openJob ? (
          <section className="mt-8">
            <SectionHeading
              title="Resume research"
              hint="A research job started on this device has not finished."
            />
            <Link
              to="/research/$researchId"
              params={{ researchId: openJob.id }}
              className="flex items-center justify-between rounded-lg border border-primary/30 bg-accent/50 p-4 text-sm"
            >
              <span className="font-medium text-foreground">{openJob.query}</span>
              <span className="text-xs font-medium text-primary">Resume →</span>
            </Link>
          </section>
        ) : null}

        <div className="mt-10 grid gap-6 sm:grid-cols-2">
          <section>
            <SectionHeading title="Recent research" />
            {recent.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nothing yet — run your first search above.
              </p>
            ) : (
              <ul className="space-y-2">
                {recent.map((entry) => (
                  <li key={entry.entityId}>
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

          <section>
            <SectionHeading
              title="Saved profiles"
              action={
                <Link to="/saved" className="text-xs text-primary hover:underline">
                  All
                </Link>
              }
            />
            {saved.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Save a profile to pin it here for quick refreshes.
              </p>
            ) : (
              <ul className="space-y-2">
                {saved.slice(0, 4).map((entry) => (
                  <li key={entry.entityId}>
                    <Link
                      to="/profile/$entityId"
                      params={{ entityId: entry.entityId }}
                      className="flex items-center justify-between rounded-md border border-border bg-card px-3 py-2 text-sm transition-colors hover:border-border-strong"
                    >
                      <span className="truncate text-foreground">{entry.displayName}</span>
                      <span className="num shrink-0 pl-3 text-[11px] text-muted-foreground">
                        {entry.assetCount} records
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </AppShell>
  );
}
