import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ImageUp, Search as SearchIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { AdvancedSearch, SearchOutcome } from "@/components/prop/AdvancedSearch";
import { AppShell } from "@/components/prop/AppShell";
import { ArticlePick } from "@/components/prop/ArticlePick";
import {
  OpenJobList,
  RecentResearchList,
  SavedProfileList,
} from "@/components/prop/research-lists";
import {
  partitionCandidates,
  readCompanySearch,
  restLabel,
} from "@/components/prop/candidate-view";
import { Drawing } from "@/components/prop/LogoResults";
import { LogoRun } from "@/components/prop/LogoRun";
import {
  Panel,
  PendingBar,
  SectionHeading,
  SegmentedControl,
  Wordmark,
} from "@/components/prop/primitives";
import { BrandPatents } from "@/components/prop/BrandPatents";
import { PatentSubject } from "@/components/prop/PatentSubject";
import { ArticleCitations } from "@/components/prop/ArticleCitations";
import { describeBrandOwner, readBrandOwner } from "@/services/live/brand-owner";
import { MarkLandscape } from "@/components/prop/MarkLandscape";
import { EuLandscape } from "@/components/prop/EuLandscape";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Candidate, OpenSearch, ResearchJob } from "@/domain/types";
import { cn } from "@/lib/utils";
import {
  useAdvancedSearch,
  useCandidates,
  useArticleSubject,
  useEuLandscape,
  useMarkLandscape,
  useMarkLandscapes,
  useMarkSuggestions,
  useArticleIdentifiers,
  useBrandPatents,
  usePatentSubject,
  useSourceStatus,
} from "@/hooks/use-ip-data";
import { recordSearchEvent } from "@/services/admin/admin";
import { usePullToSearch } from "@/hooks/use-pull-to-search";
import { useStoreSnapshot } from "@/hooks/use-store-snapshot";
import { DAY_BUCKET_LABEL, groupByDay, relativeTime, shortDate } from "@/services/display";
import { DROP_ACCEPT, readDroppedFiles, type FileIntent } from "@/services/file-intent";
import { createResearchJob } from "@/services/research";
import { readArticleUrl } from "@/services/article-intent";
import { narrowToExact } from "@/services/mark-landscape";
import {
  companyFromDomain,
  pathFrom,
  readIntent,
  registrableDomain,
  searchSubject,
  suggestable,
  type SearchIntent,
} from "@/services/search-intent";
import {
  closeSearches,
  listJobs,
  listOpenSearches,
  listRecent,
  listSaved,
  openSearch,
  pushRecent,
  removeJobs,
  removeRecent,
} from "@/services/store";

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
    /*
      COERCED, NOT TYPE-GUARDED, AND THAT IS THE FIX.

      The router JSON-parses each search value, so `/?q=98029846` arrives as the
      NUMBER 98029846 — and a guard of `typeof === "string"` is exactly what let
      it through as one: it made `q` a value this function never returns, so
      every consumer downstream still received the number and `readIntent` threw
      on `input.trim`. The whole route rendered nothing.

      A SERIAL NUMBER IS THE CASE THAT BREAKS, which is what makes it worth a
      comment. `?q=` is what makes a search shareable, a serial is one of the
      four things the universal input takes, and the landing page's own example
      chip is `98029846` — so the shared link for one of prop's headline inputs
      was the one that died. `?q=007` survived only because JSON cannot parse a
      leading zero, which is the kind of accident that hides a bug for a while.

      Coerced from primitives only: an object or an array in `q` is not a query
      somebody typed, and `String({})` would search for "[object Object]".
    */
    const raw = search["q"];
    const q =
      typeof raw === "string" || typeof raw === "number" || typeof raw === "boolean"
        ? String(raw).trim()
        : "";
    return q ? { q } : {};
  },
  /*
    A SHARED SEARCH IS NOT THE LANDING PAGE, AND ITS CARD SHOULD NOT SAY IT IS.

    The landscape's share control hands out `/?q=Staytooned`, and every one of
    those links previewed as the site's own front-door card — the same title and
    the same sentence as a link to `/`. A recipient could not tell one shared
    search from another, or from somebody simply sending them the product.

    The term is IN THE URL, so this costs no request and asserts nothing: it
    names what was searched and stops short of any count, because the counts are
    retrieved in the browser and a card cannot promise a number it has not read.
  */
  head: ({ match }) => {
    const q = typeof match.search.q === "string" ? match.search.q.trim() : "";
    if (!q) {
      return {
        meta: [
          { title: "Bird — research and quantify intellectual property" },
          {
            name: "description",
            content:
              "Search a company, person, brand, product, trademark or patent — or paste a web address, a serial number, or drop a logo. Bird reads what you gave it, retrieves register records, normalizes them and returns a quantified IP profile with clickable supporting evidence.",
          },
          { property: "og:title", content: "Bird — research and quantify intellectual property" },
          {
            property: "og:description",
            content:
              "Search a company, brand, trademark or patent and get a normalized, quantified IP profile.",
          },
        ],
      };
    }

    const title = `“${q}” on the US register — Bird`;
    const description = `Every US trademark reading “${q}”, with the status of each, from the register records behind it.`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
      ],
    };
  },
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
  { query: "buc-ees.com", note: "Web address — Bird searches the company the domain names" },
  { query: "98029846", note: "A USPTO serial number — opens that record" },
  { query: "Halcyon", note: "Ambiguous — several unrelated companies share the name" },
] as const;

/** Stable identity, so an unused multi-term query never re-subscribes. */
/**
 * Which registers a search answers from.
 *
 * `both` runs the mark landscape and the OWNER route into the patent register
 * — one natural answer from each. `patent` additionally runs the TITLE search,
 * which is the speculative channel: it finds subjects rather than names, so it
 * is worth a rate-limited call when somebody has said "patents" and not on
 * every search. `trademark` spends nothing on patents at all.
 */
type RegisterChoice = "both" | "patent" | "trademark";

/*
  PATENTS, ALL, TRADEMARKS — and the order is the reason "All" is in the
  middle. It is the widening option between the two narrow ones, so it sits
  between them rather than at an end, and a reader moving off the default
  passes through it. "Both" named a count; "All" names the coverage, and it
  stays right whatever a later register adds.
*/
const REGISTER_OPTIONS = [
  { value: "patent", label: "Patents" },
  { value: "both", label: "All" },
  { value: "trademark", label: "Trademarks" },
] as const satisfies ReadonlyArray<{ value: RegisterChoice; label: string }>;

const NO_TERMS: string[] = [];
const NO_CHECKS: OpenSearch[] = [];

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

  /*
    WHICH REGISTERS TO ANSWER FROM — a statement, where the qualifier was a
    guess. "iPod design patents" is prop reading an intention out of a trailing
    word, which works for the phrasings it knows and says nothing about the
    rest: "patents held by Apple" is deliberately left alone. A control removes
    the parsing problem entirely, and it turns a reinterpretation the reader
    could only READ into one they can flip back.

    BOTH IS THE DEFAULT, because "show both and do not decide" is the rule the
    landscape already follows by rendering above entity resolution rather than
    instead of it. A default of one register would be prop making exactly the
    choice it refuses to make everywhere else.
  */
  /*
    TRADEMARKS IS THE DEFAULT, WHICH REVERSES A RULE THIS FILE USED TO HOLD.

    It was `both`, on the argument that a default of one register would be Bird
    making the choice it refuses to make everywhere else. That argument was
    about a VERDICT — the landscape renders above entity resolution rather than
    choosing between them, and it still does. A default is not a verdict: it is
    where a search starts, and "All" is one tap away in the middle of the
    control.

    What it costs is real and worth knowing: `wantsPatents` is false under
    `trademark`, so an unqualified search no longer runs the owner route into
    the patent register. Entity resolution still counts a candidate's patent
    filings, so the number is still on the screen — it is the RECORDS that wait
    for a tap.
  */
  const [registers, setRegisters] = useState<RegisterChoice>("trademark");
  const [submitted, setSubmitted] = useState<SearchIntent | undefined>(
    /*
      A link that carries a query runs it. Landing on a box someone has to press
      again would make the link a suggestion rather than a search.

      Seeded here as well as in the effect below so the first paint already
      shows the search rather than the empty hero — the effect then re-applies
      it, which is what runs the side effects the initialiser cannot.
    */
    q ? readIntent(q) : undefined,
  );
  /**
   * The `?q=` value already applied, so the sync effect below can tell a link
   * navigation from `start()`'s own write. See that effect for why.
   */
  const appliedQuery = useRef<string | undefined>(undefined);
  const [dropped, setDropped] = useState<FileIntent | undefined>();
  const [dragging, setDragging] = useState(false);
  const [showAllCandidates, setShowAllCandidates] = useState(false);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const comboRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  /*
    Pointing at anything outside the box closes the list — the intention the
    blur handler was standing in for, without catching the keyboard's dismiss
    key on the way past.

    `pointerdown` rather than `click`: on a touch screen a click arrives after
    the scroll/tap sequence resolves, so a list that closed on `click` stayed up
    through a whole flick of the page underneath it.
  */
  useEffect(() => {
    if (!suggestOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const node = comboRef.current;
      if (node && event.target instanceof Node && !node.contains(event.target)) {
        setSuggestOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [suggestOpen]);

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
  /*
    THE EU REGISTER, ASKED THE SAME QUESTION AT THE SAME TIME. Its own query,
    its own count, never added to the US one — an EU mark and a US mark are two
    rights and invariant 4 links counterparts rather than merging them.
  */
  const { data: euLandscape, isPending: euPending } = useEuLandscape(entityQuery);
  // Partitioned here rather than at render: the patent panels below decide what
  // to retrieve from whether resolution reached exactly one company.
  const { lead: leadCandidates, rest: restCandidates } = partitionCandidates(candidates ?? []);

  /*
    A SUBJECT SEARCH, but only when the input NAMED patents. The reading under
    the box already says the qualifier was seen; this is prop acting on it
    rather than only explaining it. Running it on every name search would spend
    a rate-limited call to answer a question nobody asked.
  */
  const wantsPatents = registers !== "trademark" && entityQuery.length > 0;
  const patentTerm = wantsPatents ? entityQuery : "";

  /*
    THE TITLE SEARCH IS THE SPECULATIVE CHANNEL, so it runs only when patents
    were actually asked for. It answers a SUBJECT — "secure communication of
    network traffic" — and a product name usually appears in no title at all,
    so spending a rate-limited call on it under `both` would buy an empty panel
    on most searches.
  */
  const subjectTerm = registers === "patent" ? patentTerm : "";
  const { data: patentSubject, isPending: patentsPending } = usePatentSubject(
    subjectTerm,
    subjectTerm.length >= 2,
  );

  /*
    AND THE OTHER CHANNEL, WHICH IS THE ONE THAT ACTUALLY ANSWERS THE QUERY.
    A title search finds SUBJECTS; "iPod" is a PRODUCT, and a design patent is
    titled by the article it covers, so no title carries the word. The owner
    route goes around that — and the owner is read from the landscape already
    in the cache, so it costs no request and every figure in the sentence prop
    prints is one printed again further down the page.

    `readBrandOwner` returns nothing when no owner dominates, and that is prop
    declining to decide which company a word means rather than a failure.
  */
  const brandOwner = landscape && patentTerm ? readBrandOwner(landscape) : undefined;

  /*
    AND WHEN THE INPUT IS THE COMPANY'S OWN NAME, THE LANDSCAPE HAS NOTHING TO
    SAY. `readBrandOwner` reaches a company through the marks reading a BRAND —
    IPOD to Apple — which is the right route for a product name and the wrong
    one for a corporate name: searching "AAA Internet Publishing Inc" found zero
    marks reading it, so no owner dominated, so no patents were shown. The
    screen led with "No US patent application has this in its title" and
    "0 marks", and the answer — eleven US patent applications — was sitting
    inside a candidate card below both of them, uncounted and one tap away, on
    the day that company's patent was in the news.

    ENTITY RESOLUTION ALREADY HELD IT. It searches the patent register BY
    APPLICANT, so a candidate's own record hint is a count of that company's
    filings; prop knew the number and did not show the records.

    EXACTLY ONE STRONG CANDIDATE, AND THAT BOUND IS INVARIANT 8. "Companies
    sharing a word stay separate: entity resolution offers each and the user
    picks." Two STRONG matches means two companies and prop does not choose
    between them — but one exact match on the owner name is not a choice, it is
    the answer, and the candidate list stays on screen underneath either way.

    It counts the HIGH matches only. A weaker candidate is a company that merely
    mentions the words, and a search that turns up one exact owner and a tail of
    those is not ambiguous — the tail is what the fold underneath is for.
  */
  /*
    WHAT THE SEARCH TURNED OUT TO BE ABOUT. The rules live in
    `readCompanySearch` where they can be asserted without a register: a legal
    form settles it deterministically, an empty landscape settles it after the
    walk, and one exact owner match is opened rather than offered.
  */
  const { companySearch, owner: resolvedCompany } = readCompanySearch(
    submitted?.organisation ?? false,
    landscape?.marks.length,
    leadCandidates,
  );
  const resolvedOwner = patentTerm || companySearch ? resolvedCompany : undefined;

  /*
    ONE EXACT MATCH IS NOT A CHOICE, SO IT IS OPENED RATHER THAN OFFERED.

    Guarded by a ref rather than by the render, so a re-render on the same
    search cannot fire it twice, and keyed by the query so the next search can
    open its own.
  */
  const openedFor = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!companySearch || !resolvedCompany) return;
    if (openedFor.current === entityQuery) return;
    openedFor.current = entityQuery;
    startResearch(resolvedCompany, submitted?.raw ?? entityQuery);
    // `startResearch` navigates and is stable for the life of this component.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companySearch, resolvedCompany, entityQuery]);

  /*
    THE TEST IS `leading`, NOT THE READING. `readBrandOwner` ALWAYS returns a
    `BrandOwnerReading` — it carries the counts it weighed even when nothing
    dominated — so branching on the reading itself sent every leaderless search
    down the landscape path, where `describeBrandOwner` correctly returns
    nothing and the panel then had no basis to render with. The owner resolved,
    the sentence did not, and the gate needs both.
  */
  const landscapeOwner = brandOwner?.leading;
  const brandOwnerName = landscapeOwner?.name ?? resolvedOwner?.title;
  const brandBasis = landscapeOwner
    ? describeBrandOwner(brandOwner, patentTerm)
    : resolvedOwner
      ? /*
          A DIFFERENT SENTENCE, BECAUSE IT IS A DIFFERENT ARGUMENT. The
          landscape route earns its company from counted marks and prints the
          two counts it acted on; this one is the register's own applicant name
          matching what was typed, so it says that and nothing more.
        */
        `The US patent register records this applicant under the name searched. ${resolvedOwner.matchReason}`
      : undefined;
  const { data: brandPatents, isPending: brandPatentsPending } = useBrandPatents(
    brandOwnerName,
    submitted?.patentKind,
  );

  /*
    A comma list is several searches, each keeping its own result. Merging them
    would combine unrelated entities, which prop never does on its own.

    EACH ONE IS A MARK SEARCH, NOT A COMPANY SEARCH. It ran owner resolution
    per term and nothing else, so "icq, America online, aim" came back as three
    lists of OWNERS. Nobody typing that is asking which corporation to open — they typed
    brand words, lowercase, with no legal form, and the question written into
    that input is whether those NAMES are taken. prop already held the rule for
    a single term; the list branch never learned it.
  */
  const listTerms = submitted?.kind === "list" ? submitted.terms : NO_TERMS;
  const listResults = useMarkLandscapes(listTerms);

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

  /*
    AND THE PAGE ITSELF, FOR IDENTIFIERS ONLY. The address named the DEFENDANT
    in the story that produced this — the plaintiff and the patent number were
    in the body — so prop reads the page for register numbers and confirms each
    one. It never lifts a party or a claim out of prose: see
    `article-identifiers.ts` for why that narrowing is the safety.
  */
  const { data: articleIds, isPending: articleIdsPending } = useArticleIdentifiers(
    submitted?.kind === "article" ? submitted.raw.trim() : "",
    submitted?.kind === "article",
  );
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

  /*
    One instant for the whole render, so two rows on the same screen cannot
    disagree about what "yesterday" means. Recomputed each pass on purpose —
    "14 minutes ago" should age. Safe to read the clock here because every list
    below comes from `useStoreSnapshot`, whose server snapshot is empty, so none
    of these strings exists during SSR to hydrate against.
  */
  const now = new Date();

  /*
    The serial lookup, in one place because TWO paths reach it and only one of
    them used to.

    A serial is a record, not an entity, so it is a MUTATION rather than a
    query — it runs when someone asks, not whenever a component mounts. That is
    right for a typed search and it is what broke a shared link: the initial
    state above sets `submitted` straight from `?q=` without going through
    `start()`, so a `/?q=98029846` link printed "Read as a USPTO serial number.
    Opening that record directly." over an empty page and opened nothing. The
    comment on that initial state states the rule — "a link that carries a query
    runs it" — and the serial branch was the one case that did not.

    An entity `?q=` never had the problem because candidate resolution is a
    QUERY and runs itself off `submitted`.
  */
  const runSerialLookup = (serial: string) =>
    serialSearch.mutate({ query: serial, mode: "serials", filters: {}, perMark: 10 });

  /**
   * The wordmark: back to an empty search, with the box already focused.
   *
   * `focus()` FIRST, before any state change, and never in an effect. iOS
   * refuses to focus an input and raise the keyboard outside a user gesture,
   * and the activation window closes the moment the handler yields — which is
   * exactly what `usePullToSearch` documents and why it calls `focus()`
   * synchronously inside its own touch handler. A `<Link to="/">` cannot do
   * this at all: the route does not remount when it navigates to itself, so
   * the results stay on screen and nothing ever takes focus.
   *
   * The input is mounted on every state this page has, so focusing it before
   * the clear cannot land on an element that is about to be replaced.
   */
  function goHome() {
    searchRef.current?.focus();

    // Claimed before the navigate, like `start()` does, so the sync effect
    // recognises this as prop's own write rather than an arrival to act on.
    appliedQuery.current = "";
    setQuery("");
    setSubmitted(undefined);
    setDropped(undefined);
    setSuggestOpen(false);
    setShowAllCandidates(false);

    /*
      The URL goes back too. Clearing the state while `?q=buc-ees.com` stays in
      the address bar leaves a link that reopens the search somebody just
      dismissed — and `?q=` is what makes a search shareable, so a stale one is
      a wrong answer to anybody it is sent to.
    */
    void navigate({ to: "/", search: {}, replace: true });
  }

  /**
   * Runs a search. `syncUrl` is false only when the URL is already the source.
   *
   * `?q=` IS WHAT MAKES A SEARCH SHAREABLE, and typing one never wrote it. The
   * address bar kept whatever the last link had put there, so a reader who
   * typed something and then pressed Share sent a link to a different search —
   * and, worse, a recent-research row for the query already in the URL became a
   * link to the value it already had, which navigates nowhere at all.
   */
  function start(intent: SearchIntent, { syncUrl = true } = {}) {
    // Set BEFORE navigating, so the effect below recognises its own write and
    // does not run every side effect a second time.
    appliedQuery.current = intent.raw.trim();
    /*
      THE TYPED QUALIFIER MOVES THE CONTROL RATHER THAN BYPASSING IT, so the
      reinterpretation is visible as a state somebody can change instead of a
      sentence they can only read. `start` is the single place a search begins —
      a `?q=` arrival routes through it too — so this is the one place it needs
      to happen.
    */
    setRegisters(intent.asset === "patent" ? "patent" : "trademark");
    if (syncUrl) void navigate({ to: "/", search: { q: intent.raw }, replace: true });

    /*
      RECORDED HERE, AND NOT AWAITED.

      `start` is every route into a search — typing, a chip, a `?q=` link, a
      re-run as typed — so it is the one place a search can be counted once.
      The call is deliberately floated: an events table is something prop keeps
      for its own benefit, and no failure of it may become a failure of the
      thing the visitor actually asked for. The handler swallows its own errors
      too; this `catch` is only for the transport.

      The KIND is what `readIntent` already decided, deterministically, before
      any of this ran — so recording it costs nothing and invents nothing.
    */
    void recordSearchEvent({ data: { kind: intent.kind, term: intent.query } }).catch(() => {});

    /*
      AND KEPT IN THIS BROWSER'S OWN HISTORY, which it was not.

      `pushRecent` used to be called from exactly one place — picking a company
      out of the candidate list — so "recent research" was really "recent
      COMPANIES", and a term search, a serial lookup or a pasted article left
      nothing behind at all. Somebody who had searched a dozen names and opened
      one profile saw a history of one row, which reads as the feature being
      broken rather than as it meaning something narrower than its heading.

      `unsupported` is the one kind not kept: it is the branch prop takes when
      it has READ an address and refuses to search it, so the row would link to
      a refusal. The same reason the events table counts that kind and does not
      store its term.

      A row written here carries no `entityId`, so it re-runs the search. If the
      same search later reaches a company, `pushRecent` replaces this row rather
      than sitting above it.
    */
    /*
      `raw`, NOT `query` — what was typed, not what prop made of it.

      They differ for exactly the inputs a history most needs to be readable
      for: `buc-ees.com` searches the register for "buc ees", so a row storing
      `query` would say "buc ees" about a search nobody typed those words into.
      `raw` also re-runs correctly, because `?q=buc-ees.com` reads as a URL
      again and derives the same term — where `?q=buc ees` would be an ordinary
      name search that happens to look similar.
    */
    const typed = intent.raw.trim();
    if (intent.kind !== "unsupported" && typed) {
      pushRecent({ query: typed, at: new Date().toISOString(), subject: searchSubject(intent) });
    }

    /*
      A BULK CHECK IS A TO-DO LIST, so it gets an open card rather than only a
      history row.

      Eight brand names is eight answers and nobody reads eight in one sitting.
      All it used to leave behind was a recent row reading the raw comma string
      — no label, no count, nothing saying it stood for several searches — which
      sat under a properly-labelled research job looking like the broken one.

      Only a LIST. A single name is one answer on one screen and already
      re-runnable from its history row; a card for every search anybody ever ran
      is the column of yellow the job list was already redesigned to avoid.
    */
    if (intent.kind === "list") openSearch(typed, intent.terms);

    setSubmitted(intent);
    setDropped(undefined);
    // A new query gets a fresh fold. Leaving it open carries one search's
    // "show everything" decision onto the next one's result set.
    setShowAllCandidates(false);
    setSuggestOpen(false);

    if (intent.kind === "serial") runSerialLookup(intent.query);

    /*
      A PATENT NUMBER OPENS THE PATENT, rather than being answered on this
      screen. Every other kind here is a SEARCH — a landscape, a candidate list,
      a subject sweep — and this one is a single record with a page of its own
      that already loads on the server, shows the published drawing and shares
      as a link. Answering it inline would be a second copy of that page.
    */
    if (intent.kind === "patent") {
      void navigate({
        to: "/patent/$applicationNumber",
        params: { applicationNumber: intent.query },
      });
    }
  }

  /*
    `?q=` IS READ ON EVERY CHANGE, NOT ONCE AT MOUNT — and that is the whole of
    this bug.

    The landing route does not remount when it navigates to itself, so a
    `<Link to="/" search={{ q }}>` changes the address bar and nothing else:
    `submitted` is set in the `useState` INITIALISER, which runs once. Every
    recent-research row without an `entityId` is exactly that link, so tapping
    "Icq" put `/?q=Icq` in the URL and left the reader looking at an empty hero.
    Measured before the fix: the URL changed and the landscape count was 0.

    It is the same trap `goHome` already documents from the other side — a link
    home cannot reset this page for the same reason — and the same root as the
    two `?q=` bugs before it, where a serial and a list each skipped the side
    effects because `start()` was never reached.

    So this effect IS the arrival path, for the first render and every later
    one: it re-runs `start()`, which is the single place a search is counted,
    recorded, and turned into whatever it needs to become.

    `appliedQuery` is what keeps the loop closed. `start()` writes it before it
    navigates, so its OWN url change comes back here and is skipped — otherwise
    typing a serial would fire the lookup twice and every search would be
    counted twice.
  */
  useEffect(() => {
    const next = (q ?? "").trim();
    if (appliedQuery.current === next) return;
    appliedQuery.current = next;

    if (!next) {
      // `?q=` cleared — by `goHome`, or by the back button landing on a bare
      // `/`. The page has to empty out to match, or the URL and the screen
      // disagree about what is being searched.
      setQuery("");
      setSubmitted(undefined);
      setDropped(undefined);
      setShowAllCandidates(false);
      setSuggestOpen(false);
      return;
    }

    setQuery(next);
    start(readIntent(next), { syncUrl: false });
    // `start` is redefined every render and stable in behaviour; re-running on
    // its identity would fire a search on every keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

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
      // Who was reached. Without it every job on the list is labelled with what
      // was typed, and "Pixate" reaches about twenty different companies.
      candidate.title,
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

  /*
    Pull down at the top to reach the box. `autoFocus` below covers the desktop
    and does nothing on iOS, which will not raise a keyboard without a gesture —
    so on the device where the reach is actually awkward, this is the only thing
    that works. A shortcut, never the affordance: the box is still right there.

    Switched off once a search is running: the box has moved to the top of a
    page of results by then, and a keyboard arriving over them is an
    interruption rather than a shortcut.
  */
  const pull = usePullToSearch(searchRef, !searching);
  const showResults = entityQuery !== "" && !isFetching && candidates !== undefined;
  const lead = leadCandidates;
  const rest = restCandidates;
  const showSuggestions = suggestEnabled && query.trim().length >= 2 && suggestions.length > 0;
  const droppedImages = dropped?.images ?? [];

  return (
    // No header bar and no footer here. The landing states its own coverage
    // through `CoverageNote`, so the footer's disclosure is duplicated rather
    // than lost — see the trailing note below, which keeps it on screen once
    // results push the hero copy away.
    /*
      THE LANDING IS PAPER, AND THE DARK IS RESERVED FOR A FIGURE.

      This page was the instrument for a while — the whole empty landing on the
      void — on the argument that it holds no register prose. That was true and
      it was the wrong conclusion: the rule is that the dark is where a NUMBER
      is, and an empty search box is not a number. It is the first thing anybody
      sees, it is mostly room, and room reads as room on paper.

      So the dark now appears exactly twice, both times under a figure: the
      landscape verdict and the profile metrics. Nothing else earns it.
    */
    <AppShell chrome="minimal" home={searching ? goHome : "none"}>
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
          "spring-snappy mx-auto w-full max-w-2xl rounded-3xl transition-colors",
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
          className={cn(
            // `relative` so the pull hint below anchors here rather than
            // escaping to the viewport.
            "relative",
            searching
              ? "flex flex-col gap-4 border-b border-border pb-5"
              : "flex min-h-[46vh] flex-col items-center justify-center gap-8 pt-10 text-center sm:min-h-[58vh] sm:gap-10 sm:pt-16",
          )}
        >
          {/*
            THE HINT ONLY EXISTS WHILE THE GESTURE IS HAPPENING, so it costs
            nothing at rest and still makes an invisible shortcut discoverable —
            which is the difference between a gesture people use and one only
            its author knows about. `aria-hidden` because the real control is the
            labelled input below it; a screen reader announcing a touch-only
            affordance would be describing something its user cannot perform.

            Opacity tracks the finger rather than transitioning, so this is
            direct manipulation and not an animation — nothing for reduced
            motion to suppress.
          */}
          {pull.progress > 0 ? (
            <p
              aria-hidden
              className="num absolute inset-x-0 top-0 text-center text-[11px] text-muted-foreground"
              style={{ opacity: Math.min(1, pull.progress * 1.6) }}
            >
              {pull.progress >= 1 ? "Release to search" : "Pull to search"}
            </p>
          ) : null}

          {searching ? null : (
            <div>
              <Wordmark className="text-6xl sm:text-7xl" />
              <p className="mt-5 text-[0.9375rem] text-muted-foreground">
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
            <div className="relative" ref={comboRef}>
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
                  ref={searchRef}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setSuggestOpen(true);
                  }}
                  onFocus={() => setSuggestOpen(true)}
                  /*
                    NO `onBlur` HANDLER, AND THAT IS THE FIX.

                    It used to close the list 120ms after the input lost focus,
                    which meant the iOS keyboard's own dismiss key closed it —
                    and dismissing the keyboard is exactly what someone does to
                    SEE a list the keyboard is covering. The gesture for reading
                    the suggestions destroyed them.

                    Closing is now tied to an intention: picking a suggestion,
                    pressing Escape, or pointing at something else on the page.
                    A blur is not one of those; it happens for reasons that have
                    nothing to do with wanting the list gone.
                  */
                  onKeyDown={(e) => {
                    if (e.key === "Escape") setSuggestOpen(false);
                  }}
                  onPaste={(e) => {
                    // Pasting a screenshot is the same request as dropping one.
                    if (e.clipboardData.files.length > 0) {
                      e.preventDefault();
                      void acceptFiles(e.clipboardData.files);
                      return;
                    }

                    /*
                      A LIST PASTED ONE NAME PER LINE, AND THE FIELD WAS ABOUT
                      TO DESTROY IT.

                      A single-line `<input>` replaces every newline with a
                      SPACE — measured in Chromium against this field, where

                        "Fark\nGeocities\n…\nAsk jeeves\nLive journal"

                      arrived as "Fark Geocities … Ask jeeves  Live journal".
                      That is not a formatting loss, it is the term boundaries
                      going: flattened to spaces, `Ask jeeves` is the same shape
                      as `Excite Delicious`, and nothing downstream — no rule
                      and no model — can tell one name from two. The one place
                      the boundaries still exist is HERE, in the clipboard's own
                      text, before the browser sanitizes it.

                      So the newlines become the separator `readIntent` already
                      reads, and the reader SEES the comma list in the box: the
                      reinterpretation is on screen before it runs and stays
                      correctable after, which is the contract every other
                      reading on this page honours. Nothing is re-spelled and
                      nothing is re-capitalised — the terms are the lines,
                      trimmed, in the order they were written.
                    */
                    const pasted = e.clipboardData.getData("text/plain");
                    if (!/[\r\n]/.test(pasted)) return;

                    const lines = pasted
                      .split(/[\r\n]+/)
                      .map((line) => line.trim())
                      .filter(Boolean);
                    if (lines.length < 2) return;

                    /*
                      Spliced at the SELECTION rather than replacing the box,
                      because a paste is an insertion everywhere else and a
                      control that behaves differently on one input is one
                      somebody stops trusting. On the ordinary case — an empty
                      field — the two are the same thing.
                    */
                    e.preventDefault();
                    const field = e.currentTarget;
                    const from = field.selectionStart ?? field.value.length;
                    const to = field.selectionEnd ?? from;
                    setQuery(field.value.slice(0, from) + lines.join(", ") + field.value.slice(to));
                    setSuggestOpen(false);
                  }}
                  /*
                    TWO CLAUSES, NOT THREE, BECAUSE THE THIRD NEVER FIT. The
                    placeholder read "Search a name, paste a link, or drop a
                    logo" and the field clipped it at "or drop a" — mid-phrase,
                    with no ellipsis, on the first thing anybody sees. The bar
                    spends 96px of its right edge on the upload and search
                    controls (`pr-24`), so the text has about 250px at 390px
                    wide and less at the 320px this product supports.

                    The dropped-logo route is not lost: the upload glyph inside
                    the bar IS that affordance, and the line under the box names
                    it where it can be read whole. A placeholder that has to be
                    truncated to fit was describing a control sitting next to it.

                    AND THE LENGTH IS MEASURED AT 320px, NOT AT THE WIDTH IT
                    HAPPENS TO BE READ AT. Measured in a browser against the
                    real field: the original needs 213px and has 170px at
                    320px, 210px at 360px and 240px at 390px — so it clipped on
                    two of the three widths this product supports, and a first
                    shortening to "…or paste a link" still needed 213px and
                    still clipped on two. This one needs 156px, which clears
                    the narrowest case by 14px — real slack for a font stack
                    that resolves differently on every platform.
                  */
                  placeholder="Search a name or link"
                  /*
                    The native search-clear control is hidden, not styled.
                    Chromium draws it inside the text area rather than in the
                    padding, so at 320px it sat on top of the last character of
                    a pasted URL — and it duplicates the two controls to its
                    right, which are the ones this page actually needs.
                  */
                  /*
                    A PILL, AND IT IS THE ONE FIELD IN BIRD THAT IS.
                    See § One radius — `rounded-full` is reserved for circles
                    and this is the named exception, because the shape IS the
                    object here rather than a style on a rectangle.
                    `pl-6` rather than `pl-5`: the text has to clear the curve.
                  */
                  className="h-14 truncate rounded-full pl-6 pr-24 text-base shadow-panel [&::-webkit-search-cancel-button]:appearance-none"
                  autoComplete="off"
                  autoFocus={!searching}
                  type="search"
                  role="combobox"
                  aria-expanded={showSuggestions}
                  aria-controls="mark-suggestions"
                />
              </label>

              <div className="absolute right-2 top-2 flex items-center gap-1">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label="Check a logo image"
                  title="Check a logo — an image, several, or a ZIP of them"
                  className="size-10 rounded-full text-muted-foreground"
                  onClick={() => fileRef.current?.click()}
                >
                  <ImageUp />
                </Button>
                {/* The one action on the page — see the `ink` variant. */}
                <Button
                  type="submit"
                  size="icon"
                  variant="ink"
                  aria-label="Research"
                  className="size-10 rounded-full shadow-none"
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
                        /*
                          `onClick`, not `onMouseDown`. Mouse-down was chosen to
                          beat the blur handler that used to close this list;
                          with that gone, click is the right event — it is the
                          one a touch screen and a keyboard both produce.
                        */
                        onClick={() => runSearch(suggestion.owner)}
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

            {/*
              It appears once a search is on screen, not before. Empty, the
              landing page is a box and a wordmark; a control offering to narrow
              a search nobody has run yet is a decision asked for too early.
            */}
            {searching ? (
              <div className="mt-3 flex justify-center">
                {/* 44px targets, per § Design — this is a primary control on
                    the one screen the whole product opens on. */}
                {/*
                  THE SCOPE CONTROL CARRIES NO COUNT, AND IT USED TO CARRY ONE.

                  `Trademarks 120` reconciled exactly with the landscape two
                  panels down, which is what § Quantification asks — and the
                  figure was still wrong HERE. This control chooses which
                  registers to search; a number on one segment and nothing on
                  the other two reads as a result rather than a choice, and it
                  unbalanced a row whose three labels are otherwise the same
                  weight. The count belongs where it is the answer, not on the
                  switch that decides what to ask.
                */}
                <SegmentedControl
                  fill
                  value={registers}
                  options={REGISTER_OPTIONS}
                  onChange={setRegisters}
                  label="Which registers to search"
                />
              </div>
            ) : null}
          </form>

          {/*
            One link, not a panel. The landing answers "which company is this";
            advanced search answers "what does the register hold for these
            marks", and putting nine controls on a page whose point is one input
            would trade the second question for the first.

            AND IT IS FOR COMPOSING A SEARCH, NOT FOR REFINING ONE. With a
            landscape already on screen, opening this offered a SECOND search
            with its own filters, its own submit and its own list of results —
            so a reader who wanted to narrow the 120 marks in front of them got
            another 120 instead. Narrowing belongs to the list: `MarkLandscape`
            carries a `Filter` control on its own heading, which filters and
            orders the marks already counted.
          */}
          {searching ? null : <AdvancedSearch />}

          {searching ? null : (
            <div className="flex flex-wrap items-center justify-center gap-2">
              {EXAMPLES.map((example) => (
                <button
                  key={example.query}
                  type="button"
                  onClick={() => runSearch(example.query)}
                  title={example.note}
                  className="focus-ring spring-snappy rounded-lg border border-border bg-card px-3 py-1 text-xs text-muted-foreground transition-[color,border-color,transform] hover:border-border-strong hover:text-foreground active:scale-95"
                >
                  {example.query}
                </button>
              ))}
            </div>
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
                "Bird finds registered marks classified under the same design elements."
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
            <PendingBar className="mt-8" label={`Looking up serial ${submitted.query}…`} />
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
                className="mt-2 rounded-sm text-xs font-medium link"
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
          <>
            {/*
              THE CITED NUMBERS LEAD. The names below come from the ADDRESS and
              are a question; a confirmed patent number is an answer — see
              `ArticleCitations`.
            */}
            <ArticleCitations result={articleIds} isPending={articleIdsPending} />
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
          </>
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
                  className="rounded-sm text-xs font-medium link"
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
                  Bird looks marks up by their <strong className="text-foreground">serial</strong>{" "}
                  (application) number, which is a different series. The index it searches offers no
                  lookup by registration number, and treating this one as a serial would return an
                  unrelated record.
                </p>
                {/*
                  PROP DOES NOT SEND ANYBODY OFF TO SEARCH SOMEWHERE ELSE. This
                  said "Open TSDR and search {number} there, then bring its
                  serial number back here" — a link out of the product and an
                  errand, on the one screen whose job is to answer a question.
                  `RecordSheet` already settled this: the register is NAMED, so
                  a reader knows where the authoritative copy is, and prop does
                  not offer to take them there.

                  What survives is the fact a reader can act on: the record
                  exists and carries a serial, and the serial is what prop looks
                  up. The control below still searches the number as typed.
                */}
                <p className="text-xs leading-relaxed">
                  A registered mark still carries the serial number it was filed under, and that is
                  the number Bird opens a record by.
                </p>
                <button
                  type="button"
                  onClick={() => runAsTyped(submitted)}
                  className="rounded-sm text-xs font-medium link"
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
              title={`${String(listTerms.length)} names checked against the register`}
              hint="Exact matches only, and each name keeps its own count. Bird never adds them together — a mark reading one of these names says nothing about the others."
            />
            {listTerms.map((term, index) => {
              const result = listResults[index];
              const wide = result?.data ?? undefined;
              /*
                A BULK CHECK COUNTS ONLY THE EXACT MATCHES, and that is the
                narrower question the input itself asked. Measured on a real
                list: "Fark" returns 60 US marks reading the word — FARKLE,
                FARKO, FARK OFF — of which one is the name. Somebody who pasted
                seventeen brand names is asking "is this one taken", once per
                line, and 60 is the answer to a different question; stacked
                eight panels high it is eight wrong headlines.

                Narrowed in the PURE module, not here: `narrowToExact` carries
                the arithmetic and the sentences together, so the verdict, the
                bar and the caveat cannot disagree about what was counted. The
                single-term search is untouched — there the wide count IS the
                answer, and the rows and the Filter are on screen to work it.
              */
              const found = wide ? narrowToExact(wide) : undefined;
              return (
                <div key={term}>
                  {result?.isPending ? (
                    <PendingBar label={`Counting marks reading “${term}”…`} />
                  ) : result?.isError ? (
                    <div>
                      <p className="text-sm font-semibold text-foreground">{term}</p>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        This one name failed while the others returned. Nothing was retrieved for it
                        — that is a gap, not a finding about the register.
                      </p>
                    </div>
                  ) : found ? (
                    /*
                      THE SAME COMPONENT THE SINGLE-TERM SEARCH USES. A bulk
                      check that summarised its results differently would be a
                      second opinion about what a landscape says, and this
                      codebase has paid for that twice already.
                    */
                    <MarkLandscape landscape={found} compact />
                  ) : (
                    <div>
                      <p className="text-sm font-semibold text-foreground">{term}</p>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        No US mark reading “{term}” was found in the index. That is a search result,
                        not a finding that the name is free.
                      </p>
                    </div>
                  )}

                  {/*
                    OWNER RESOLUTION IS OFFERED, NEVER RUN. A name can be a
                    company as well as a mark and prop does not decide which was
                    meant — but running eight owner searches nobody asked for to
                    answer the question they did NOT type is the thing this
                    branch was doing wrong. One tap opens the full search for
                    that name, which shows both.
                  */}
                  <button
                    type="button"
                    onClick={() => runSearch(term)}
                    className="link mt-2 rounded-sm text-xs font-medium"
                  >
                    {/*
                      THE LINK COUNTS THE WIDE LANDSCAPE, because that is what
                      it opens. Printing the narrowed figure here would offer
                      to "see all 1 mark" beside a panel that has just said one
                      — a link to nothing — and lose the one number that tells
                      a reader the wider answer is worth a tap.
                    */}
                    {wide && wide.marks.length > 0
                      ? `See all ${String(wide.marks.length)} marks reading “${term}”, and the companies behind them →`
                      : `Search “${term}” on its own →`}
                  </button>
                </div>
              );
            })}
          </section>
        ) : null}

        {/* ---------- a name, or a web address ---------- */}

        {isFetching && entityQuery ? (
          <PendingBar
            className="mt-8"
            /*
              IT NAMES WHAT IS ACTUALLY BEING SEARCHED. "against both
              registers" was hardcoded and was already only true under one
              setting of the control above it — and it stopped being the
              default one. A sentence that describes a search Bird is not
              running is the same defect as a count for a request that never
              went out, in the one place a reader is watching for progress.
            */
            label={`Resolving “${entityQuery}” against the ${
              registers === "patent"
                ? "patent register"
                : registers === "trademark"
                  ? "trademark register"
                  : "registers"
            }…`}
          />
        ) : null}

        {/*
          THE MARKS COME FIRST, and the ordering is the point. Somebody typing a
          brand is usually asking whether the name is taken, not which company
          to open — and entity resolution answers the second question with a
          list whose tail is the index's fuzzy near-misses. Both are shown,
          because a term can legitimately be both a mark and a company and prop
          does not have to guess which was meant.
        */}
        {/*
          THE PATENT ANSWER LEADS, when patents are what was asked for. The
          landscape still renders below it — a word can be a subject and a mark
          at once, and prop does not have to choose — but leading with the marks
          after somebody typed "patents" answers the wrong question first.
        */}
        {patentTerm ? (
          <section className="mt-8 space-y-4">
            {/*
              THE OWNER ROUTE FIRST, because it is the one that answers a
              PRODUCT name. Title search answers a SUBJECT, and the two are
              shown together rather than chosen between — the same shape as the
              landscape rendering above entity resolution.
            */}
            {brandOwnerName && brandBasis ? (
              <BrandPatents
                term={patentTerm}
                basis={brandBasis}
                kind={submitted?.patentKind}
                result={brandPatents}
                isPending={brandPatentsPending}
              />
            ) : null}
            {/*
              ONLY WHEN THE TITLE SEARCH ACTUALLY RAN. Rendered on `patentTerm`
              it appeared under Both as well, where the query is disabled — so
              the panel printed "Not checked" about a request prop had chosen
              not to make. That is this codebase's oldest failure in its exact
              original form: a search that never ran, presented as a finding,
              and here it would read as the patent register being unreachable.
            */}
            {subjectTerm ? (
              <PatentSubject
                term={subjectTerm}
                owner={brandOwnerName}
                result={patentSubject}
                isPending={patentsPending}
              />
            ) : null}
          </section>
        ) : null}

        {/*
          THE LANDSCAPE NEVER DISAPPEARS, even under Patents, and that is not a
          hedge. The sentence above the patents — "APPLE INC. is recorded as
          owner on 25 of the 54 US marks reading iPod" — rests entirely on it,
          so taking it off the screen would leave prop asserting a link to a
          company with the evidence gone. Under Patents it FOLDS: one tap away,
          with the count still on the header, because somebody who typed "iPod
          patents" asked about patents and a full landscape above the rows
          answers the wrong question first.
        */}
        {landscape ? (
          <section className="mt-8">
            {/*
              AND IT FOLDS FOR A COMPANY SEARCH FOR THE SAME REASON IT FOLDS
              UNDER PATENTS. Somebody who typed "Helion Energy, Inc." asked
              about a company, and "No US mark has this name" above the answer
              is the wrong question first — the count stays on the header, so
              nothing goes missing.
            */}
            <MarkLandscape
              landscape={landscape}
              collapsed={registers === "patent" || companySearch}
            />

            {/*
              BESIDE IT, NOT INSIDE IT. Two registers, two counts, never one
              figure. It follows the US panel's fold for the same reason the US
              panel folds: somebody who typed "iPod patents" or a company name
              asked about something else first.
            */}
            {registers === "patent" || companySearch ? null : (
              <div className="mt-4">
                <EuLandscape landscape={euLandscape} pending={euPending} />
              </div>
            )}
          </section>
        ) : null}

        {showResults ? (
          <section className="mt-8">
            <SectionHeading
              title="Which entity should Bird research?"
              hint={
                candidates.length === 0
                  ? `Nothing matched “${entityQuery}” in the sources Bird can currently search.`
                  : `“${entityQuery}” matches ${candidates.length} candidate${candidates.length > 1 ? "s" : ""}. Pick one — Bird never combines unrelated entities on its own.`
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
                className="mb-3 rounded-sm text-xs font-medium link"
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
                      className="rounded-sm text-xs font-medium link"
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

        <OpenJobList
          className="mt-8"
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

            `min-w-0` BECAUSE A GRID ITEM WILL NOT SHRINK BELOW ITS CONTENT.
            § Design names this trap and it had landed here: a search recorded
            as "AAA Internet Publishing Inc.'s US Patent No. RE47,533" made this
            section 481px wide inside a 358px column, and the whole PAGE scrolled
            sideways — 497px against a 390px screen. The rows underneath already
            truncate, but `truncate` needs a bounded width and `min-width: auto`
            is the absence of one, so the guard has to be on the grid item.
          */}
          <section className="min-w-0">
            <SectionHeading
              title="Recent research"
              hint={
                recent.length
                  ? `${recent.length} ${recent.length === 1 ? "search" : "searches"}, on this device.`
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

          {/*
            The one durable object on this page, so it is the one card. On a
            warm ground a white card is separation enough — see § Design.
          */}
          {/* Same guard, same reason — a saved entity name is unbounded too. */}
          <section className="min-w-0">
            <SectionHeading
              title="Saved profiles"
              hint="Pinned for a quick re-query."
              action={
                <Link to="/saved" className="text-xs link">
                  All →
                </Link>
              }
            />
            {saved.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Save a profile to pin it here for quick refreshes.
              </p>
            ) : (
              <SavedProfileList saved={saved.slice(0, 4)} now={now} />
            )}
          </section>
        </div>
      </div>
    </AppShell>
  );
}
