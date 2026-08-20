import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useState } from "react";
import { AppShell } from "@/components/prop/AppShell";
import { DemoBadge, Panel, SectionHeading, Wordmark } from "@/components/prop/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useStoreSnapshot } from "@/hooks/use-store-snapshot";
import type { Candidate } from "@/domain/types";
import { exampleSearches, resolveCandidates } from "@/services/resolution";
import { createResearchJob } from "@/services/research";
import { listJobs, listRecent, listSaved, pushRecent } from "@/services/store";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "prop — research any company, brand, trademark or patent" },
      {
        name: "description",
        content:
          "prop researches trademarks, patents, ownership, assignments, jurisdictions and status, then returns a quantified IP profile with clickable supporting evidence.",
      },
      { property: "og:title", content: "prop — quantified IP research" },
      {
        property: "og:description",
        content: "Search a company, person, trademark, patent or product and get a normalized, quantified IP profile.",
      },
    ],
  }),
  component: Home,
});

const researchList = [
  "USPTO trademark records",
  "Patent records & families",
  "Recorded ownership",
  "Assignment chains",
  "Jurisdictions",
  "Register status",
];

function Home() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [candidates, setCandidates] = useState<Candidate[] | null>(null);
  const [submitted, setSubmitted] = useState("");

  const recent = useStoreSnapshot(listRecent, []);
  const saved = useStoreSnapshot(listSaved, []);
  const jobs = useStoreSnapshot(listJobs, []);
  const openJob = jobs.find((j) => j.state !== "done");

  function runSearch(value: string) {
    const q = value.trim();
    if (!q) return;
    setQuery(value);
    setSubmitted(q);
    setCandidates(resolveCandidates(q));
  }

  function startResearch(candidate: Candidate) {
    const job = createResearchJob(submitted || query, candidate.entityId, candidate.kind === "ecosystem" ? "ecosystem" : "legal-entity");
    pushRecent({ query: submitted || query, entityId: candidate.entityId, at: new Date().toISOString(), researchId: job.id });
    void navigate({ to: "/research/$researchId", params: { researchId: job.id } });
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl">
        <div className="flex items-center gap-2">
          <Wordmark className="text-4xl sm:text-5xl" />
          <DemoBadge />
        </div>
        <h1 className="mt-3 text-balance text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          Research and quantify intellectual property in one search.
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
          Search a company, person, brand, product, trademark or patent. prop resolves the legal entity, retrieves register
          records, normalizes them and returns a quantified profile with clickable supporting evidence.
        </p>

        <form
          className="mt-6 flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            runSearch(query);
          }}
        >
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search a company, person, trademark, patent, or product"
            className="h-12 text-base"
            aria-label="Universal IP search"
            autoComplete="off"
          />
          <Button type="submit" size="lg" className="h-12 sm:w-32">
            Research
          </Button>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">Try</span>
          {exampleSearches.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => runSearch(example)}
              className="rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-foreground transition-colors hover:border-border-strong hover:bg-secondary"
            >
              {example}
            </button>
          ))}
          <Link to="/register" className="ml-auto text-xs font-medium text-primary underline-offset-4 hover:underline">
            Register a trademark →
          </Link>
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {researchList.map((item) => (
            <span key={item} className="rounded-md bg-surface px-2 py-1 text-[11px] text-muted-foreground">
              {item}
            </span>
          ))}
        </div>

        {candidates ? (
          <div className="mt-8">
            <SectionHeading
              title={`Which entity should prop research?`}
              hint={
                candidates.length === 0
                  ? `No demo entity matched “${submitted}”.`
                  : `“${submitted}” matches ${candidates.length} recorded owner candidate${candidates.length > 1 ? "s" : ""}. Aliases and relationships are shown as recorded, not as verified fact.`
              }
            />
            {candidates.length === 0 ? (
              <Panel>
                <p className="text-sm text-muted-foreground">
                  This build ships a seeded demo dataset covering OpenAI, Nike and Zune. Try one of those to walk the full
                  research flow.
                </p>
              </Panel>
            ) : (
              <ul className="space-y-2">
                {candidates.map((c) => (
                  <li key={c.entityId}>
                    <button
                      type="button"
                      onClick={() => startResearch(c)}
                      className="w-full rounded-lg border border-border bg-card p-4 text-left shadow-panel transition-colors hover:border-primary/40 hover:bg-accent/40"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-foreground">{c.title}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">{c.subtitle}</p>
                        </div>
                        <span className="shrink-0 rounded-md border border-border bg-surface px-2 py-0.5 text-[11px] capitalize text-muted-foreground">
                          {c.matchStrength} match
                        </span>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                        {c.aliasPreview.length ? <span>Aliases: {c.aliasPreview.join(", ")}</span> : null}
                        <span className="num">{c.recordHint}</span>
                        <span className="ml-auto font-medium text-primary">
                          {c.kind === "ecosystem" ? "Research brand ecosystem →" : "Research this entity →"}
                        </span>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}

        {openJob ? (
          <div className="mt-8">
            <SectionHeading title="Resume research" hint="A research job from this device is still in progress." />
            <Link
              to="/research/$researchId"
              params={{ researchId: openJob.id }}
              className="flex items-center justify-between rounded-lg border border-primary/30 bg-accent/50 p-4 text-sm"
            >
              <span className="font-medium text-foreground">{openJob.query}</span>
              <span className="text-xs font-medium text-primary">Resume →</span>
            </Link>
          </div>
        ) : null}

        <div className="mt-10 grid gap-6 sm:grid-cols-2">
          <div>
            <SectionHeading title="Recent research" />
            {recent.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing yet — run your first search above.</p>
            ) : (
              <ul className="space-y-2">
                {recent.map((r) => (
                  <li key={r.entityId}>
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
          <div>
            <SectionHeading title="Saved profiles" action={<Link to="/saved" className="text-xs text-primary hover:underline">All</Link>} />
            {saved.length === 0 ? (
              <p className="text-sm text-muted-foreground">Save a profile to pin it here for quick refreshes.</p>
            ) : (
              <ul className="space-y-2">
                {saved.slice(0, 4).map((s) => (
                  <li key={s.entityId}>
                    <Link
                      to="/profile/$entityId"
                      params={{ entityId: s.entityId }}
                      className="flex items-center justify-between rounded-md border border-border bg-card px-3 py-2 text-sm transition-colors hover:border-border-strong"
                    >
                      <span className="truncate text-foreground">{s.displayName}</span>
                      <span className="num shrink-0 pl-3 text-[11px] text-muted-foreground">{s.assetCount} records</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
