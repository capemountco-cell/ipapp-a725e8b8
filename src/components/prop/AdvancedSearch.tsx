/**
 * The advanced trademark search.
 *
 * Folded behind one link on the landing page, because the default search
 * answers "which company is this" and this answers a different question —
 * "what does the register hold for these specific marks". Putting nine controls
 * on a page whose whole point is one input would trade the second question for
 * the first.
 *
 * WHAT THE TWO MODES ACTUALLY ARE. They are not a display preference. Mark mode
 * is one index search per mark, because searching by mark TEXT has no batch form
 * at any plan. Serial mode uses the index's real batch endpoint where the plan
 * allows it. Presenting them as one control with a toggle is only honest
 * because each states what it did with what it was given — including the
 * numbers it could not reach.
 */
import { Link } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAdvancedSearch } from "@/hooks/use-ip-data";
import { cn } from "@/lib/utils";
import type { AdvancedFilters } from "@/services/live/markbase";
import { MAX_MARKS_PER_SEARCH, parseMarkList, parseSerialList } from "@/services/live/markbase";
import { termMatchRank } from "@/services/mark-landscape";
import type { IpAsset } from "@/domain/types";
import type { LandscapeMark } from "@/services/mark-landscape";
import type { AdvancedSearchOutcome, AdvancedSearchRow } from "@/services/live/source-status";
import { assetSubtitle } from "./asset-view";
import { RecordSheet } from "./RecordSheet";
import { Panel, SectionHeading, StatusPill } from "./primitives";

/**
 * Status options as USPTO's own codes, because that is what the index filters
 * on. The label says what the code means so nobody has to know the table.
 */
const STATUS_OPTIONS = [
  { value: "all", label: "Any" },
  { value: "700", label: "Registered (700)" },
  { value: "710", label: "Cancelled — Section 8 (710)" },
  { value: "602", label: "Abandoned — no response (602)" },
  { value: "606", label: "Abandoned — no statement of use (606)" },
  { value: "688", label: "Notice of allowance issued (688)" },
  { value: "641", label: "Non-final action mailed (641)" },
  { value: "900", label: "Expired (900)" },
] as const;

/*
 * THREE OF THESE ARE THE INDEX'S OWN VOCABULARY AND ONE IS BIRD'S.
 *
 * `relevance` and the two `filing_date` orders are sent to the index as a query
 * parameter, because that is what it takes. "Exact match" is not in that
 * vocabulary and inventing a value for it would be unverified query syntax —
 * the thing this codebase refuses everywhere else — so it is Bird's OWN
 * ordering, applied to what the index returned.
 *
 * That is the same division retrieval and ranking already use for the design
 * search and the landscape: the index over-fetches, the pure rule decides. And
 * it has the same honest consequence, which the panel states rather than
 * hides — it orders what was RETRIEVED, so an exact match sitting past the
 * per-mark ceiling was never fetched and cannot be sorted to the top.
 */
const SORT_OPTIONS = [
  { value: "relevance", label: "Best match" },
  { value: "exact", label: "Exact match first" },
  { value: "filing_date:desc", label: "Newest filing" },
  { value: "filing_date:asc", label: "Oldest filing" },
] as const;

/**
 * `all` and `relevance` are the UI's way of saying "no filter".
 *
 * `exact` joins them, and for a different reason worth keeping separate: it is
 * not "no sort", it is a sort the INDEX cannot perform. Sending it would put a
 * value the index does not define into a query parameter, which either errors
 * or is silently ignored — and a silently ignored sort is a control that does
 * nothing while looking like it worked.
 */
const real = (value: string): string | undefined =>
  value === "all" || value === "relevance" || value === "exact" || value.trim() === ""
    ? undefined
    : value.trim();

/** `2019-03-04` from a date input to the `YYYYMMDD` the index wants. */
const toIndexDate = (value: string): string | undefined =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) ? value.replace(/-/g, "") : undefined;

/**
 * The serial a record sheet is keyed on, or nothing.
 *
 * A US trademark's application number IS its serial — the handle the index
 * resolves by. A record without one cannot be re-fetched, so its row opens
 * nothing rather than an identifier Bird invented.
 */
const serialOf = (asset: IpAsset): string | undefined =>
  asset.applicationNumber?.replace(/\D/g, "") || undefined;

/** An `IpAsset` as the sheet's own shape. The sheet reads the row for its
 *  header and the register for its panels, so this is what it needs in hand. */
const sheetMark = (asset: IpAsset): LandscapeMark => ({
  assetId: asset.id,
  text: asset.title,
  owner: asset.recordedOwnerId,
  status: asset.statusBucket,
  nativeStatus: asset.nativeStatuses[0]?.value,
  niceClasses: asset.niceClasses ?? [],
  filingYear: asset.filingYear,
  filingDate: asset.filingDate,
  serialNumber: serialOf(asset),
});

function ResultRow({
  row,
  onOpen,
  exactFirst,
}: {
  row: AdvancedSearchRow;
  onOpen: (mark: LandscapeMark) => void;
  exactFirst: boolean;
}) {
  /*
    ORDERED HERE, NOT AT THE INDEX — see SORT_OPTIONS. `termMatchRank` is the
    landscape's own grading of how closely a mark answers to a term, so "exact"
    means the same thing on this panel as it does in a count two screens over.
    A mark that answers not at all sorts last rather than disappearing: this is
    an ordering, and one that removes rows is a filter wearing the wrong name.
  */
  const assets = useMemo(() => {
    if (!exactFirst) return row.assets;
    return (
      [...row.assets]
        .map((asset, i) => ({ asset, i, rank: termMatchRank(asset.title, row.query) }))
        // The index's own order is kept inside each grade, so this reorders by
        // exactness and changes nothing else.
        .sort((a, b) => a.rank - b.rank || a.i - b.i)
        .map((entry) => entry.asset)
    );
  }, [row.assets, row.query, exactFirst]);

  const exactCount = useMemo(
    () =>
      exactFirst ? row.assets.filter((a) => termMatchRank(a.title, row.query) === 0).length : 0,
    [row.assets, row.query, exactFirst],
  );

  return (
    <li className="border-b border-border py-3 last:border-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-semibold text-foreground">{row.query}</p>
        {row.error ? (
          <span className="text-xs font-medium text-destructive">Could not be searched</span>
        ) : (
          <span className="num text-xs text-muted-foreground">
            {/*
              The index reports 1000 for anything at least that large. Printing
              it bare would state a total that is short by however many records
              sit above the ceiling — for a common word, thousands.
            */}
            {row.saturated
              ? `1,000+ matches`
              : `${row.totalMatched} match${row.totalMatched === 1 ? "" : "es"}`}
            {/*
              AN ORDERING THAT MOVES NOTHING LOOKS EXACTLY LIKE ONE THAT DID
              NOT RUN. With "Exact match first" chosen, the count says how many
              of the retrieved rows are exact — including none, which is a real
              answer and the one a reader most needs to see.
            */}
            {exactFirst
              ? ` · ${exactCount === 0 ? "none" : String(exactCount)} exact of ${String(row.assets.length)} retrieved`
              : ""}
          </span>
        )}
      </div>

      {row.error ? (
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          This one mark failed while the others returned. Nothing was retrieved for it — that is a
          gap, not a finding about the register.
        </p>
      ) : row.assets.length === 0 ? (
        <p className="mt-1 text-xs text-muted-foreground">
          No US trademark record matches this exactly.
        </p>
      ) : (
        <ul className="mt-2 space-y-2">
          {assets.map((asset) => (
            <li key={asset.id} className="min-w-0">
              {/*
                A ROW OPENS THE SHEET, AND IT USED TO OPEN A PAGE THAT CANNOT
                RESOLVE.

                `/asset/{id}` resolves a record out of its owner's PROFILE, and
                a searched mark has none — it is canonicalized under a synthetic
                entity, so every row here landed on "Record not found. Open it
                from a profile so Bird knows which portfolio it belongs to."
                The landscape's own rows were corrected for exactly this once;
                these were the one route left into the dead end.

                The sheet is keyed on the SERIAL, which is the handle the index
                is keyed on — no owner, no portfolio, no canonical id — which is
                precisely why it works where the page cannot. A record with no
                serial opens nothing rather than an invented identifier.
              */}
              <button
                type="button"
                disabled={!serialOf(asset)}
                onClick={() => {
                  onOpen(sheetMark(asset));
                }}
                className="spring-snappy block w-full rounded-md border border-border bg-surface/60 p-2.5 text-left transition-[border-color,transform] enabled:hover:border-border-strong enabled:active:scale-[0.99] disabled:cursor-default"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0 flex-1 basis-40 truncate text-sm font-medium text-foreground">
                    {asset.title}
                  </span>
                  <StatusPill status={asset.status} />
                </div>
                <p className="num mt-0.5 truncate text-[11px] text-muted-foreground">
                  {assetSubtitle(asset)}
                </p>
              </button>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

/**
 * The result of a multi-entry search, with everything it could NOT do stated
 * first. Exported because the home page's universal input routes a serial
 * number here too — one renderer, so the two cannot disagree about what a
 * partial result looks like.
 */
export function SearchOutcome({
  outcome,
  title,
  hint,
  empty,
  exactFirst = false,
}: {
  outcome: AdvancedSearchOutcome;
  title?: string;
  hint?: string;
  empty?: string;
  /**
   * THE ORDERING FOLLOWS THE SEARCH THAT RAN, NOT THE CONTROL AS IT STANDS.
   *
   * The two `filing_date` sorts are the index's, so changing the dropdown does
   * nothing until the search is run again. If this one read the live control
   * instead, the same control would behave two ways — one option reordering
   * results on the spot and two doing nothing — and the rows on screen would
   * stop matching the search that produced them.
   */
  exactFirst?: boolean;
}) {
  const [openMark, setOpenMark] = useState<LandscapeMark | undefined>(undefined);
  const [sheetOpen, setSheetOpen] = useState(false);
  const openRecord = (mark: LandscapeMark) => {
    setOpenMark(mark);
    setSheetOpen(true);
  };

  const searched = outcome.rows.length;
  if (
    searched === 0 &&
    outcome.dropped === 0 &&
    outcome.notChecked.length === 0 &&
    outcome.notFound.length === 0
  ) {
    return (
      <p className="mt-4 text-sm text-muted-foreground">
        {empty ?? "Nothing to search. Enter one or more marks, separated by commas."}
      </p>
    );
  }

  return (
    <div className="mt-4">
      <SectionHeading
        title={title ?? `Results for ${searched} ${searched === 1 ? "entry" : "entries"}`}
        hint={
          hint ??
          "Each entry keeps its own result, so a row can always be traced to the value that asked for it."
        }
      />

      {/*
        Everything the search could NOT do, stated before the results rather
        than after. A partial answer presented as a complete one is the single
        failure this product is arranged to prevent, and a list of fifty inputs
        that quietly returned forty is exactly that.
      */}
      {outcome.dropped > 0 || outcome.notChecked.length > 0 || outcome.notFound.length > 0 ? (
        <div className="mb-3 space-y-1.5 rounded-lg border border-warning/30 bg-warning/8 p-3 text-xs leading-relaxed text-warning-foreground">
          {outcome.dropped > 0 ? (
            <p>
              <span className="num font-medium">{outcome.dropped}</span> entr
              {outcome.dropped === 1 ? "y was" : "ies were"} beyond the {MAX_MARKS_PER_SEARCH}-entry
              limit and {outcome.dropped === 1 ? "was" : "were"} not searched.
            </p>
          ) : null}
          {outcome.notChecked.length > 0 ? (
            <p>
              <span className="num font-medium">{outcome.notChecked.length}</span> serial number
              {outcome.notChecked.length === 1 ? " was" : "s were"} not looked up: the index&apos;s
              batch endpoint needs a higher plan, and the one-at-a-time fallback stops short of the
              request limit rather than failing partway down the list.
            </p>
          ) : null}
          {outcome.notFound.length > 0 ? (
            <p>
              No record for <span className="num">{outcome.notFound.slice(0, 8).join(", ")}</span>
              {outcome.notFound.length > 8 ? ` and ${outcome.notFound.length - 8} more` : ""}.
            </p>
          ) : null}
        </div>
      ) : null}

      <Panel>
        <ul>
          {outcome.rows.map((row) => (
            <ResultRow key={row.query} row={row} onOpen={openRecord} exactFirst={exactFirst} />
          ))}
        </ul>
      </Panel>

      {/*
        ONE SHEET FOR THE WHOLE OUTCOME, not one per row — a result set is
        dozens of records, and a `<Drawer>` each would mount a portal, an
        overlay and a focus trap for every one of them to have at most one
        open. `openMark` is kept while `open` goes false so the panel is not
        emptied mid-slide. The landscape does exactly this; this is the same
        rule, not a second copy of the reasoning.
      */}
      <RecordSheet mark={openMark} open={sheetOpen} onOpenChange={setSheetOpen} />
    </div>
  );
}

/**
 * COMPOSING A SEARCH, NEVER REFINING ONE.
 *
 * This panel took an `initialQuery` and seeded its MARKS field from the search
 * on screen, so that opening it after a search offered to narrow that search.
 * It could not: pressing submit ran a SECOND search with its own filters and
 * its own list of results, so a reader who wanted to narrow the 120 marks in
 * front of them got another 120 underneath.
 *
 * Narrowing belongs to the list. `MarkLandscape` carries a `Filter` control on
 * its own heading, which filters and orders the marks already counted — and
 * this panel is rendered only when there is no search on screen at all, which
 * is why it no longer takes a term: there is never one to take.
 */
export function AdvancedSearch() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<"marks" | "serials">("marks");
  const [status, setStatus] = useState("all");
  const [niceClass, setNiceClass] = useState("");
  const [country, setCountry] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState("relevance");
  // The sort the RESULTS on screen were produced under — see `exactFirst`.
  const [ranSort, setRanSort] = useState("relevance");

  const search = useAdvancedSearch();

  // Parsed as the user types, so the count under the box is the count that will
  // actually be searched — including what the mode rejects.
  const parsed = mode === "serials" ? parseSerialList(query) : parseMarkList(query);

  function submit() {
    const filters: AdvancedFilters = {
      statusCode: real(status),
      internationalCode: real(niceClass),
      ownerCountry: real(country.toUpperCase()),
      filingDateFrom: toIndexDate(from),
      filingDateTo: toIndexDate(to),
      sort: real(sort),
    };
    setRanSort(sort);
    search.mutate({ query, mode, filters, perMark: 10 });
  }

  return (
    <div className="w-full">
      {/*
        A DISCLOSURE, NOT A LINK — WHICH IS WHY IT MAY DROP THE UNDERLINE.

        § Design's rule that a link is underlined names this control by name:
        take the hue out and `hover:underline` carries the whole affordance,
        which does not exist on a phone, so "Advanced search" in graphite with
        nothing under it is a heading. That reasoning still holds for anything
        that NAVIGATES.

        This one does not. It opens a panel in place, and a disclosure has an
        affordance a link does not: the chevron, which points down when there is
        something to open and up when there is something to close. It answers
        the same question the underline was answering — is this pressable — and
        it answers it without a hover, so nothing is lost by removing the rule.
        `aria-expanded` says the same thing to a screen reader.

        Centred under the box because the box is centred, and a control that
        belongs to it should not hang off one edge.
      */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="advanced-search"
        className="focus-ring spring-snappy mx-auto flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        {open ? "Hide advanced search" : "Advanced search"}
        <ChevronDown
          aria-hidden
          className={cn("spring-snappy size-3.5 transition-transform", open && "rotate-180")}
        />
      </button>

      {/*
        The same `0fr -> 1fr` reveal the collapsible panels use, so the panel
        opens to its own height rather than a guessed one, and `inert` keeps a
        keyboard out of a form that is not on screen.
      */}
      <div
        id="advanced-search"
        {...(open ? {} : { inert: true })}
        className={cn(
          "spring grid transition-[grid-template-rows]",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <Panel className="mt-3 text-left">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { value: "marks", label: "By mark text" },
                  { value: "serials", label: "By serial number" },
                ] as const
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setMode(option.value)}
                  aria-pressed={mode === option.value}
                  className={cn(
                    "focus-ring spring-snappy rounded-lg border px-3 py-1 text-xs font-medium transition-[color,background-color,border-color,transform] active:scale-95",
                    mode === option.value
                      ? "border-primary/40 bg-accent text-primary"
                      : "border-border bg-card text-muted-foreground hover:text-foreground",
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>

            {/*
              AND THE FIELD ABOVE THE FILTERS HAD THE SAME DEFECT AS THE TWO
              BELOW THEM, ON THE ONE FIELD NOTHING WORKS WITHOUT.

              It read `nike, adidas, puma` — a specimen, greyed, sitting where a
              value goes. The two filter fields underneath were corrected for
              exactly this and this one was not, which is the shape this
              codebase keeps paying for: a rule applied to the instances that
              were being looked at and not to the one beside them.

              So the placeholder states what to put in and the example moves to
              the hint, where nothing can mistake it for an entry.

              It is also the SAME HEIGHT as the fields beneath it now. At `h-10`
              it was 40px against their 48, so the first and most important
              control on the panel was the one that looked like a lesser one.
            */}
            <label className="mt-6 block">
              <span className="label-eyebrow text-foreground">
                {mode === "serials" ? "Serial numbers" : "Marks"}
              </span>
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  mode === "serials" ? "Numbers, separated by commas" : "Names, separated by commas"
                }
                className="mt-2.5"
              />
            </label>
            {/*
              The count appears once there is something to count.
              On an empty field it read "0 will be searched", which beside a
              greyed-out placeholder looks exactly like the parser failing to
              see the example text sitting in the box. Nothing was wrong — but
              a line that reads as a bug is a bug.
            */}
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              {mode === "serials" ? "e.g. 90792662, 87512521" : "e.g. nike, adidas, puma"} — up to{" "}
              {MAX_MARKS_PER_SEARCH}.
              {query.trim() === "" ? null : (
                <>
                  {" "}
                  <span className="num">{parsed.marks.length}</span> will be searched
                  {parsed.dropped > 0 ? (
                    <span className="text-warning-foreground">
                      {" "}
                      · <span className="num">{parsed.dropped}</span> over the limit
                    </span>
                  ) : null}
                  {mode === "serials" && parsed.marks.length === 0 ? (
                    <span className="text-warning-foreground">
                      {" "}
                      · a serial number is 7 or 8 digits
                    </span>
                  ) : null}
                </>
              )}
            </p>

            {/*
              Filters apply to mark search only. The index has no filter
              parameters on a serial lookup, and offering controls that silently
              do nothing is worse than not offering them.
            */}
            {mode === "marks" ? (
              /*
                Two rows rather than one six-cell grid.

                The first row is the three single-value cuts. The second pairs
                the two dates into ONE control — they are two ends of a range
                and a reader sets them together, so splitting them across a grid
                left "Filed from" beside an unrelated field and "Filed to"
                orphaned on the next row.

                `min-w-0` on every cell is load-bearing, not tidiness. A grid
                item defaults to `min-width: auto` and refuses to shrink below
                its content, and a native `type="date"` carries a wide intrinsic
                width on iOS — so the date cells pushed past the card edge and
                overlapped their neighbours. This is the trap in CLAUDE.md
                § Design, hit by a control whose content width is set by the
                platform rather than by anything in this file.
              */
              <div className="mt-6 space-y-6">
                {/*
                  THE TYPED FIELDS TAKE THE WIDTH; THE TWO CHOSEN ONES PAIR.

                  Status, Nice class and Owner country were one three-column
                  grid, which at two columns on a phone left Owner country
                  alone beside an empty cell — the orphan the metric grid
                  already had to fix once.

                  The split is by KIND rather than by what happens to fit. A
                  field somebody TYPES into may hold several values ("025, 035")
                  and wants the room; a select shows one chosen value and does
                  not. So the typed filters stack full width and the two
                  selects sit side by side, which is what the canvas draws and
                  what leaves no cell empty at any width.
                */}
                {/*
                    A PLACEHOLDER THAT LOOKS LIKE AN ANSWER IS WORSE THAN AN
                    EMPTY FIELD, AND THESE TWO WERE EXACTLY THAT.

                    They read `025` and `US` — an example, greyed, in the slot
                    where a value goes. At 11px on a warm ground a placeholder
                    and an entry are indistinguishable, so the panel looked
                    filtered by class and country while the search ran
                    unfiltered: the reader got the whole register back believing
                    they had narrowed it.

                    This file already knew the trap. Twenty lines up, the terms
                    field carries a comment saying a greyed-out placeholder
                    looks exactly like the parser failing — and then it was
                    repeated here twice.

                    So the placeholder now says what the field DOES while empty,
                    which is what a placeholder is for, and the example moves to
                    a hint UNDER the field where nothing can mistake it for an
                    entry.
                  */}
                <label className="block min-w-0">
                  <span className="label-eyebrow text-foreground">Nice class</span>
                  <Input
                    value={niceClass}
                    onChange={(e) => setNiceClass(e.target.value)}
                    placeholder="Any class"
                    inputMode="numeric"
                    className="mt-2.5 w-full min-w-0"
                  />
                  <span className="mt-2 block text-xs leading-5 text-muted-foreground">
                    One or more, e.g. 025, 035
                  </span>
                </label>

                <label className="block min-w-0">
                  <span className="label-eyebrow text-foreground">Owner country</span>
                  <Input
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    placeholder="Any country"
                    maxLength={2}
                    /*
                        `uppercase` is for the VALUE — a typed `us` should show
                        as US, because that is how the index wants it. It caught
                        the placeholder too, so "Any country" rendered as ANY
                        COUNTRY: a shouted phrase in the slot where a value
                        goes, which reads as an entry somebody made rather than
                        as an empty field. That is the same defect the "US"
                        placeholder had, in a new costume.
                      */
                    className="mt-2.5 w-full min-w-0 uppercase placeholder:normal-case"
                  />
                  <span className="mt-2 block text-xs leading-5 text-muted-foreground">
                    Two-letter code, e.g. US
                  </span>
                </label>

                <div>
                  {/*
                    A range, so it reads as one control with one label. Not a
                    <label> element: it governs two inputs, and a label may only
                    point at one — each date carries its own `aria-label`
                    instead, which is what a screen reader needs to tell the
                    two ends apart.
                  */}
                  <div className="min-w-0">
                    <span className="label-eyebrow text-foreground">Filed between</span>
                    <div className="mt-2.5 flex items-center gap-2">
                      <Input
                        type="date"
                        aria-label="Filed on or after"
                        value={from}
                        onChange={(e) => setFrom(e.target.value)}
                        className="w-full min-w-0 flex-1"
                      />
                      <span aria-hidden className="shrink-0 text-xs text-muted-foreground">
                        –
                      </span>
                      <Input
                        type="date"
                        aria-label="Filed on or before"
                        value={to}
                        onChange={(e) => setTo(e.target.value)}
                        className="w-full min-w-0 flex-1"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <label className="block min-w-0">
                    <span className="label-eyebrow text-foreground">Status</span>
                    <Select value={status} onValueChange={setStatus}>
                      <SelectTrigger className="mt-2.5 w-full min-w-0 text-sm [&>span]:min-w-0 [&>span]:truncate">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {STATUS_OPTIONS.map((o) => (
                          <SelectItem key={o.value} value={o.value}>
                            {o.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </label>

                  <label className="block min-w-0">
                    <span className="label-eyebrow text-foreground">Sort</span>
                    <Select value={sort} onValueChange={setSort}>
                      <SelectTrigger className="mt-2.5 w-full min-w-0 text-sm [&>span]:min-w-0 [&>span]:truncate">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {SORT_OPTIONS.map((o) => (
                          <SelectItem key={o.value} value={o.value}>
                            {o.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </label>
                </div>
              </div>
            ) : (
              <p className="mt-4 rounded-md border border-border bg-surface/60 p-3 text-xs leading-relaxed text-muted-foreground">
                A serial lookup returns one exact record per number, so the filters above do not
                apply to it — the index offers no filter parameters on this endpoint, and controls
                that quietly did nothing would be worse than none.
              </p>
            )}

            {/*
              THE SUBMIT IS A FULL-WIDTH BLOCK, WHICH IS WHAT THE CANVAS DRAWS.

              It was a small inline button with the coverage sentence beside it
              in a wrapping row — so on a phone the one action closing a panel
              of six filters sat at whatever width its own label happened to
              be, and the sentence explaining the cost wrapped around it. A
              form this tall ends in a bar, not a chip.

              The rule above it is the form's own foot: 36px of space, a
              hairline, 22px back to the control.
            */}
            <div className="mt-9 border-t border-border pt-[22px]">
              {/*
                AT ZERO THE TEMPLATE COLLAPSED TO "Search entries", which reads
                as a field label rather than an action — on a control that is
                DISABLED at exactly that moment and said nothing about why. A
                disabled button whose label describes a category is a dead end
                the reader has to guess their way out of.

                The empty state now names what is missing; the count appears
                only once there is something to count.
              */}
              <Button
                variant="ink"
                onClick={submit}
                disabled={search.isPending || parsed.marks.length === 0}
                className="h-[52px] w-full text-[15px]"
              >
                {search.isPending
                  ? "Searching…"
                  : parsed.marks.length === 0
                    ? "Add a name to search"
                    : `Search ${String(parsed.marks.length)} ${parsed.marks.length === 1 ? "entry" : "entries"}`}
              </Button>
              <p className="mt-3.5 text-xs leading-relaxed text-muted-foreground">
                US trademark register only. One request per entry.
              </p>
            </div>

            {search.isError ? (
              <p className="mt-3 text-xs text-destructive">
                The search did not complete. Nothing was retrieved — that is a gap, not a result.
              </p>
            ) : null}
          </Panel>

          {search.data ? (
            <SearchOutcome outcome={search.data} exactFirst={ranSort === "exact"} />
          ) : null}
        </div>
      </div>
    </div>
  );
}
