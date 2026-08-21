import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Search as SearchIcon } from "lucide-react";
import { useState } from "react";
import { AdvancedSearch } from "@/components/prop/AdvancedSearch";
import { AppShell } from "@/components/prop/AppShell";
import { partitionCandidates, restLabel } from "@/components/prop/candidate-view";
import { CoverageNote, Panel, SectionHeading, Wordmark } from "@/components/prop/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Candidate } from "@/domain/types";
import { useCandidates, useMarkSuggestions, useSourceStatus } from "@/hooks/use-ip-data";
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

/**
 * Real searches that demonstrate distinct behaviours: a brand resolving to the
 * company behind it, a company in both registers, and a name several unrelated
 * companies share. Nothing seeded — each hits the live registers.
 */
const EXAMPLES = [
  { query: "Instagram", note: "Brand — resolves to the company that owns the mark" },
  { query: "Halcyon Tech", note: "Company recorded in both the patent and trademark registers" },
  { query: "Halcyon", note: "Ambiguous — several unrelated companies share the name" },
] as const;

const strengthLabel: Record<Candidate["matchStrength"], string> = {
  high: "Strong match",
  medium: "Partial match",
  low: "Weak match",
};

/**
 * Company names carry their own full stop — "Halcyon Tech, Inc." — so appending
 * one to a sentence that ends in an alias renders "INC..". Only the terminal
 * period is absorbed; a name ending in any other character still gets one.
 */
function endSentence(text: string) {
  return text.endsWith(".") ? text : `${text}.`;
}

function CandidateCard({
  candidate,
  onPick,
}: {
  candidate: Candidate;
  onPick: (candidate: Candidate) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onPick(candidate)}
      className="spring-snappy w-full rounded-lg border border-border bg-card p-4 text-left shadow-panel transition-[border-color,background-color,transform] hover:border-primary/40 hover:bg-accent/40 active:scale-[0.99]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground">{candidate.title}</p>
          {/*
            One meta line instead of five stacked ones. What the entity is,
            where, and how much it holds — the three things that decide which
            candidate to pick.
          */}
          <p className="mt-0.5 text-xs text-muted-foreground">
            {candidate.entityTypeLabel} · {candidate.recordHint}
          </p>
        </div>
        <span className="shrink-0 rounded-md border border-border bg-surface px-2 py-0.5 text-[11px] text-muted-foreground">
          {strengthLabel[candidate.matchStrength]}
        </span>
      </div>

      {/*
        Kept, quietly: why this candidate matched is the claim prop is making,
        and the spelling variance it collapsed is the product's whole premise.
        Both belong on the card that asks the user to choose.
      */}
      <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
        {candidate.matchReason}
        {candidate.aliases.length > 1
          ? ` ${endSentence(`Also recorded as ${candidate.aliases.slice(1).join(", ")}`)}`
          : ""}
      </p>
    </button>
  );
}

function Home() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [showAllCandidates, setShowAllCandidates] = useState(false);
  const [suggestOpen, setSuggestOpen] = useState(false);

  const { data: candidates, isFetching } = useCandidates(submitted);
  // Only while the box is being typed in AND before a search has been run —
  // a dropdown floating over a result list is noise, not help.
  const { data: suggestions = [] } = useMarkSuggestions(query, suggestOpen);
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
    // A new query gets a fresh fold. Leaving it open carries one search's
    // "show everything" decision onto the next one's result set.
    setShowAllCandidates(false);
    setSuggestOpen(false);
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

  const searching = submitted.length > 0;
  const showResults = searching && !isFetching && candidates !== undefined;
  const { lead, rest } = partitionCandidates(candidates ?? []);
  const showSuggestions = suggestOpen && query.trim().length >= 2 && suggestions.length > 0;

  return (
    // No header bar and no footer here. The landing states its own coverage
    // through `CoverageNote`, so the footer's disclosure is duplicated rather
    // than lost — see the trailing note below, which keeps it on screen once
    // results push the hero copy away.
    <AppShell chrome="minimal">
      <div className="mx-auto w-full max-w-2xl">
        {/*
          Two states, the way a search product actually works: a quiet centred
          landing with nothing but the input, and a compact bar once there is a
          result to look at. Everything that used to sit between the two —
          scope tags, a paragraph of positioning, an expanded coverage panel —
          was explaining the product to someone who has already opened it.
        */}
        {/*
          `min-h` is what centres the hero, so it is also what decides how much
          empty ground sits under it. At 58vh on a tall phone the wordmark
          floated in the middle of a screen with nothing else on it and the
          examples fell near the fold. Shorter on small screens, where the
          viewport is tall and narrow; the original proportion returns from `sm`
          up, where a landing that fills the window is the point.
        */}
        <div
          className={
            searching
              ? "flex flex-col gap-4 border-b border-border pb-5"
              : "flex min-h-[44vh] flex-col items-center justify-center gap-5 text-center sm:min-h-[56vh] sm:gap-6"
          }
        >
          {searching ? null : (
            <div>
              <Wordmark className="text-5xl sm:text-6xl" />
              <p className="mt-2 text-sm text-muted-foreground">
                Research and quantify intellectual property.
              </p>
            </div>
          )}

          <form
            className={searching ? "w-full" : "w-full max-w-xl"}
            onSubmit={(e) => {
              e.preventDefault();
              runSearch(query);
            }}
            role="search"
          >
            <div className="relative">
              <label>
                <span className="sr-only">
                  Search a company, person, trademark, patent or product
                </span>
                {/*
                  Short enough to survive 320px. The four-noun version was cut
                  mid-word on every phone — "Search a company, brand, tradem" —
                  which reads as a rendering fault rather than a hint, and the
                  two nouns it lost were the ones a first-time reader would not
                  have guessed. `truncate` catches whatever still overflows at
                  larger text sizes so any residual cut ends in an ellipsis.
                */}
                <Input
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setSuggestOpen(true);
                  }}
                  onFocus={() => setSuggestOpen(true)}
                  // A blur that lands on a suggestion must not close the list
                  // before the click registers. `onMouseDown` on the option
                  // fires first, so a short deferral is enough and does not
                  // need a click-outside listener.
                  onBlur={() => window.setTimeout(() => setSuggestOpen(false), 120)}
                  placeholder="Search a company or brand"
                  className="h-12 truncate rounded-full pl-5 pr-14 text-base shadow-panel"
                  autoComplete="off"
                  autoFocus={!searching}
                  type="search"
                  role="combobox"
                  aria-expanded={showSuggestions}
                  aria-controls="mark-suggestions"
                />
              </label>
              <Button
                type="submit"
                size="icon"
                aria-label="Research"
                className="absolute right-1.5 top-1.5 size-9 rounded-full"
                disabled={!query.trim()}
              >
                <SearchIcon />
              </Button>

              {/*
                Marks matching what is being typed, from the register itself.
                Each carries its OWNER, because that is the thing being chosen:
                "NIKE" is on hundreds of records held by unrelated people, and a
                bare list of mark texts would not narrow anything. Picking one
                searches its owner, which is how a brand reaches its company.
              */}
              {showSuggestions ? (
                <ul
                  id="mark-suggestions"
                  role="listbox"
                  aria-label="Marks matching this text"
                  className="spring absolute left-0 right-0 top-14 z-30 overflow-hidden rounded-xl border border-border bg-card py-1 text-left shadow-lift"
                >
                  {suggestions.map((suggestion) => (
                    <li key={suggestion.serialNumber}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={false}
                        onMouseDown={() => runSearch(suggestion.owner)}
                        className="spring-snappy block w-full px-4 py-2 text-left transition-colors hover:bg-accent/50"
                      >
                        <span className="flex items-baseline justify-between gap-3">
                          <span className="truncate text-sm font-medium text-foreground">
                            {suggestion.mark}
                          </span>
                          <span className="shrink-0 text-[11px] capitalize text-muted-foreground">
                            {suggestion.status === "unknown" ? "undetermined" : suggestion.status}
                          </span>
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                          {suggestion.owner}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </form>

          {/*
            One link, not a panel. The landing answers "which company is this";
            advanced search answers "what does the register hold for these
            marks", and putting nine controls on a page whose point is one input
            would trade the second question for the first.
          */}
          <AdvancedSearch initialQuery={searching ? submitted : ""} />

          {searching ? null : (
            <div className="flex flex-wrap items-center justify-center gap-2">
              {EXAMPLES.map((example) => (
                <button
                  key={example.query}
                  type="button"
                  onClick={() => runSearch(example.query)}
                  title={example.note}
                  className="spring-snappy rounded-full border border-border bg-card px-3 py-1 text-xs text-muted-foreground transition-[color,border-color,transform] hover:border-border-strong hover:text-foreground active:scale-95"
                >
                  {example.query}
                </button>
              ))}
            </div>
          )}

          {searching || !sourceStatus ? null : (
            <CoverageNote status={sourceStatus} className="w-full max-w-xl" />
          )}
        </div>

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
                <div className="space-y-2 text-sm text-muted-foreground">
                  <p>No owner matching “{submitted}” is recorded on a US patent or trademark.</p>
                  <p className="text-xs leading-relaxed">
                    That is not evidence the company holds no IP. Only US registers are searched, so
                    rights held outside the United States cannot appear here, and trademark coverage
                    depends on a third-party index of the USPTO register rather than the register’s
                    own search.
                  </p>
                </div>
              </Panel>
            ) : (
              /*
                Ranked, not flat. The registers match owner names as substrings,
                so a one-word brand returns every company that happens to use
                that word — nineteen of them, ordered by how much IP each holds,
                with the exact match sometimes several cards down. The weak
                matches are still here and still selectable; they are counted on
                the control that reveals them rather than presented as equals.
              */
              <>
                <ul className="space-y-2">
                  {lead.map((candidate) => (
                    <li key={candidate.entityId}>
                      <CandidateCard candidate={candidate} onPick={startResearch} />
                    </li>
                  ))}
                </ul>

                {rest.length > 0 ? (
                  <div className="mt-3">
                    <button
                      type="button"
                      onClick={() => setShowAllCandidates((v) => !v)}
                      aria-expanded={showAllCandidates}
                      aria-controls="other-candidates"
                      className="rounded-sm text-xs font-medium text-primary transition-colors hover:underline"
                    >
                      {showAllCandidates
                        ? "Hide other owners"
                        : `${restLabel(rest.length, submitted)} →`}
                    </button>
                    <ul
                      id="other-candidates"
                      className={showAllCandidates ? "mt-2 space-y-2" : "hidden"}
                    >
                      {rest.map((candidate) => (
                        <li key={candidate.entityId}>
                          <CandidateCard candidate={candidate} onPick={startResearch} />
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </>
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

        {/*
          On a first visit both lists are empty, and two headings explaining
          that nothing has happened yet is exactly the clutter a search landing
          cannot afford. They appear once there is something to show — or as
          soon as the user has searched, where "recent" is useful context.
        */}
        <div
          className={
            searching || recent.length > 0 || saved.length > 0
              ? "mt-10 grid gap-6 sm:grid-cols-2"
              : "hidden"
          }
        >
          <section>
            <SectionHeading title="Recent research" />
            {recent.length === 0 ? (
              /*
                Not "run your first search" — this block is now visible while a
                search is on screen, and recent research is only recorded once a
                candidate is picked.
              */
              <p className="text-sm text-muted-foreground">Nothing researched yet.</p>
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

        {/*
          The footer carried prop's standing coverage statement on every other
          screen, and this page no longer has one. On the landing the note sits
          under the hero; once a search pushes that away it reappears here, so
          the page never presents a candidate list — or an empty one — without
          saying which registers were actually searched.
        */}
        {searching && sourceStatus ? (
          <CoverageNote status={sourceStatus} className="mt-10 border-t border-border pt-5" />
        ) : null}
      </div>
    </AppShell>
  );
}
