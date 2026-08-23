import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ImageUp, Search as SearchIcon } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { AdvancedSearch, SearchOutcome } from "@/components/prop/AdvancedSearch";
import { AppShell } from "@/components/prop/AppShell";
import { ArticlePick } from "@/components/prop/ArticlePick";
import { partitionCandidates, restLabel } from "@/components/prop/candidate-view";
import { Drawing } from "@/components/prop/LogoResults";
import { LogoRun } from "@/components/prop/LogoRun";
import { CoverageNote, Panel, SectionHeading, Wordmark } from "@/components/prop/primitives";
import { MarkLandscape } from "@/components/prop/MarkLandscape";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Candidate, ResearchJob } from "@/domain/types";
import { cn } from "@/lib/utils";
import {
  useAdvancedSearch,
  useCandidateSets,
  useCandidates,
  useArticleSubject,
  useMarkLandscape,
  useMarkSuggestions,
  useSourceStatus,
} from "@/hooks/use-ip-data";
import { useStoreSnapshot } from "@/hooks/use-store-snapshot";
import { DAY_BUCKET_LABEL, groupByDay, relativeTime, shortDate } from "@/services/display";
import { DROP_ACCEPT, readDroppedFiles, type FileIntent } from "@/services/file-intent";
import { createResearchJob } from "@/services/research";
import { readArticleUrl } from "@/services/article-intent";
import {
  companyFromDomain,
  pathFrom,
  readIntent,
  registrableDomain,
  suggestable,
  type SearchIntent,
} from "@/services/search-intent";
import { listJobs, listRecent, listSaved, pushRecent } from "@/services/store";

export const Route = createFileRoute("/")({
  /*
   * `?q=` makes a search a LINK, which is what lets one result hand off to
   * another: a recorded owner in a logo result becomes "resolve this company",
   * and prop's own entity resolution answers which of the several companies
   * sharing that name is meant. It also makes any search shareable, which it
   * was not before.
   *
   * Read defensively — a hand-edited URL is user input, not a contract.
   */
  validateSearch: (search: Record<string, unknown>): { q?: string } => {
    const q = typeof search["q"] === "string" ? search["q"].trim() : "";
    return q ? { q } : {};
  },
  head: () => ({
    meta: [
      { title: "prop — research and quantify intellectual property" },
      {
        name: "description",
        content:
          "Search a company, person, brand, product, trademark or patent — or paste a web address, a serial number, or drop a logo. prop reads what you gave it, retrieves register records, normalizes them and returns a quantified IP profile with clickable supporting evidence.",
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
 * company behind it, a web address resolving to the company its domain names,
 * a live serial number opening the record itself, and a name several unrelated
 * companies share. Nothing seeded — each hits the live registers.
 */
const EXAMPLES = [
  { query: "Instagram", note: "Brand — resolves to the company that owns the mark" },
  { query: "buc-ees.com", note: "Web address — prop searches the company the domain names" },
  { query: "98029846", note: "A USPTO serial number — opens that record" },
  { query: "Halcyon", note: "Ambiguous — several unrelated companies share the name" },
] as const;

/** Stable identity, so an unused multi-term query never re-subscribes. */
const NO_TERMS: string[] = [];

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
  const { q } = Route.useSearch();
  const [query, setQuery] = useState(q ?? "");
  const [submitted, setSubmitted] = useState<SearchIntent | undefined>(
    // A link that carries a query runs it. Landing on a box someone has to
    // press again would make the link a suggestion rather than a search.
    q ? readIntent(q) : undefined,
  );
  const [dropped, setDropped] = useState<FileIntent | undefined>();
  const [dragging, setDragging] = useState(false);
  const [showAllCandidates, setShowAllCandidates] = useState(false);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  /*
   * What prop makes of the text as it is typed.
   *
   * Deterministic and instant — a serial number is a regex and a URL is a URL —
   * so the box can say what it is about to do BEFORE it does it. That is the
   * point of showing it: a search that silently reinterprets what someone typed
   * is a search they cannot argue with.
   */
  const typing = readIntent(query);

  // Entity resolution runs for a plain name and for a URL's derived company.
  const entityQuery =
    submitted && (submitted.kind === "entity" || submitted.kind === "url") ? submitted.query : "";
  const { data: candidates, isFetching } = useCandidates(entityQuery);
  const { data: landscape } = useMarkLandscape(entityQuery);

  // A comma list is several searches, each keeping its own result. Merging them
  // would combine unrelated entities, which prop never does on its own.
  const listTerms = submitted?.kind === "list" ? submitted.terms : NO_TERMS;
  const listResults = useCandidateSets(listTerms);

  /*
   * An ARTICLE address: re-read here so the candidates and their repetition
   * counts are available to rank, and so the URL the model sees is the one the
   * reader actually pasted rather than something reassembled from the intent.
   *
   * The candidates come from `search-intent` deterministically and are already
   * on screen; this only decides their order, and only after submit — the
   * reading under the box updates on every keystroke and a network call cannot.
   */
  const articleUrl = submitted?.kind === "article" ? submitted.raw.trim() : "";
  const articleDomain = articleUrl ? registrableDomain(articleUrl) : undefined;
  const articlePublisher = articleDomain ? companyFromDomain(articleDomain) : undefined;
  const article =
    articleUrl && articlePublisher
      ? readArticleUrl(pathFrom(articleUrl), articlePublisher)
      : undefined;
  const articleCandidates = article ? [...article.candidates, article.publisher] : NO_TERMS;
  const { data: articleSubject, isPending: articlePending } = useArticleSubject(
    articleUrl,
    articleCandidates,
    article?.repeated ?? NO_TERMS,
  );

  // A serial number is a record, not an entity — so it is looked up directly.
  const serialSearch = useAdvancedSearch();

  // Suggestions only while a NAME is being typed. A dropdown of marks over a
  // half-typed URL or serial number is noise, not help — and worse than noise
  // over a URL, where it covered the sentence saying prop could not read it.
  const suggestEnabled = suggestOpen && suggestable(query);
  const { data: suggestions = [] } = useMarkSuggestions(query, suggestEnabled);
  const { data: sourceStatus } = useSourceStatus();

  const recent = useStoreSnapshot(listRecent, []);
  const saved = useStoreSnapshot(listSaved, []);
  const jobs = useStoreSnapshot(listJobs, []);
  const openJob = jobs.find((j) => j.state !== "done");

  /*
    One instant for the whole render, so two rows on the same screen cannot
    disagree about what "yesterday" means. Recomputed each pass on purpose —
    "14 minutes ago" should age. Safe to read the clock here because every list
    below comes from `useStoreSnapshot`, whose server snapshot is empty, so none
    of these strings exists during SSR to hydrate against.
  */
  const now = new Date();

  function start(intent: SearchIntent) {
    setSubmitted(intent);
    setDropped(undefined);
    // A new query gets a fresh fold. Leaving it open carries one search's
    // "show everything" decision onto the next one's result set.
    setShowAllCandidates(false);
    setSuggestOpen(false);

    if (intent.kind === "serial") {
      serialSearch.mutate({
        query: intent.query,
        mode: "serials",
        filters: {},
        perMark: 10,
      });
    }
  }

  function runSearch(value: string) {
    if (!value.trim()) return;
    setQuery(value);
    start(readIntent(value));
  }

  /** Search the text exactly as typed, overriding what prop read it as. */
  function runAsTyped(intent: SearchIntent) {
    const text = intent.raw.trim();
    start({ kind: "entity", query: text, terms: [text], reading: "", raw: intent.raw });
  }

  const acceptFiles = useCallback(async (files: FileList | null) => {
    const list = files ? Array.from(files) : [];
    if (list.length === 0) return;
    setSubmitted(undefined);
    setSuggestOpen(false);
    setDropped(await readDroppedFiles(list));
  }, []);

  function startResearch(candidate: Candidate, queryText: string) {
    const job = createResearchJob(
      queryText,
      candidate.entityId,
      candidate.kind === "ecosystem" ? "ecosystem" : "legal-entity",
    );
    pushRecent({
      query: queryText,
      displayName: candidate.title,
      entityId: candidate.entityId,
      at: new Date().toISOString(),
      researchId: job.id,
    });
    void navigate({ to: "/research/$researchId", params: { researchId: job.id } });
  }

  const searching = submitted !== undefined || dropped !== undefined;
  const showResults = entityQuery !== "" && !isFetching && candidates !== undefined;
  const { lead, rest } = partitionCandidates(candidates ?? []);
  const showSuggestions = suggestEnabled && query.trim().length >= 2 && suggestions.length > 0;
  const droppedImages = dropped?.images ?? [];

  return (
    // No header bar and no footer here. The landing states its own coverage
    // through `CoverageNote`, so the footer's disclosure is duplicated rather
    // than lost — see the trailing note below, which keeps it on screen once
    // results push the hero copy away.
    <AppShell chrome="minimal">
      {/*
        The whole column is the drop target, not just a zone inside it. Someone
        dragging a logo onto a page whose only visible control is a text box
        aims at the box — and a drop that lands anywhere else would otherwise
        navigate the browser away to the raw file.
      */}
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          void acceptFiles(event.dataTransfer.files);
        }}
        className={cn(
          "spring-snappy mx-auto w-full max-w-2xl rounded-xl transition-colors",
          dragging && "bg-accent/40 outline-dashed outline-2 outline-offset-4 outline-primary",
        )}
      >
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
                  Search a company, person, trademark, patent, product, web address or serial number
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
                  // Pasting a screenshot is the same request as dropping one.
                  onPaste={(e) => {
                    if (e.clipboardData.files.length > 0) {
                      e.preventDefault();
                      void acceptFiles(e.clipboardData.files);
                    }
                  }}
                  placeholder="Search a name, paste a link, or drop a logo"
                  /*
                    The native search-clear control is hidden, not styled.
                    Chromium draws it inside the text area rather than in the
                    padding, so at 320px it sat on top of the last character of
                    a pasted URL — and it duplicates the two controls to its
                    right, which are the ones this page actually needs.
                  */
                  className="h-12 truncate rounded-full pl-5 pr-24 text-base shadow-panel [&::-webkit-search-cancel-button]:appearance-none"
                  autoComplete="off"
                  autoFocus={!searching}
                  type="search"
                  role="combobox"
                  aria-expanded={showSuggestions}
                  aria-controls="mark-suggestions"
                />
              </label>

              <div className="absolute right-1.5 top-1.5 flex items-center gap-1">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label="Check a logo image"
                  title="Check a logo — an image, several, or a ZIP of them"
                  className="size-9 rounded-full text-muted-foreground"
                  onClick={() => fileRef.current?.click()}
                >
                  <ImageUp />
                </Button>
                <Button
                  type="submit"
                  size="icon"
                  aria-label="Research"
                  className="size-9 rounded-full"
                  disabled={!query.trim()}
                >
                  <SearchIcon />
                </Button>
              </div>

              <input
                ref={fileRef}
                type="file"
                multiple
                accept={DROP_ACCEPT}
                className="sr-only"
                aria-label="Logo images to check"
                onChange={(event) => void acceptFiles(event.target.files)}
              />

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

            {/*
              What prop is about to do with this input, before it does it.
              Silent on an ordinary name search, because there is nothing to
              explain when prop takes the text as given.
            */}
            {typing.reading && !showSuggestions ? (
              <p
                className={cn("mt-2 text-xs text-muted-foreground", searching ? "" : "text-center")}
              >
                {typing.reading}
              </p>
            ) : null}
          </form>

          {/*
            One link, not a panel. The landing answers "which company is this";
            advanced search answers "what does the register hold for these
            marks", and putting nine controls on a page whose point is one input
            would trade the second question for the first.
          */}
          <AdvancedSearch initialQuery={submitted?.query ?? ""} />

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

        {/* ---------- a dropped image, or several ---------- */}

        {dropped ? (
          <section className="mt-8">
            <SectionHeading
              title={
                droppedImages.length === 1
                  ? "Check this logo against the register"
                  : `Check ${droppedImages.length} logos against the register`
              }
              hint={
                dropped.reading ||
                "prop finds registered marks classified under the same design elements."
              }
            />
            <Panel>
              {droppedImages.length === 0 ? (
                <p className="text-sm text-muted-foreground" role="alert">
                  {dropped.reading}
                </p>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    {droppedImages.slice(0, 12).map((image, index) => (
                      <Drawing
                        key={`${image.label}-${index}`}
                        src={image.preview}
                        alt={image.label}
                        className="size-14"
                      />
                    ))}
                    {droppedImages.length > 12 ? (
                      <span className="num text-xs text-muted-foreground">
                        +{droppedImages.length - 12} more
                      </span>
                    ) : null}
                  </div>
                  <LogoRun dropped={dropped} />
                </>
              )}
            </Panel>
          </section>
        ) : null}

        {/* ---------- a serial number ---------- */}

        {submitted?.kind === "serial" ? (
          serialSearch.isPending ? (
            <p className="mt-8 text-sm text-muted-foreground" role="status">
              Looking up serial {submitted.query}…
            </p>
          ) : serialSearch.data ? (
            <div className="mt-8">
              <SearchOutcome
                outcome={serialSearch.data}
                title={`US trademark serial ${submitted.query}`}
                hint="Retrieved by number from the trademark index. Open the record for its full detail and provenance."
                empty={`No US trademark record carries serial number ${submitted.query}. Patent application numbers use a different series and are not looked up here.`}
              />
              <button
                type="button"
                onClick={() => runAsTyped(submitted)}
                className="mt-2 rounded-sm text-xs font-medium text-primary transition-colors hover:underline"
              >
                Search “{submitted.raw.trim()}” as an owner name instead →
              </button>
            </div>
          ) : serialSearch.isError ? (
            <p className="mt-8 text-sm text-destructive">
              That lookup did not complete. Nothing was retrieved — a gap, not a result.
            </p>
          ) : null
        ) : null}

        {/* ---------- an article address: which name did they mean? ---------- */}

        {submitted?.kind === "article" && article ? (
          <ArticlePick
            reading={submitted.reading}
            publisher={article.publisher}
            outcome={articleSubject}
            isPending={articlePending && articleCandidates.length > 1}
            onPick={(term) =>
              start({
                kind: "entity",
                query: term,
                terms: [term],
                reading: `Searching the register for “${term}”, from the address you pasted.`,
                raw: submitted.raw,
              })
            }
          />
        ) : null}

        {/* ---------- something prop read but will not search ---------- */}

        {submitted?.kind === "unsupported" ? (
          <section className="mt-8">
            <Panel>
              <div className="space-y-2 text-sm text-muted-foreground">
                <p>{submitted.reading}</p>
                {/*
                  Still offered, because prop being unable to name the company
                  is not the same as refusing the text. Someone who really does
                  want the platform's own portfolio can ask for it.
                */}
                <button
                  type="button"
                  onClick={() => runAsTyped(submitted)}
                  className="rounded-sm text-xs font-medium text-primary transition-colors hover:underline"
                >
                  Search “{submitted.raw.trim()}” as text anyway →
                </button>
              </div>
            </Panel>
          </section>
        ) : null}

        {/* ---------- a registration number ---------- */}

        {/*
          prop cannot open one directly, and says so rather than returning
          nothing. Verified against the index: `/trademark/{n}` resolves an
          APPLICATION serial only, and no `/search` filter takes a registration
          number. Guessing that a 7-digit registration number might also be a
          serial would silently return an unrelated mark, which is the one thing
          worse than an empty answer.
        */}
        {submitted?.kind === "registration" ? (
          <section className="mt-8">
            <SectionHeading title={`Registration number ${submitted.query}`} />
            <Panel>
              <div className="space-y-2 text-sm text-muted-foreground">
                <p>
                  prop looks marks up by their <strong className="text-foreground">serial</strong>{" "}
                  (application) number, which is a different series. The index it searches offers no
                  lookup by registration number, and treating this one as a serial would return an
                  unrelated record.
                </p>
                <p className="text-xs leading-relaxed">
                  USPTO&rsquo;s own TSDR does take a registration number.{" "}
                  <a
                    href="https://tsdr.uspto.gov/"
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary hover:underline"
                  >
                    Open TSDR
                  </a>{" "}
                  and search <span className="num">{submitted.query}</span> there, then bring its
                  serial number back here.
                </p>
                <button
                  type="button"
                  onClick={() => runAsTyped(submitted)}
                  className="rounded-sm text-xs font-medium text-primary transition-colors hover:underline"
                >
                  Search “{submitted.raw.trim()}” as text instead →
                </button>
              </div>
            </Panel>
          </section>
        ) : null}

        {/* ---------- a comma-separated list ---------- */}

        {submitted?.kind === "list" ? (
          <section className="mt-8 space-y-6">
            <SectionHeading
              title={`${listTerms.length} separate searches`}
              hint="Each term keeps its own result. prop never combines unrelated entities, so pick per term."
            />
            {listTerms.map((term, index) => {
              const result = listResults[index];
              const found = result?.data ?? [];
              const top = partitionCandidates(found).lead.slice(0, 2);
              return (
                <div key={term}>
                  <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-sm font-semibold text-foreground">{term}</p>
                    <span className="num text-xs text-muted-foreground">
                      {result?.isPending
                        ? "resolving…"
                        : result?.isError
                          ? "could not be searched"
                          : `${found.length} candidate${found.length === 1 ? "" : "s"}`}
                    </span>
                  </div>
                  {result?.isError ? (
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      This one term failed while the others returned. Nothing was retrieved for it —
                      that is a gap, not a finding about the register.
                    </p>
                  ) : !result?.isPending && found.length === 0 ? (
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      No owner matching “{term}” is recorded on a US patent or trademark.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {top.map((candidate) => (
                        <li key={candidate.entityId}>
                          <CandidateCard
                            candidate={candidate}
                            onPick={(picked) => startResearch(picked, term)}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                  {found.length > top.length ? (
                    <button
                      type="button"
                      onClick={() => runSearch(term)}
                      className="mt-2 rounded-sm text-xs font-medium text-primary transition-colors hover:underline"
                    >
                      {restLabel(found.length - top.length, term)} →
                    </button>
                  ) : null}
                </div>
              );
            })}
          </section>
        ) : null}

        {/* ---------- a name, or a web address ---------- */}

        {isFetching && entityQuery ? (
          <p className="mt-8 text-sm text-muted-foreground" role="status">
            Resolving “{entityQuery}”…
          </p>
        ) : null}

        {/*
          THE MARKS COME FIRST, and the ordering is the point. Somebody typing a
          brand is usually asking whether the name is taken, not which company
          to open — and entity resolution answers the second question with a
          list whose tail is the index's fuzzy near-misses. Both are shown,
          because a term can legitimately be both a mark and a company and prop
          does not have to guess which was meant.
        */}
        {landscape ? (
          <section className="mt-8">
            <MarkLandscape landscape={landscape} />
          </section>
        ) : null}

        {showResults ? (
          <section className="mt-8">
            <SectionHeading
              title="Which entity should prop research?"
              hint={
                candidates.length === 0
                  ? `Nothing matched “${entityQuery}” in the sources prop can currently search.`
                  : `“${entityQuery}” matches ${candidates.length} candidate${candidates.length > 1 ? "s" : ""}. Pick one — prop never combines unrelated entities on its own.`
              }
            />

            {/*
              A URL was reinterpreted before this list was built, so the escape
              stays visible beside the result. A search that silently changed
              what someone typed is one they cannot correct.
            */}
            {submitted?.kind === "url" ? (
              <button
                type="button"
                onClick={() => runAsTyped(submitted)}
                className="mb-3 rounded-sm text-xs font-medium text-primary transition-colors hover:underline"
              >
                Search “{submitted.raw.trim()}” exactly as typed instead →
              </button>
            ) : null}

            {candidates.length === 0 ? (
              <Panel>
                <div className="space-y-2 text-sm text-muted-foreground">
                  <p>No owner matching “{entityQuery}” is recorded on a US patent or trademark.</p>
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
                      <CandidateCard
                        candidate={candidate}
                        onPick={(picked) => startResearch(picked, entityQuery)}
                      />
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
                        : `${restLabel(rest.length, entityQuery)} →`}
                    </button>
                    <ul
                      id="other-candidates"
                      className={showAllCandidates ? "mt-2 space-y-2" : "hidden"}
                    >
                      {rest.map((candidate) => (
                        <li key={candidate.entityId}>
                          <CandidateCard
                            candidate={candidate}
                            onPick={(picked) => startResearch(picked, entityQuery)}
                          />
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </>
            )}
          </section>
        ) : null}

        {openJob ? <OpenJobCard job={openJob} now={now} /> : null}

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
          {/*
            History is ephemeral, so it is a bare list under day headings —
            nothing here is an object a reader keeps.
          */}
          <section>
            <SectionHeading
              title="Recent research"
              hint={
                recent.length
                  ? `${recent.length} ${recent.length === 1 ? "company" : "companies"}, on this device.`
                  : undefined
              }
            />
            {recent.length === 0 ? (
              /*
                Not "run your first search" — this block is now visible while a
                search is on screen, and recent research is only recorded once a
                candidate is picked.
              */
              <p className="text-sm text-muted-foreground">Nothing researched yet.</p>
            ) : (
              groupByDay(recent, now).map(([bucket, entries]) => (
                <div key={bucket}>
                  <div className="label-eyebrow pt-2 pb-1">{DAY_BUCKET_LABEL[bucket]}</div>
                  <ul>
                    {entries.map((entry) => (
                      <li key={entry.entityId} className="border-t border-border last:border-b">
                        <Link
                          to="/profile/$entityId"
                          params={{ entityId: entry.entityId }}
                          className="spring flex items-baseline justify-between gap-3 py-2.5 transition-[color,opacity] hover:text-primary"
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-sm text-foreground">
                              {entry.displayName ?? entry.query}
                            </span>
                            {/*
                              Only when the two differ. Where someone typed the
                              company's own name this line is the row repeating
                              itself, which is the mistake the header made.
                            */}
                            {entry.displayName && entry.displayName !== entry.query ? (
                              <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                                searched “{entry.query}”
                              </span>
                            ) : null}
                          </span>
                          {/*
                            Past yesterday a heading stops locating anything, so
                            the date comes back — on the row, as one short
                            figure rather than a column of eight identical ones.
                          */}
                          {bucket === "earlier" ? (
                            <span className="num shrink-0 text-[11px] text-muted-foreground">
                              {shortDate(entry.at, now)}
                            </span>
                          ) : null}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </section>

          {/*
            The one durable object on this page, so it is the one card. On a
            warm ground a white card is separation enough — see § Design.
          */}
          <section>
            <SectionHeading
              title="Saved profiles"
              hint="Pinned for a quick re-query."
              action={
                <Link to="/saved" className="text-xs text-primary hover:underline">
                  All →
                </Link>
              }
            />
            {saved.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Save a profile to pin it here for quick refreshes.
              </p>
            ) : (
              <ul className="overflow-hidden rounded-xl border border-border bg-card">
                {saved.slice(0, 4).map((entry) => (
                  <li key={entry.entityId} className="border-t border-border first:border-t-0">
                    <Link
                      to="/profile/$entityId"
                      params={{ entityId: entry.entityId }}
                      className="spring flex items-center justify-between gap-3 px-3.5 py-3 transition-[background-color] hover:bg-muted/60"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm text-foreground">
                          {entry.displayName}
                        </span>
                        <span className="num mt-0.5 block text-[11px] text-muted-foreground">
                          Verified {relativeTime(entry.lastCheckedAt, now)}
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="num block text-base font-semibold text-foreground">
                          {entry.assetCount}
                        </span>
                        <span className="block text-[11px] text-muted-foreground">records</span>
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

/**
 * The unfinished job — the only urgent thing on this page, and the only block
 * that keeps the accent card.
 *
 * It carries a real progress figure because it HAS one: every `ResearchStep`
 * records its own state, so "3 of 5 steps" is counted rather than interpolated.
 * That is the same rule `ResearchProgress` follows for the bar it refuses to
 * put a percentage on — a figure prop displays is one prop measured.
 *
 * `needs-attention` is not `running`, and the card says which. The old one read
 * "Resume research" for both, so a job that had STOPPED presented as a job
 * still going.
 */
function OpenJobCard({ job, now }: { job: ResearchJob; now: Date }) {
  const done = job.steps.filter((s) => s.state === "complete").length;
  const stalled = job.state === "needs-attention";

  return (
    <section className="mt-8">
      <Link
        to="/research/$researchId"
        params={{ researchId: job.id }}
        className={cn(
          "spring block rounded-xl border p-4 transition-[background-color,border-color]",
          stalled
            ? "border-warning/40 bg-warning/8 hover:border-warning/60"
            : "border-primary/30 bg-accent hover:border-primary/50",
        )}
      >
        <div className="flex items-baseline justify-between gap-3">
          <span
            className={cn(
              "label-eyebrow",
              stalled ? "text-warning-foreground" : "text-accent-foreground",
            )}
          >
            {stalled ? "Research needs attention" : "Unfinished research"}
          </span>
          <span
            className={cn(
              "num shrink-0 text-[11px]",
              stalled ? "text-warning-foreground" : "text-accent-foreground",
            )}
          >
            {relativeTime(job.createdAt, now)}
          </span>
        </div>

        <div className="mt-1.5 flex items-center justify-between gap-3">
          <span className="min-w-0 truncate text-[15px] font-semibold text-foreground">
            {job.query}
          </span>
          <span
            className={cn(
              "shrink-0 text-[13px] font-semibold",
              stalled ? "text-warning-foreground" : "text-primary",
            )}
          >
            {stalled ? "Review →" : "Resume →"}
          </span>
        </div>

        <div className="mt-3 flex items-center gap-2">
          <div className="flex min-w-0 flex-1 gap-1" aria-hidden>
            {job.steps.map((step) => (
              <span
                key={step.id}
                className={cn(
                  "spring h-1 flex-1 rounded-full transition-[background-color]",
                  step.state === "complete"
                    ? stalled
                      ? "bg-warning"
                      : "bg-primary"
                    : step.state === "failed"
                      ? "bg-warning/60"
                      : "bg-primary/20",
                )}
              />
            ))}
          </div>
          <span
            className={cn(
              "num shrink-0 text-[11px]",
              stalled ? "text-warning-foreground" : "text-accent-foreground",
            )}
          >
            {done} of {job.steps.length} steps
          </span>
        </div>
      </Link>
    </section>
  );
}
