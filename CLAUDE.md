# CLAUDE.md — Bird

Guidance for Claude Code sessions working in this repository.

## Product

**Bird** — capitalised, one word, never "the Bird app" or "Lovable App" — is an
intellectual-property **research and quantification** product.

**IT WAS CALLED `prop` UNTIL THE REBRAND, AND THAT NAME SURVIVES IN EXACTLY THE
PLACES WHERE CHANGING IT WOULD BREAK SOMETHING.** Every one of them is an
identifier that something outside this repository already holds: the `prop_`
Postgres tables, the `PROP_` environment variables, the `prop.*` localStorage
keys, `capemount@prop.internal` (the derived address every existing account
signs in with), the `prop-admin-password` / `prop-admin-pin` PBKDF2 labels (the
claimed operator credential was derived under them and cannot be re-derived),
`src/components/prop/`, and the `x-prop-sweep` header. Renaming any of those is
a migration, not a rename, and none of them is on a screen. Older commentary in
this file and in the source uses `prop` as the product's name in prose; read it
as Bird.

**AND THE RENAME WAS VERIFIED BY EYE, SO TWO SENTENCES SURVIVED IT ONTO A
CUSTOMER'S SCREEN.** A landscape panel said "so prop does not count them" and an
article panel said "prop could not confirm it" — both found in a screenshot,
months of edits later. A rename is exactly the sweep that looks complete when it
is not, and the misses land in the branches hardest to reach by hand: an
`unconfirmed` count above zero, an index that returned near-misses.
`scripts/product-name-guard.test.ts` scans rendered strings and JSX text for the
retired name as a WORD — not followed by a letter, digit, `_`, `.`, `-`, `/` or
`:`, which is what leaves every identifier above alone — and it asserts both
halves: that the two shipped sentences match, and that `props`, `prop_marks`,
`prop.jobs.v1`, `prop-admin-password` and `prop:store` do not.

**AND THE GUARD HAD TWO HOLES, WHICH LET FIVE MORE SENTENCES ONTO A SCREEN.**
Found in a screenshot again, months later: the logo consent notice said "sent
outside prop", "not stored by prop", and three other panels said it too — the
article citations, the design matches, the filing hand-off. Both holes are in
how the guard READS rather than in what it forbids.

- **A BRACE DISCARDED THE WHOLE JSX NODE.** A paragraph carrying an
  interpolation is ONE `>`…`<` run from the opening tag to the closing one, so
  a single `{` anywhere in it made every sentence in that paragraph invisible —
  and a sentence with a value in it is what most real prose on this product
  looks like. The `{}` exclusion was written for `useState<Row | undefined>(…)`,
  where a `>` and a `<` sit either side of real code; that case is what `;` and
  `=` already catch. A run is SPLIT on its braces now and each piece judged on
  its own.
- **AND A FULL STOP EXEMPTED THE COMMONEST SHAPE IN PROSE.** Excluding `.`
  outright covers `prop.jobs.v1` and `prop.logo.client` — and it also covers the
  END OF A SENTENCE, which is exactly where a product name lands. "It is not
  stored by prop." was unreachable by the pattern. The stop is excluded only
  when an identifier FOLLOWS it: a storage key keeps its exemption, a sentence
  does not.

A rename is the sweep that looks complete when it is not, and **a guard written
against the misses you already found is a guard that has not met the next
shape.**

One promise: search a company, person, brand, product, trademark or patent, and
get back a normalized, quantified IP profile where every number is traceable to
the records behind it.

Trademark application preparation is a **secondary** flow. It prepares material
a human reviews and files; it never files anything.

## Commands

| Command             | What it does                                           |
| ------------------- | ------------------------------------------------------ |
| `bun install`       | Install dependencies                                   |
| `bun run dev`       | Dev server (add `--host 127.0.0.1` on IPv6-less boxes) |
| `bun run build`     | Production build (vite + nitro)                        |
| `bun run test`      | Vitest — domain, normalization, quantification         |
| `bun run typecheck` | `tsc --noEmit`                                         |
| `bun run lint`      | ESLint                                                 |
| `bun run format`    | Prettier                                               |

`bun run scripts/check-deployment.ts` asks the DEPLOYED app which sources its
server can reach — see § Checking a deployment. Needs a `bun run build` first.

`bun run scripts/ingest-uspto-bulk.ts` fills the register spine and the design
index from USPTO's bulk data — see § The register spine and § Where the rows
come from.

Before finishing any change: `bun run format && bun run lint && bun run typecheck && bun run test && bun run build`.

## Architecture

```
src/domain/
  types.ts          Domain models. SourceRecord vs IpAsset is the key distinction.
  registers.ts      The registers Bird cites, with their public search URLs.

src/services/
  ports.ts          Typed integration interfaces. Every external source enters here.
  search-intent.ts  What a TYPED input is: name, URL, serial, list. Pure, no model.
  article-intent.ts A news URL's candidate names, from its PATH. Pure, never fetches.
  file-intent.ts    What a DROPPED file is, from its bytes. Expands a ZIP.
  normalize.ts      Status / owner-name / jurisdiction / identifier normalization.
  canonicalize.ts   Source records -> canonical assets. Dedup + derived conflicts.
  quantify.ts       Pure selectors. The ONLY place headline numbers are produced.
  mark-landscape.ts Every mark reading a TERM, with its status. Pure.
  research.ts       Research-job engine, driven by the real request lifecycle.
  registration.ts   Trademark preparation helpers (class hints, packet, gaps).
  export.ts         CSV / JSON export. Origin is stamped per record.
  display.ts        Presentation-only formatting. Pure; `now` is an argument.
  store.ts          localStorage persistence boundary (saved, shares, jobs).
  share/links.ts    Short share codes. A code maps to a RELATIVE PATH, never a URL.
  share/card.ts     The verdict as a picture. Pure: composition, rhythm, height.
  account/identity.ts A username IS the identity. No email is ever collected.
  account/client.ts   The Supabase browser client, and whether one is possible.
  account/pin-vault.ts A PIN seals the session on THIS device. It reaches no server.
  account/rows.ts     `quietly` and `userId`, shared by every account-scoped table.
  account/saved-profiles.ts A pinned COMPANY, on the account.
  account/saved-records.ts  A kept RECORD — a kind and a number. Never a status.

src/services/live/          Live USPTO adapter. `.server.ts` = server-only.
  credentials.server.ts     The ONLY module that reads a secret.
  http.server.ts            Retry / timeout / redaction.
  uspto-patents.ts          PURE mappers — importable anywhere, no I/O.
  uspto-patents.server.ts   The requests. Caps live in `LIMITS`.
  live-source.server.ts     Assembles a live IpProfile through the same pipeline.
  markbase.ts               PURE trademark-index mappers.
  markbase.server.ts        Trademark requests: owner, mark, suggest, serial.
  tm-status-codes.ts        USPTO's numeric status codes -> normalized status.
  design-codes.ts           PURE design-code parsing, rarity and ranking.
  design-code-frequency.ts  GENERATED code frequencies. Never hand-edit.
  design-code-names.ts      GENERATED USPTO manual names. Never hand-edit.
  design-classify.ts/.server The model picks codes FROM USPTO's captured manual.
  design-manual.ts/.server  Plain word -> code, by full-text search. Fallback.
  logo-vision.ts/.server    Reads an uploaded logo. Words only, never codes.
  logo-search.server.ts     The upload funnel, when the index is unavailable.
  live-candidates.ts        Merges patent + trademark owners onto one entity.
  mark-holders.ts/.server   Who the register records as holding a NAMED brand.
  portfolio-reading.ts/.server A model's reading of a portfolio. Words, no score.
  article-subject.ts/.server Ranks a news URL's names. Chooses only from them.
  source-status.ts          Server functions. Returns booleans, never a credential.
  __fixtures__/             Responses captured off the live APIs, used by tests.

src/hooks/use-ip-data.ts   React Query bindings. Components use these, not the adapter.
src/hooks/use-logo-batch.ts The ONE logo runner. A single image is a batch of one.
src/components/prop/       App-specific UI (AppShell, primitives, profile, explorer).
  LogoRun.tsx              Staged images -> controls, consent, run. Shared.
  LogoResults.tsx          One result block per image. Shared.
src/components/ui/         shadcn/Radix primitives — treat as vendored.
```

Data flow: `live adapter → canonicalize → quantify → useProfile → route`.

**There is no seeded dataset.** Every record Bird displays was retrieved from a
register and links back to it. A source that cannot be reached is reported as
unchecked; nothing fills the gap.

## Routes

File-based (TanStack Router). `src/routeTree.gen.ts` is generated — never edit it.

| File                       | URL                     |
| -------------------------- | ----------------------- |
| `index.tsx`                | `/`                     |
| `research.$researchId.tsx` | `/research/$researchId` |
| `profile.$entityId.tsx`    | `/profile/$entityId`    |
| `asset.$assetId.tsx`       | `/asset/$assetId`       |
| `mark.$serial.tsx`         | `/mark/$serial`         |
| `mark.$serial_.$slug.tsx`  | `/mark/$serial/$slug`   |
| `owner.$slug.tsx`          | `/owner/$slug`          |
| `case.ttab.$number.tsx`    | `/case/ttab/$number`    |
| `case.$court.$docket.tsx`  | `/case/$court/$docket`  |
| `cases.tsx`                | `/cases`                |
| `s.$code.tsx`              | `/s/$code`              |
| `saved.tsx`                | `/saved`                |
| `share.$token.tsx`         | `/share/$token`         |
| `register.tsx`             | `/register`             |

## The universal input

One box on `/` takes a name, a brand, a web address, a serial number, a
comma-separated list, an image, several images, or a ZIP of them — and runs the
right search. `search-intent.ts` reads text; `file-intent.ts` reads files.

**It is deterministic, not a model, and that is the design.** A serial number is
a regex and a URL is a URL. Handing that to a language model would add latency,
spend a metered call, and make the same input classify differently on different
days — three costs for a decision regular expressions settle exactly. The model
stays where only a model helps: reading a picture. It also makes the reading
INSPECTABLE: the box can say "read as a USPTO serial number" and be right every
time, rather than "the model thought this looked like one".

**Every reinterpretation is shown before it runs and stays correctable after.**
`SearchIntent.reading` is printed under the box as the text is typed, and
`SearchIntent.raw` is kept so the screen can always offer "search what I typed
instead". A search that silently changes what someone entered is one they cannot
argue with.

What each kind does, and the rules behind the awkward ones:

- **`entity`** — the ordinary case. Register-derived entity resolution.
- **`url`** — the registrable domain names a company; Bird searches for that.
  `buc-ees.com` → `buc ees` → Buc-ee's, Ltd. Hyphens become spaces because a
  domain cannot hold one and a company name usually does.
- **`article`** — the address points at ONE STORY, so the domain is the wrong
  answer. Pasting a TechCrunch link made Bird announce "Searching the register
  for `techcrunch`, the company the domain names" for a piece about **Fizz**
  suing Instacart and Partiful over the FIZZ mark: the publisher is the one
  company on that page nobody was asking about. Bird already held this rule in
  two other places — `PLATFORMS` refuses an Instagram profile for the same
  reason, and the logo funnel states outright that a name written in the page
  beats a domain in the address bar. The typed-URL path never learned it. See
  § An article address, below.
- **A NAME WITH A REGISTER NAMED AFTER IT** — "iPod design patents", "Nike
  trademarks". The qualifier says WHAT SOMEBODY WANTS, not what the thing is
  called, and Bird searched the trademark register for a mark literally reading
  "iPod design patents" — then reported, correctly and uselessly, that no US
  mark has that name. The whole screen answered a question nobody asked, and
  the one word that said so was sitting in the input the entire time.
  `readAssetIntent` strips a TRAILING qualifier and the reading says what it
  removed; `raw` is kept, so "search what I typed instead" still works. It stays
  kind `entity` rather than becoming a kind of its own, because the search that
  should run is the search for the name — a fifth branch is one more thing every
  downstream check has to learn about, and this codebase has paid for that twice.
  **AND IT RUNS A PATENT SEARCH, WHICH FOR A WHILE IT ONLY EXPLAINED.** The
  first version reinterpreted the input, said so, and then ran a trademark
  landscape anyway — a screen that had correctly read the word "patents" and
  answered about marks. See § A patent subject search.
  Trailing only, because that is where the qualifier goes; a leading form
  ("patents held by Apple") is left alone rather than guessed at. The modifier
  run is stripped from the REMAINDER too — "design patents" matches at the
  space and leaves "design" behind, and searching for a mark reading DESIGN is
  the same confident wrong answer in a smaller hat.
- **And `suggestable` is FALSE once an input has been reinterpreted**, which is
  the rule it already applied to a URL arriving from a new direction. The
  dropdown is absolutely positioned and covers the sentence under the box — the
  documented failure from the Instagram case — and it would be asking the index
  to suggest marks matching "iPod design patents", which is the category error
  the reinterpretation exists to remove. One rule: suggestions only when Bird
  takes the text AS GIVEN.
- **`patent`** — a GRANTED patent, by its own number. Pasted "AAA Internet
  Publishing Inc.'s US Patent No. RE47,533" from a news story, Bird split it on
  the comma and ran two mark landscapes — one for "…US Patent No. RE47" and one
  for "533" — and reported that no US mark reads either. A patent citation is
  the most precise thing anybody can hand this product and it reached the least
  useful answer on the screen. TWO WAYS IN, both deterministic: a CITATION says
  so in words ("US Patent No. …", "Pat. No. …"), which is how a patent appears
  in every story, filing and press release; a BARE number qualifies only with a
  series prefix — `RE`, `D`, `PP`. **A bare run of digits stays a serial**,
  because `11000000` is a plausible trademark serial and a real utility patent
  and nothing in the string decides which; the words are what resolve it. It
  opens `/patent/{number}` rather than answering inline — that page already
  loads on the server, shows the published drawing and shares as a link.
- **AND A COMMA BEFORE A LEGAL FORM IS PART OF A COMPANY'S NAME.**
  `Helion Energy, Inc.` is how a US company writes itself, and splitting on
  that comma made Bird check the register for marks reading **"Inc."** — 120 of
  them, 44 live — under a heading reading "2 names checked against the
  register". The count was right and the question was absurd. Same shape as the
  thousands-separator rule below and fixed the same way: the split runs, then
  `rejoinLegalForms` puts back a fragment that is NOTHING but a legal form and
  has something before it. `Nike, Inc., Adidas AG` still reads as two
  companies; a lone `Inc` typed on its own is left exactly as typed.
- **A LEGAL FORM SETTLES WHAT EVERY OTHER NAME LEAVES OPEN — MARK OR COMPANY.**
  "Helion Energy Inc." is an organisation and can be nothing else, so
  `SearchIntent.organisation` is set and the screen leads with entity
  resolution instead of the landscape. Bird used to lead with "No US mark has
  this name" — correct, and the answer to a question nobody asked, with the
  company sitting in a card below it holding 30 patent applications and 4
  trademark records. The KIND stays `entity`, like the register qualifier
  above: the search that runs is still the search for the name, and a fifth
  branch is one more thing every downstream check has to learn about.
- **AND THE VOCABULARY IS `normalize.ts`'s, NOT A SECOND LIST.** That module
  already strips exactly these suffixes to compare owner strings, so
  `namesOrganisation` asks it: "the normalizer recognised a legal form and a
  name remained". No second copy to drift — invariant 5 — and a term that is
  nothing BUT a legal form falls out for free, since `normalizeOwnerName("Inc.")`
  returns `inc` unchanged. That is the term the comma split was inventing.
- **A LINE BREAK IS A SEPARATOR AND TAKES NO EXCEPTION AT ALL.** One name per
  line is how a list actually arrives — out of a spreadsheet column, a note, a
  message — and no company name contains a newline, so unlike the comma it
  never has to earn it. **AND THE FIELD WAS DESTROYING THE EVIDENCE BEFORE
  ANYTHING COULD READ IT.** A single-line `<input>` replaces every newline with
  a SPACE; measured in Chromium against the real bar, seventeen names pasted one
  per line arrived as `Fark Geocities … Ask jeeves  Live journal`. That is not a
  formatting loss, it is the term boundaries going: flattened to spaces,
  `Ask jeeves` is the same shape as `Excite Delicious`, and **nothing downstream
  can tell one name from two** — not a rule, and not a model either, which is
  the tempting fix here and the wrong one. A model handed that string would be
  guessing at where the names end, and the guess drifts: asked to "keep the
  original spelling" it still returns `Ask Jeeves` and `Live Journal`
  title-cased, and on this product a name IS the search. The one place the
  boundaries still exist is the clipboard's own text, so `onPaste` reads
  `text/plain` before the browser sanitizes it and joins the lines with commas
  — spliced at the SELECTION, because a paste is an insertion everywhere else.
  The reader then SEES the comma list in the box, which is the same contract
  every other reinterpretation here honours: shown before it runs, correctable
  after. `LIST_SEPARATOR` holds the rule rather than the handler, because `?q=`
  can carry a line break too.
- **A COMMA BETWEEN DIGITS IS A THOUSANDS SEPARATOR, NOT A DELIMITER.**
  `LIST_SEPARATOR` is every comma except one sitting directly between two
  digits, because US patent numbers are written with one. `aim, icq` still
  splits on the space that follows; `1,000 Islands, Nike` keeps the number whole
  and splits on the second comma. A SPACE is what disambiguates the one
  genuinely ambiguous case — `12345678,87654321` reads as one term, because
  that is indistinguishable from a badly formatted number, and written with the
  space anybody would actually type they are two.
- **`serial`** (7–8 digits) — looked up as a record, not resolved as an entity.
- **`registration`** — Bird says it CANNOT open one and why. Verified against the
  index: `/trademark/{n}` resolves an APPLICATION serial only, and no `/search`
  filter takes a registration number (`registration_number`, `reg_number`,
  `registration` all answer "provide q or at least one filter"; the number as
  free text returns zero hits). Treating a 7-digit registration number as a
  serial would silently return an UNRELATED mark, which is worse than an empty
  answer. The screen points at TSDR, which does take one.
- **`list`** — one MARK LANDSCAPE per term, each keeping its own count, capped
  at `MAX_LIST_TERMS` with the cap stated. **THE CAP IS 25, RAISED FROM 8 ON A
  MEASUREMENT.** Eight was set when a list meant something typed with commas; a
  list PASTED one name per line is routinely longer, and the first real one was
  seventeen — so the cap was cutting nine names off the ordinary case. All
  seventeen run against the live index on the OPEN tier, the slow case at ten
  rows a page, settled in **5.1 seconds with no term failing**, because the
  walk stops on relevance and a short brand name resolves in a page or two. It
  stays a cap because the pathological paste is real — two hundred spreadsheet
  lines is one gesture, and the walk is up to `TRADEMARK_LIMITS.maxPages`
  requests per term against a tier metered by the month. Never merged: a mark reading one of
  the names says nothing about the others. See § A list of names, below.
- **`unsupported`** — Bird read it and will not search it, and says why. Its own
  kind rather than an empty `entity`, which is what it was first: collapsing "I
  cannot name a company from this" into the ordinary case made every downstream
  check treat a refusal as a normal name search, and a pasted Instagram link
  came back with a dropdown of unrelated marks — matched on their own text
  containing "https" — sitting on top of the sentence explaining the problem.
  `suggestable()` is the guard, and it tests the SCHEME too, because an address
  mid-typing has no domain for `readIntent` to see yet.

### A list of names

`icq, America online, aim` is somebody checking three brand names, and Bird
answered with three lists of COMPANIES.

**A LIST IS A MARK SEARCH, AND THE LIST BRANCH NEVER LEARNED IT.** The single
term path already leads with the landscape and offers entity resolution beneath
it — § Searching a term, not a company is entirely about that fix. The list path
ran owner resolution per term and nothing else, so a bulk name check answered
the one question nobody had typed. The tell is in the input itself: lowercase
brand words with no legal form. Nobody typing `America online` means America
Online, Inc.; somebody who did would have written it.

Same shape as `useLogoBatch` and `research-lists` — a second path built beside
the first and left behind by every fix the first one got.

- **Owner resolution is OFFERED, never run.** A name can be a company as well as
  a mark and Bird still does not decide which was meant, so each term carries a
  link into its own full search. Running eight owner searches to answer a
  question nobody asked is what this branch was doing wrong; one tap is the
  hand-off.
- **A BULK CHECK COUNTS ONLY EXACT MATCHES, WHICH IS THE QUESTION IT ASKED.**
  Measured on a real list: "Fark" returns **60** US marks reading the word —
  FARKLE, FARKO, FARK OFF — of which **4** are the name. Somebody who pasted
  seventeen brand names is asking "is this one taken" once per line, and 60 is
  the answer to a different question; stacked eight panels high it is eight
  wrong headlines, on the one screen built for comparing verdicts. The single
  term search is untouched — there the wide count IS the answer, and the rows,
  the near-misses and the Filter are on screen to work it.
- **`narrowToExact` IS A NARROWING, NOT A SECOND OPINION.** `matchTerm` still
  decides what "exactly this name" means — the same grading the count already
  used, so INSTAGRAM is exact for "Instagram", INSTAGRAM DIRECT is not, and
  BUC-EE'S is exact for `buc-ees.com` because both fold to `bucees`. Invariant
  5 arriving at a filter. It is PURE and it recomputes: status, live, classes,
  owners and years are all rebuilt over the kept marks, so the bar still sums
  to the count above it rather than being a filtered list under unfiltered
  totals.
- **AND WHAT IT DROPS RIDES BACK ON THE LANDSCAPE AND IS SAID OUT LOUD.**
  `MarkLandscape.wider` is absent on an ordinary landscape and set by the
  narrowing, outside the count exactly as `excluded` is — a different fact from
  it, because an excluded row does not read the term at all and one dropped
  here does. Every sentence names it: the verdict says "4 US marks are
  **exactly** this name", the caveat says "56 more read it inside a longer
  name", the eyebrow says `MARKS READING EXACTLY “FARK”`, and the link under
  the panel keeps the WIDE count because that is what it opens. Without that
  the card would print 4 above an offer to see all 60 and leave a reader to
  find the gap — the silence this codebase keeps having to fix.
- **AND AN EMPTY NARROWING IS NOT AN EMPTY REGISTER.** With every match a
  longer mark, "No US mark has this name" is a wider claim than the register
  supports, and the fuzzy-tail sentence would report the index's noise while
  staying silent about the marks that genuinely read the name. It says "No US
  mark is **exactly** this name. 2 read it inside a longer mark." — § Live
  sources rule 6 in a sentence.
- **The bulk view is COMPACT, and that is a measurement.** `MarkLandscape` takes
  a `compact` prop that renders the answer panel only — verdict, proportion,
  counts, caveat. Three full landscapes for those three names came to **7,600px**
  and the third name's 34 live marks buried the two verdicts above it, when
  comparing the verdicts is the entire reason somebody typed three names at
  once. It is the SAME component and the same `verdictLines` — a screen chooses
  how MUCH of a landscape to show and never gets its own opinion about what it
  says.
- **A BULK CHECK IS A TO-DO LIST, so it leaves an open card.** `OpenSearch` in
  `store.ts`, rendered by `OpenSearchCard` in the unfinished region beside the
  jobs. All a list search used to leave behind was one recent-research row
  reading the raw comma string — no label, no count, nothing saying it stood for
  three separate answers — sitting under a properly labelled job and looking
  like the broken one.
- **It is not a `ResearchJob`, and the reason is the type.** A job researches ONE
  entity through a pipeline of register steps and settles when its profile page
  opens. A check has no entity, no steps and no profile; its unit of progress is
  a NAME. Bending `ResearchJob` around that would put an empty `entityId` and a
  fake step list into a type whose whole value is that neither is ever empty.
- **It closes when it is DISMISSED**, not on a timer and not on arrival. A job
  can settle by itself because Bird knows when the research finished; only the
  person checking the names knows when they are done with them.
- **De-duplicated on the SET of names**, so `aim, icq` after `icq, aim` is one
  card. `createdAt` is not refreshed on a repeat — it is what the card reports
  as "unfinished for two hours", and re-running a search does not make the task
  newer. Both rules are `createResearchJob`'s, arriving from a new direction.
- **Only a LIST gets a card.** One name is one answer on one screen and already
  re-runnable from its history row; a card for every search anybody ever ran is
  the column of yellow the job list was already redesigned to avoid.

**THE ADVANCED PANEL COMPOSES A SEARCH; IT NEVER REFINES ONE.** It took the
term on screen, seeded its `MARKS` field from it and offered to narrow that
search — and it could not: pressing submit ran a SECOND search with its own
filters and its own list of results, so a reader who wanted to narrow the 120
marks in front of them got another 120 underneath. Worse, the rows in that
second list opened `/asset/{id}`, which cannot resolve a searched mark, so the
whole panel's one destination was "Record not found".

**NARROWING BELONGS TO THE LIST — see § Filter, below.** The panel is rendered
only when there is no search on screen at all, which is why it no longer takes
a term: there is never one to take. The seeding that fixed the empty field was
a correct fix to the wrong shape, and it went with it.

**A `?q=` ARRIVAL SKIPS `start()`, AND THAT HAS NOW COST THE SAME BUG TWICE.**
The initial state sets `submitted` straight from `?q=`, so a search that arrives
as a LINK never passes through the function where every side effect lives: a
`?q=` serial printed "Opening that record directly" over an empty screen because
nothing fired the lookup, and a `?q=` list left no open name check because
nothing called `openSearch`. A shared link to a bulk check is exactly the link
somebody sends themselves to finish later. One mount-guarded effect now stands
in for `start()`, and `landscape-record-guards.test.ts` pins it as one test over
one effect so a third side effect cannot be added and forgotten.

### An article address

`article-intent.ts` reads the path; `article-subject.ts` ranks what it found.
This is the ONE place the deterministic rule above bends, and it bends in the
direction the rule already points: reading the address stays a regex, and only
"which of these names is the story about" reaches a model.

- **The PATH proves it, not a list of publications.** `techcrunch.com` is a
  company; `techcrunch.com/2025/05/08/<twelve words>/` is an article. A date
  segment or a long hyphenated slug is a regex, so no registry of news sites has
  to be maintained and every publication nobody has thought of yet is covered.
  `/about-us` is two words and stays below the bar.
- **THE ADDRESS IS READ, AND THE PAGE IS READ FOR IDENTIFIERS ONLY.** This said
  "READ, NEVER FETCHED — retrieving the page would be scraping, which § Out of
  scope forbids", and it was half right for a year. It was right that Bird must
  not lift claims, parties or conclusions out of somebody's prose. It was wrong
  that reading the address was enough: measured on a Bloomberg Law story about a
  patent suit, the URL named the DEFENDANT and nothing else, while the plaintiff
  and **US Patent No. RE47,533** were in the body — so the one fact a reader
  came for was the one Bird refused to look at. See § What an article cites.
- **Bird extracts CANDIDATES and refuses to choose.** Measured on that URL the
  two obvious deterministic rules disagree: most-repeated picks `fizz`, which is
  right, and first-non-stopword picks `social`, which is not. A heuristic that
  is right on the example it was written for and wrong on the next one is worse
  than no guess, so the screen offers the names and the reader picks. The
  publisher is offered too, last — a piece on a publication's own site really
  might be about that publication.
- **The model RANKS and cannot invent.** `selectSubject` validates every answer
  back against the extracted candidates, so a name that was never in the address
  cannot reach a register search however confidently it was produced —
  structurally the same guard as `selectCodes`. The prompt also forbids
  answering from memory of the story, for the same reason the logo prompt
  forbids naming the brand: a model that recognises the subject stops reading
  the evidence. Candidates the model omits are appended rather than dropped — a
  ranking may reorder the options and never remove one.
- **The noise list will never be complete, and that is survivable.** Filtering
  headline filler is a lexicon and a lexicon always misses a word — but because
  this module does not choose, a word it fails to drop is one extra chip the
  ranking puts last, not a wrong company searched. Do not grow the list against
  examples. The half worth defending is Bird's OWN subject vocabulary
  (`trademark`, `infringement`, `sues`): an article reaching this product is
  usually about a lawsuit, so those words are nearly guaranteed to appear and
  nearly guaranteed not to be the brand.
- **It runs on SUBMIT, never while typing**, because the reading under the box
  updates on every keystroke and a network call cannot. `staleTime: Infinity` —
  the address is the entire input, so re-asking bills twice for one answer.
- **A declining vendor loses the ranking, not the answer.** `fallbackSubject`
  orders by repetition and the screen SAYS it is Bird's own order. Without that
  sentence the fallback looks exactly like a model's ranking, which is a
  confidence Bird did not earn.

**THE WORDMARK IN THE TOP LEFT IS THE WAY BACK TO AN EMPTY SEARCH, and the
landing page had none.** The minimal masthead was `justify-end` with only the
account menu in it, so the one screen whose whole job is a search box was the
one screen with nothing where every other screen puts a way home — the sidebar
on desktop, the header bar below `lg`. It only shows once results have pushed
the hero away, which is exactly when it is needed and exactly when it was
missing.

**`AppShell`'s `home` prop has THREE states, because there are three answers.**
`"link"` is an ordinary link home and the default. A FUNCTION makes it a button
that resets the page it is on: a `<Link to="/">` cannot do the job on the
landing page, because that route does not remount when it navigates to itself,
so the search on screen survives the one control that means "start again".
`"none"` renders nothing.

**`"none"` is what the empty landing state uses, because the hero already prints
the wordmark at 60px in the middle of the screen** — a second one 8px above it
is the same fact twice, which is the profile header's "Media Temple, Inc.
(legal) · MEDIA TEMPLE, INC. (legal)" arriving in the masthead. `searching` is
the one flag that separates the two: the hero renders on `searching ? null :
…`, the masthead takes the inverse, so exactly one is on screen at any moment
and the way home appears the instant the hero stops being one. The hidden branch
still renders an empty `<span />` — `justify-between` with one child would push
the account menu to the left, moving the only other control on the screen.

`goHome` clears the state, and clears `?q=` out of the URL too — leaving it
there is a link that reopens the search somebody just dismissed, and `?q=` is
what makes a search shareable.

**`focus()` comes FIRST, before any state change, for the reason the pull
gesture already documents**: iOS refuses to focus an input outside a user
gesture and the activation window closes the moment the handler yields. A focus
in an effect after the clear is a keyboard that never rises.

**THE PLACEHOLDER IS MEASURED AT 320px, NOT AT THE WIDTH IT HAPPENS TO BE READ
AT.** It said "Search a name, paste a link, or drop a logo" and the field cut it
at "or drop a" — mid-phrase, no ellipsis, on the first thing anybody sees. The
bar spends 96px of its right edge on the upload and search controls, so the text
gets 170px at 320px, 210px at 360px and 240px at 390px against the 213px it
needed: it clipped on two of the three widths this product supports. A first
shortening to "…or paste a link" still needed 213px and still clipped on two —
the fix has to be MEASURED, not merely shorter. "Search a name or link" needs
156px and clears the narrowest case by 14px, real slack for a font stack that
resolves differently on every platform. **The dropped-logo route is not lost**:
the upload glyph inside the bar IS that affordance, and a placeholder describing
a control sitting next to it was the redundancy that made it not fit.

**PULL DOWN AT THE TOP TO REACH THE BOX, because `autoFocus` does nothing on a
phone.** iOS refuses to focus an input and raise the keyboard without a user
gesture, so the box's `autoFocus` works on a desktop and is inert on the one
device where reaching it is actually a stretch. A touch IS that gesture, which
is the whole mechanism: `focus()` is called SYNCHRONOUSLY inside the touch
handler, because deferring it by even a `setTimeout` leaves the activation
window and iOS silently declines.

It fires on RELEASE, not at the threshold — raising a keyboard into a page that
is still rubber-banding reads as a lurch, and waiting for the lift is what makes
the gesture abandonable and lets the hint say "release to search" and mean it.
The hint exists only while the pull is happening, so it costs nothing at rest
and still makes an invisible shortcut discoverable; it is `aria-hidden`, because
announcing a touch-only affordance describes something its listener cannot
perform. Listeners are passive — nothing calls `preventDefault`, and the native
rubber-band is the gesture's own feedback rather than something to fight.

**It is a SHORTCUT, never the affordance** — the same rule swipe-to-clear
states. `canBeginPull` and `pullProgress` hold the guards so they are checkable;
the listener plumbing needs a thumb and says so.

**The suggestion list closes on an INTENTION, never on a blur.** It used to
close 120ms after the input lost focus, so the iOS keyboard's own dismiss key
closed it — and dismissing the keyboard is exactly what someone does to SEE a
list the keyboard is covering, so the gesture for reading the suggestions
destroyed them. Closing is now tied to picking one, pressing Escape, or pointing
at something else: a `pointerdown` outside the box, not a `click`, because on a
touch screen a click resolves after the tap sequence and the list stayed up
through a whole flick of the page underneath.

**A dropped ZIP is a request for many searches, not one search of a ZIP.** That
is the whole reason someone packs twenty logos into an archive. Expansion is
bounded by `ARCHIVE_LIMITS` and the bound is stated — a truncated batch that
looks complete is the failure to avoid. The cap is on the TOTAL across one drop,
not per file, or four archives of twenty would quietly become eighty metered
searches.

**Files are classified by their BYTES.** An extension is a claim by whoever named
the file; PNG, JPEG, GIF, WebP and ZIP all carry unambiguous magic numbers, so a
`.png` that is really a PDF is caught before it reaches a metered API that would
reject it anyway.

**One logo runner, not two.** `useLogoBatch` runs a single image as a batch of
one. There were two hooks for a while and they drifted immediately — comparison
depth, allowance handling and empty-result wording all had to be right in both,
and only one was tested. `LogoRun` and `LogoResults` are shared by `/` and
`/register` for the same reason.

## What a row is labelled with

`display.ts` is the one place a value is formatted for reading, and it is pure —
`now` is always an argument, so every rule is asserted at a fixed instant rather
than observed. It formats; it never normalizes. Register values are still
normalized only in `normalize.ts` (invariant 5), and `display.ts` IMPORTS that
rather than keeping a second opinion about what two strings mean.

Three things it settles, each of which shipped wrong first.

- **A HISTORY ROW IS WRITTEN FOR EVERY SEARCH, and for a long time it was
  written for almost none of them.** `pushRecent` was called from exactly one
  place — picking a company out of the candidate list — and `RecentSearch`
  required an `entityId`, so "recent research" was really "recent COMPANIES": a
  term search, a serial lookup and a pasted article all left nothing behind.
  Somebody who had searched a dozen names and opened one profile saw a history
  of one row, which reads as the feature being broken rather than as it meaning
  something narrower than its heading. `start()` is now where it is recorded,
  because that is every route into a search. `unsupported` is the one kind not
  kept — Bird has READ that address and refuses to search it, so the row would
  link to a refusal.
- **A row has TWO destinations, and its `entityId` decides which.** With one,
  the row opens that profile. Without one, it re-runs itself through `?q=`,
  which is the honest destination because it is all there was. Sending both to
  `/profile/$entityId` is what made the second kind unrecordable to begin with.
- **De-duplication is by the ENTITY where there is one, and by the QUERY where
  there is not.** Keying on the query alone is a bug this list already fixed
  once — "Pixate" reaches about twenty companies, so one row stood for two
  unrelated profiles — and keying on the entity alone is what made a term search
  unrecordable. A search that LATER reaches a company also clears the row it
  left on the way through, so one journey is one row rather than "orkut" sitting
  above "Okutake, Stacey".
- **The row stores `raw`, not `query`** — what was typed, not what Bird made of
  it. `buc-ees.com` searches the register for "buc ees", so storing the derived
  term would label a row with words nobody typed, and `?q=buc ees` would re-run
  as an ordinary name search rather than as the URL reading that produced it.
- **A history row is labelled with who was REACHED, not what was TYPED.**
  `pushRecent` de-duplicates on `entityId`, so two rows can only ever be two
  DIFFERENT companies — which is why a list labelled by query alone showed
  "Pixate" twice, opening two unrelated profiles, and read as a duplication bug
  in the store. `RecentSearch.displayName` leads and the query drops underneath
  only when the two differ. A refresh from a profile has no idea what was typed
  to get there, so `pushRecent` restores the prior row's query rather than
  overwriting it with the entity's own name.
- **AND SOMETIMES THE REGISTER IS THE ONE REPEATING ITSELF.** USPTO's
  `firstApplicantName` carries a doubled applicant name — "APPLE INC. APPLE
  INC." — and Bird printed it verbatim, so a patent record read "Back to APPLE
  INC. APPLE INC." above a button saying "View APPLE INC. APPLE INC.". Same
  rule as above, arriving from the source rather than from Bird's layout, and a
  reader cannot tell the two apart. `collapseRepeatedName` is display ONLY: the
  doubled string is what the register published, so invariant 6 keeps it on
  `nativeOwnerName` and on the owner, and only what a reader sees collapses.
  It compares the halves NORMALIZED and keeps the first spelling, the two rules
  `visibleAliases` already follows, and it collapses BEFORE de-duplication or
  the doubled spelling survives as an alias — the same repetition one line
  further down. Deliberately conservative at two words a side: "Hubba Hubba" is
  a plausible mark and "APPLE INC. APPLE INC." is not a company, so a doubled
  ONE-word applicant is left alone. Showing a register's own oddity is a
  blemish; truncating a real company's name is a wrong answer.
- **A repeated fact is one fact.** The profile header printed the entity name,
  then "Canonical / legal name: `<the same string>`" under it, then "Media
  Temple, Inc. (legal) · MEDIA TEMPLE, INC. (legal)" under that. `canonicalAdds`
  and `visibleAliases` compare on the NORMALIZED owner key, so a casing or
  legal-form respelling collapses; the first-recorded spelling is what survives,
  because invariant 6 keeps source-native values. A tag every alias carries
  ("legal") distinguishes nothing and is not printed; "formerly" is.
- **A timestamp states staleness, not precision.** "Last verified 8/22/2026,
  9:05:58 PM" claimed a resolution no verification has. `relativeTime` says how
  old it is and the exact stamp travels in a `title`. Day headings (`groupByDay`)
  replace a column of eight identical dates, and rows older than yesterday carry
  `shortDate`, where a heading has stopped locating anything.

## Searching a term, not a company

**A brand word is usually a question about the MARK, and Bird answered about
the COMPANY.** Typing "Pixate" produced "Which entity should Bird research?"
and twenty candidates — Pixate, Inc., Pixatel Systems, and eighteen more
including Pirate Mike's, Captain Sundae and AMPLIFY SNACK BRANDS, each
captioned "appears on US register records matching Pixate". Somebody weighing
up a name wants the marks: how many read it, how many are still live, which
classes they sit in.

**THE CAPTION WAS ALSO FALSE, and that is the more serious half.** Markbase's
`/search?q=` is a FUZZY match ranked by closeness. Measured live for "pixate":
PIXATE, PIXATE FREESTYLE, PIXATEL, PIXATELL — then PIRATE, PILATES, PIATEK,
PILATEA, and by page three every row is a pirate-themed snack brand, with
`total_hits` still reporting 1000, the saturation value. Captain Sundae owns
PIRATE'S BOOTY. Nothing of theirs matches "Pixate".

`mark-landscape.ts` fixes the sentence. Four rules are load-bearing:

- **`matchTerm` is a STRING rule and states itself.** A term is a PHRASE, and a
  mark counts when a run of its WORDS spells that phrase — punctuation and
  spacing ignored, word boundaries respected. Two allowances at the ends: the
  run may continue past the term (PIXATEL from PIXATE), and the term's FINAL
  word may be cut short by anything leaving three characters (PIXA, MEDIA
  TEMPL). Every word before the last must be present in full. PIXATEL and
  PIXATELL count; PIRATE and PILATES do not. Whether PIRATE is confusable with
  PIXATE is a legal judgement on evidence Bird does not hold, and folding
  phonetic neighbours into a count would publish that judgement as a number.
- **A MULTI-WORD TERM IS WHERE THAT RULE WENT WRONG, AND THE FAILURE WAS TOTAL.**
  It used to match word by word: "the term begins with one of the mark's words"
  was the truncation allowance, and correct while a term was one word. Searching
  "Hey you never know" made `hey` a prefix of the term, so EVERY mark containing
  HEY counted — HEY CAVIAR, HEY SNAXY, HEY BUDDY, HEY CHAMP, HEY! YOU LIKE
  BARBECUE SAUCE? — and the screen read "120 US marks read this name. 57 are
  live." Measured against the live index the true answer is **two**, both NEW
  YORK STATE LOTTERY marks reading HEY, YOU NEVER KNOW, both cancelled, and both
  were the top two rows of page one the whole time. `MIN` bounding the LAST word
  is what stops the allowance meaning "shares an opening": HEY YOU is a real
  mark and a real near-miss, and it is not HEY YOU NEVER KNOW. Spelling is
  compared without spaces so `buc-ees.com` still reaches BUC-EE'S; runs are
  still built from whole words, so this is not a substring search.
- **What was excluded is REPORTED, with examples.** An unexplained gap between
  "the index returned thirty" and "Bird counted four" is the same silence this
  codebase keeps meeting from new directions.
- **The walk stops on RELEVANCE, not on emptiness.** `searchPage` is exposed as
  a page so the landscape can stop at the first page producing no match; the
  fuzzy tail runs on for as long as you keep asking, and walking it would spend
  the month's quota collecting noise. `truncated` says when the cap bound.
- **Status buckets sum to the mark count exactly**, like every other headline
  number here. Classes deliberately do NOT — a mark filed in three classes is
  one mark in each — and the screen says so.

**The answer leads, and near-misses are not a footnote.** The first version
stacked five sections at identical weight and pushed the figure a reader acts
on off the bottom of a phone, with the excluded marks reduced to a grey list of
bare words. Two rules came out of that:

- **`verdictLines` is the headline** — "4 US marks have this name. None of them
  are live." Composed in the pure module beside the arithmetic, and it never
  says available, free, safe, clear or taken; `describeLandscape` carries the
  caveat that keeps "no live mark" distinct from "the name is free".
- **AND IT SETS AS ONE LINE, WHICH A HARD `<br />` WAS PREVENTING.** The two
  sentences read as one statement — "60 US marks have this name. 14 are live."
  — and breaking after the first at every width made the second look like a
  separate finding, with a short line stranded beside a long one even on a
  desktop, where the pair fits across less than half the panel. Two things
  replace the break, and the first is the same rule the share card follows.
  The size is FLUID rather than stepped (`clamp(0.9375rem, 4.3vw, 1.5rem)`),
  because what has to fit varies with the ANSWER as much as with the screen:
  that verdict is 40 characters and "No US mark has this name. The index
  returned 12 near-misses, uncounted." is 71. Measured in a browser against
  the real panel, the ordinary verdict is one line from 360px up with about
  4% of width to spare, and the ceiling is the old `text-2xl` so the desktop
  headline is unchanged. And EACH SENTENCE IS ITS OWN INLINE BOX, so the break
  lands where a reader would put it: wrapping as plain text at 320px,
  `text-balance` split it as "60 US marks have / this name. 14 are live." —
  a clause broken across lines, which reads as a rendering fault. Two
  `inline-block` spans sit together while they fit and take a line each when
  they do not, and a sentence too wide for the panel still wraps INSIDE its
  own box rather than overflowing it.
- **THE DEAD MARKS FOLD AWAY, AND THE FOLD IS `CollapsiblePanel`.** Measured on
  "altavista": 47 marks, 11 live, 36 dead, so listed flat the nine registered
  marks a reader has to weigh sat under thirty-six rows of "Cancelled —
  Section 8". The count stays on the header, so the section states its own
  denominator and nothing goes missing silently.
- **THE FOLD IS "NOT LIVE", AND IT WAS LABELLED "DEAD".** The split is on
  `active || pending`, so an `undetermined` mark lands in it — and the header
  hard-coded the word `Dead` and the black `bg-dead` swatch beside it.
  Measured on "Instacart": the legend read `Dead 0 · Undetermined 1` and the
  fold forty pixels below it read `Dead 1`, on the same screen, about the same
  mark. That is § Live sources rule 7 arriving in a heading — the rule the
  normalizer obeys, undone by the thing that names its output — and a count
  that does not reconcile with the legend above it, which § Quantification asks
  of every number here. The header names the buckets it ACTUALLY holds, one
  swatch and count each, both taken from `BUCKETS` so it cannot disagree with
  the legend about what a bucket is called or what colour it is. Never a fifth
  word covering both: "Dead or undetermined" is Bird summarising two different
  facts into one, which is what the black dot was doing.
- **AND IT WAS A FOURTH COPY OF A DISCLOSURE, WHICH IS WHY IT LOOKED BROKEN
  WHEN OPENED.** It was a bordered button with a SEPARATE `Panel` beneath it on
  `mt-2`, so opening pushed a detached card into the page rather than growing
  the one that was tapped — nothing tied the rows to the control that revealed
  them, and on a phone the header scrolls out of view before the first row
  arrives. `CollapsiblePanel` is one surface: the body lives INSIDE the panel
  under a hairline. It also already solved everything the copy had lost — the
  `0fr -> 1fr` fold that animates to a height nothing measured, `aria-controls`
  tying header to body, `inert` keeping Tab out of a closed list, and a body
  that stays mounted so a printed report carries it. § One logo runner, not
  two, arriving from a new direction.
- **`flush` is what let a ROW LIST live in it**, and it is a real distinction
  rather than a style flag: a divided list cannot sit inside the panel's own
  padding, because rules that stop short of both edges read as underlines. The
  header keeps its padding, the body loses it, and the hairline between them is
  what says the rows are inside this panel rather than beneath it.
- **`meta` TAKES A FUNCTION, for the one thing a static string cannot say.**
  The chevron already reports open state and on most panels that is enough —
  but a disclosure sitting on top of thirty-seven rows is one somebody scrolls
  back to, and by then the chevron is a 16px glyph they are hunting for rather
  than a state they can read. "Show" / "Hide" beside it costs nothing and was
  in the hand-rolled version; dropping it while fixing the attachment would
  have traded one legibility problem for another.
- **`nearMisses` carries RECORDS, not names.** For "Pixate" the index also
  returns PIRATE MIKE'S, which is registered and live — the single most
  decision-relevant row on the screen, and it was 11px grey text. They are
  shown with their status, live ones first, still uncounted and still labelled
  as what the index returned rather than what Bird matched.
- **The class filter narrows the LIST, never the verdict.** "Is this name
  taken" is a question about the whole register; "how crowded is my class" is
  the next one down, and answering the second in the headline would overstate
  how clear the name is.
- **AND THE SEARCH-OUTCOME ROWS WERE THE ONE ROUTE LEFT INTO THAT DEAD END.**
  The landscape's rows were corrected to open the sheet; `SearchOutcome`'s were
  not, so every row of an advanced or serial search still opened
  `/asset/{id}` — "Record not found. Open it from a profile so Bird knows which
  portfolio it belongs to", on a record the screen had just listed. They open
  the same sheet now, keyed on the same serial, with one sheet per outcome
  rather than one per row. A row with no serial opens nothing. The page stays,
  because a link can still land on it; what changed is that nothing inside Bird
  sends anybody there.
- **A row has TWO destinations, and neither is `/asset/{id}`.** That page
  resolves a record out of its owner's PROFILE — no register offers "fetch one
  record by Bird's canonical id" — and a landscape's marks are canonicalized
  under the synthetic entity `tm-landscape`, which has no profile. So every mark
  in every landscape used to land on "Record not found", from a link that was
  fifteen characters of wordmark wide. The CARD opens the record SHEET (§ The
  record sheet); the OWNER opens `/?q=`, Bird's entity resolution, which is the
  same hand-off the logo funnel already makes rather than deciding which company
  a string means. Stretched-target pattern — the wordmark is the control and its
  `::after` covers the card, so the accessibility tree still sees one per row,
  and the owner sits on `z-10` because nesting a control in an anchor is
  invalid.

### Filter

`MarkLandscape` carries it on its own list heading. It narrows and orders the
marks ALREADY COUNTED — it runs no request, and there is nothing to submit.

**IT IS CALLED FILTER, AND IT WAS CALLED REFINE.** "Refine" describes what the
control does to a search and "Filter" describes what it does to a LIST, which
is the thing under it.

- **THE CONTROLS BELONG TO THE LIST THEY CONTROL.** They were a fold under the
  search box with a submit and results of their own, which is § The universal
  input's account above. On the heading they are beside the rows they move, so
  "12 of 49" can be stated and meant.
- **AND THEY MAY NOT LIVE IN A SECTION THEY CAN EMPTY, WHICH IS HOW THIS
  CONTROL DELETED ITSELF.** It sat on the `Live` heading — the list heading
  only while the filter is off. Set the status to Dead and the live section
  unmounts, taking the heading and the control with it, so a reader who
  narrowed to dead marks was looking at a list they could no longer widen, with
  nothing on screen admitting a filter was on at all. Measured on "Instacart":
  103 marks, status Dead, and the control was gone.
- **WHAT IS HOISTED IS THE ROW, NOT THE CONTROL — AND THE FIRST FIX MOVED THE
  WRONG ONE.** Lifting the button onto a row of its own solved the unmounting
  and cost the placement: a control on a line by itself, above a heading it
  belongs to, reads as belonging to nothing. The HEADING ROW is what comes out
  of the section — `Live 16` on the left, the control on the right, one line,
  exactly where it was — and the live ROWS stay gated on there being any.
  `landscape-record-guards.test.ts` asserts it STRUCTURALLY, the control's
  position in the file before the live branch, so no later edit can tuck it
  back inside a section whose emptiness it causes.
- **THE HEADING RENDERS `Live 0`, AND THAT IS WHAT KEEPS THE ROW
  UNCONDITIONAL.** It is a true statement about a list narrowed to dead marks,
  it reconciles with the fold below it, and a heading that disappears is a
  heading the control can disappear with.
- **AND THE NARROWING RIDES ON THAT HEADING RATHER THAN A SENTENCE OF ITS
  OWN.** A separate "Showing 0 of 60" line was one more row for one fact and
  read as an extra line stranded above the list. `Live 0 of 40` says it in the
  count that was already there — the rule the class filter has always followed
  one clause over.
- **AND A FILTER THAT REMOVES EVERYTHING SAYS SO.** With both sections empty
  the list region rendered nothing at all under a control that had just been
  pressed, which reads as the page breaking rather than as the narrowing being
  too tight. The sentence is about the FILTER and never about the register —
  the marks were counted, the verdict above still says how many — and it
  carries the control that widens it again.
- **NO SUBMIT, SO NOTHING CAN BE DISABLED.** Every control applies as it
  changes. The 52px button, its zero-state label and the two lines about
  requests all go with it — which is most of the height the panel used to cost.
- **THREE CONTROLS, NOT SIX, AND EACH DROPPED ONE HAS A REASON.** CLASS already
  has the chips above it, carrying the count each filter returns, so repeating
  it is one fact twice. OWNER COUNTRY is gone because a `LandscapeMark` carries
  its text, owner, status, classes, filing year and serial and nothing about
  where the owner is — a control that cannot filter is worse than none. FILING
  is by YEAR because `filingYear` is what the mark carries; a date picker would
  promise a precision the data has not got.
- **THE DATE BOUNDS ARE `type="date"`, AND THAT NEEDED A FIELD CARRYING BACK.**
  They were YEAR inputs, because a `LandscapeMark` carried `filingYear` and
  nothing more — so a date picker would have promised a precision the filter
  did not have. On a phone that raised a NUMERIC KEYPAD where anybody expects
  the platform's own picker. The precision was never missing from the register:
  it was dropped in the mapper, so the mark carries `filingDate` now and the
  control is a real date picker on iOS and on a desktop alike. Compared as
  `YYYY-MM-DD` STRINGS — an ISO date sorts lexically exactly as it sorts
  chronologically, so nothing is parsed and nothing can drift a day across a
  timezone, which `new Date("2015-03-14")` genuinely can.
- **A MARK WITH NO FILING DATE IS NOT EXCLUDED BY A BOUND.** The register
  publishes marks with no filing date, and dropping those on a `from` bound
  reports them as outside a range Bird never measured them against — § Live
  sources rule 6 arriving in a filter. They sort last for the same reason:
  unplaced, not oldest and not newest.
- **THE SORT IS `termMatchRank`'s**, the same grading the count uses, so
  "exact" means on this list what it means in the verdict above it. The
  retrieved order is kept inside each grade, so an ordering reorders and
  changes nothing else.
- **THE FOOT STATES WHAT THE CONTROLS DID.** An ordering that moves nothing and
  a filter that removes nothing look exactly like controls that did not run.

### The record sheet

**A ROW OPENS A SHEET, NOT A NEW TAB, AND THE SERIAL IS WHY IT CAN.** The card
used to open `tsdr.uspto.gov` — always resolves, authoritative, and the wrong
gesture. Someone scanning twenty marks to answer "is this name taken" is
comparing them against each other, and every look at a record cost them their
place in the list, a browser chrome and a trip back. `RecordSheet` slides the
record up over the landscape instead.

`/asset/{id}` still cannot serve this, which is the constraint that shaped it —
that route needs a `?from=` entity and these marks have no profile. The sheet is
keyed on the SERIAL, the handle the index actually keys on, so it needs no
owner, no portfolio and no canonical id. `lookupSerial` goes straight to
`/trademark/{serial}` rather than through `lookupSerials`, which opens with the
Scale-gated batch POST and would pay a rejected request before every sheet.

- **THE OUTCOME IS FOUR-STATE.** `found` / `absent` / `unpresentable` /
  `unavailable`, and three of them are not "no record". A 404 is the index
  ANSWERING; anything else is the request not completing, and printing the
  second as the first is rule 6 broken where it does the most damage — the sheet
  opens FROM a list that just showed the reader that mark, so "no such record"
  would contradict the screen behind it. `unpresentable` is the row
  `toTrademarkRecords` drops for want of a word mark: a design-only mark is
  registered as a picture, and that record EXISTS.
- **The header renders from the ROW, the panels from the fetch.** The landscape
  already retrieved the mark text, owner, status and classes; making them wait
  on a second request would blank the sheet for a beat and show nothing that was
  not already tapped. It also means a FAILED lookup still leaves a sheet stating
  what the landscape knows, rather than an empty box.
- **One sheet for the whole landscape, not one per row.** Thirty rows would
  mount thirty portals, overlays and focus traps to have at most one open. The
  open mark is state on `MarkLandscape`, and it is kept while the sheet closes
  so the panel is not emptied mid-slide.
- **It does not link out to TSDR**, and that is a decision rather than an
  oversight. The sheet carried an "Open on USPTO TSDR" button on every outcome,
  on the argument that the authoritative copy should stay one tap away — but the
  whole point of the sheet is that the reading happens HERE, and a button
  offering to leave sits oddly under a record somebody opened in order to stay.
  The register is still NAMED in the outcome copy, so a reader who wants to
  verify a row knows where the authoritative copy is and that it takes the same
  serial. THE FOOTER ROW IS ITSELF THE CONTROL — full width and 56px, not a
  ~70px button floating in a 390px strip. A small button centred in a wide row
  leaves the rest of that row looking like part of the same affordance and doing
  nothing, which is the worst version of a dismiss control: the obvious place to
  jab a thumb is the wide empty area beside the word rather than the word.
- **`RecordDetail.tsx` is the single copy.** The sheet and `/asset/$assetId`
  render the same `RecordedDetail` and `StatusHistory` off the same `IpAsset` —
  § One logo runner, not two, arriving from a new direction.
- **A row with no serial opens nothing.** The index is keyed by serial and TSDR
  takes no other handle, so there is neither a record to retrieve nor a link to
  offer. Plain text, never an invented identifier.

**A SHARED `?q=` LINK CARRIES A SERIAL, AND THAT CRASHED THE ROUTE.** The router
JSON-parses search values, so `/?q=98029846` arrives as the NUMBER 98029846, and
`validateSearch`'s `typeof === "string"` guard let it through as one rather than
coercing it — `readIntent` then threw on `input.trim` and the landing page
rendered nothing at all. `?q=007` survived only because JSON cannot parse a
leading zero. A serial is one of the four things the universal input takes and
`?q=` is what makes a search shareable, so the shared link for a headline input
was the one that died. Fixed by coercing primitives.

**`?q=` IS READ ON EVERY CHANGE, NOT ONCE AT MOUNT — and until this it was read
once.** The landing route does not remount when it navigates to itself, so a
`<Link to="/" search={{ q }}>` changed the address bar and nothing else:
`submitted` is set in the `useState` INITIALISER, which runs one time. Every
recent-research row without an `entityId` is exactly that link, so tapping "Icq"
put `/?q=Icq` in the URL and left the reader looking at an empty hero. Measured
before the fix: the URL changed and the landscape count was 0.

It is the same trap `goHome` documents from the other side — a link home cannot
reset this page — and the same root as the two `?q=` bugs below it. One effect
is now the arrival path for the first render and every later one, and it re-runs
`start()`, which is the single place a search is counted, recorded and acted on.

**And `start()` WRITES `?q=`, which it never did.** The address bar kept whatever
the last link put there, so somebody who typed a search and pressed Share sent a
link to a different one — and a recent row for the query already in the URL
became a link to the value it already had, which navigates nowhere at all.
`appliedQuery` closes the loop: `start()` claims the value before it navigates,
so its own write comes back to the effect and is skipped rather than counted,
recorded and re-fired a second time.

**And a `?q=` serial has to FIRE its own lookup.** A serial is a record, so it
is a mutation rather than a query — right for a typed search, and the reason a
link did nothing: the initial state sets `submitted` straight from `?q=` without
going through `start()`, which is where the mutation lives. So the page printed
"Opening that record directly" over an empty screen. `runSerialLookup` is the
one copy and a mount-guard ref fires it. An entity `?q=` never had the problem,
because candidate resolution is a query and runs itself.

**It shows both, and does not guess.** The landscape renders above entity
resolution rather than instead of it: a term can legitimately be a mark and a
company, and Bird is not required to decide which was meant.

**It is not a clearance opinion and must never become one.** It counts what the
register records and shows every row behind every number. The measured answer
for "Pixate" is four marks, all dead — and Bird says exactly that and stops.
"No live mark" is not "the name is free": unregistered and common-law rights
never appear in this index, and `describeLandscape` is where that sentence
lives.

## Domain invariants

Break one of these and the product stops being trustworthy.

1. **A `SourceRecord` is a raw row from one register. An `IpAsset` is the
   canonical right one or more source records describe.** Never conflate them.
2. **One canonical asset = one jurisdictional application or right.**
3. **Every contributing source record is preserved** on
   `IpAsset.sourceRecordIds`. Deduplication never discards provenance.
4. **Related counterparts are linked, never merged.** A US mark and its EU
   counterpart are two assets joined by `relatedAssetIds`; both are counted.
5. **Normalization lives only in `normalize.ts`.** No inline status bucketing or
   owner-string munging anywhere else.
6. **Source-native values are always preserved** alongside normalized ones
   (`nativeStatuses`, `SourceRecord.nativeOwnerName`, `nativeJurisdiction`).
   `nativeStatusCode` is the one that earned its keep twice: the register's own
   status code is what its own PROCEDURE is keyed on, so it is what an
   explanation of a status can be keyed on — see § Why this status.
7. **Ownership conflicts are derived, not authored.** If two source records for
   one asset normalize to different owner keys, `canonicalize.ts` sets
   `hasOwnershipConflict`, clears `recordedOwnerId`, and emits a discrepancy.
   Never hand-write an ownership discrepancy in the seed data.
8. **Unrelated entities are never combined.** Companies sharing a word stay
   separate: entity resolution offers each and the user picks. The trademark
   index matches owner names as substrings, so filtering by normalized owner key
   is what keeps "Halcyon Tech, Inc." and "Halcyon Technologies, LLC" apart —
   and what was excluded is reported.

## Quantification rules

All of these live in `src/services/quantify.ts` and are enforced by
`quantify.test.ts`.

- **Deduplication key**: asset type + normalized jurisdiction + authoritative
  identifier, where the identifier is registration → publication → application
  number, in that order of preference, compared with punctuation stripped.
- **Type and status totals** are counted over canonical assets and must split
  back to the total exactly (`trademarks + patents === identifiableAssets`;
  `active + pending + inactive === identifiableAssets`).
- **Jurisdictions** = distinct normalized jurisdictions.
- **Recorded owners** = distinct normalized _current_ recorded owners.
  An asset with an unresolved conflict contributes none.
- **Assignment events** = distinct assignment record ids across the assets.
- **Ownership clarity %** = canonical assets that have exactly one resolved
  current recorded owner **and** no unresolved ownership conflict. Both
  conditions are required. Non-ownership discrepancies do not reduce it.
- **Field completeness %** = share of six checked fields present across all
  assets: authoritative identifier, filing date, jurisdiction, a known
  normalized status, a resolved recorded owner, a classification.
- **Source confidence** is a transparent function of the record set, not a
  judgement: corroborated by 2+ registers with an issued identifier → high;
  sources disagree on the owner, or only a low-rank source → low; else medium.
- **Status resolution**: any terminal status (cancelled / expired / abandoned)
  reported by _any_ register wins. A right one register calls dead is never
  presented as active.

**Totals, charts, filters and exports must reconcile exactly.** Every headline
number equals what the corresponding asset-explorer filter returns; the CSV
export contains exactly the rows currently visible.

Never hard-code a headline number. If you need a new metric, add it to
`computeMetrics` and add a reconciliation assertion to `quantify.test.ts`.

## Test fixtures

`src/services/live/__fixtures__/` holds responses captured off the live APIs,
plus `profiles.ts`, which assembles them into complete `IpProfile`s through the
same pipeline the server uses. Offline tests run against those.

They are real records, so `isDemo` is false throughout and no identifier is
invented. Keeping them real is the point: the reconciliation invariants are
asserted over shapes the registers actually produce — a PCT application with
neither a patent nor a publication number, a mark with no filing date, a status
code outside the mapped table — rather than over data written to satisfy them.

Fixtures never reach the app. `bun run test` stays offline; re-capture a fixture
from the live API when a schema changes rather than editing it by hand.

## Live sources and the credential boundary

US trademarks are live with no credential at all; US patents go live when
`USPTO_ODP_API_KEY` is set. With no key, patents are reported as **not checked**
— never as zero.

**THE DEPLOYED APP HAS `USPTO_ODP_API_KEY` SET.** Confirmed by the operator, so
the patent path is live in production and a patent result that fails to appear
there is a bug rather than a missing credential — do not ask again, and do not
diagnose an empty patent panel as "no key". Note the sandbox a session runs in
usually has NO key, so a patent call cannot be exercised locally: build against
the documented request shape and verify on the deployment.

Rules that must not be relaxed:

1. **Only `*.server.ts` modules read credentials.** `credentials.server.ts` is
   the single place an API key is read, and it never exports a secret value —
   only assembled headers and booleans.
2. **Never import a `*.server` module — or `@tanstack/react-start/server` — from
   client-reachable code.** The framework enforces its own request API the same
   way and more strictly: its import-protection plugin DENIES
   `@tanstack/react-start/server` in a client environment even when the import
   is DYNAMIC and even behind an `import.meta.env.SSR` guard. `__root.tsx`
   reached for it to read the request URL and the landing page died with
   "Import denied in client environment" — a full-screen error overlay, from a
   line that only ever runs on the server. It lives behind
   `site-origin.server.ts` now, and `server-only.test.ts` checks both.
   For Bird's own modules the rule is about STATIC imports specifically:
   Use a dynamic `import()` inside a server-function handler. A static import
   pulls the credential path into the client bundle; the app still builds and
   runs, so the failure is silent. `scripts/server-only.test.ts` guards this.
3. **Never prefix a secret with `VITE_`.** Vite inlines `VITE_*` into the client
   bundle. Only `VITE_SITE_URL` — a public URL — may carry the prefix.
4. **Provenance is counted, never asserted.** `isDemo` is false on everything
   today because everything is retrieved. It stays as the enforcement point: any
   future source that is not a fresh retrieval — a cache, a fixture, an offline
   mode — must set it, and `summarizeProvenance` will then label the screen
   accordingly. Never hard-code an origin label; never delete the field to
   "simplify".
5. **All live HTTP goes through `http.server.ts`**, which retries only transient
   failures and redacts credentials from errors. Never retry a 401 or a metered
   POST.
6. **A source that was not searched is `not-checked`, never `0`.** With no
   seeded data to fall back on this is the load-bearing rule: an unreachable
   register leaves a genuine hole, and reporting that hole as an empty result is
   the most misleading thing this product could do. The `not-checked` job state,
   the `coverage` discrepancies and `IpProfile.uncheckedAssetTypes` all exist
   for it. Set them only when the search really did not run — with a working
   search, a zero is a real zero and is shown as one.
7. **An unresolved status is `undetermined`, never `inactive`.** Registers carry
   more status values than any table holds. Bucketing an unrecognised one as
   dead would report live, prosecutable rights as expired; `undetermined` is a
   real bucket and counts toward
   `active + pending + inactive + undetermined === identifiableAssets`.
8. **Live entity ids are namespaced `usp:`**, so a route always knows which
   adapter owns an id. `isLiveEntityId` is the only test for it — never sniff
   the id shape inline.
9. **Keep I/O out of the mappers.** `uspto-patents.ts` is pure and testable
   anywhere; `uspto-patents.server.ts` holds every request. Never invent a value
   the register did not supply — drop the row and count it.

### What the sources can actually do

Verified by probing: a `401` means the route exists, `403 Missing Authentication
Token` means it does not.

- **Patents: implemented.** `POST api.uspto.gov/api/v1/patent/applications/search`
  by applicant name AND by `applicationMetaData.inventionTitle` — see § A patent
  subject search; `/{id}/assignment` returns chain of title, one application per
  call — hence `LIMITS` and the coverage notes that state what was capped.
- **Entity resolution: implemented**, from that endpoint's
  `firstApplicantName` facet grouped by owner key. Real IP holders, ranked by
  the register's own counts.
- **Trademarks: implemented through a third-party index**, because USPTO
  publishes nothing that turns an owner name into a portfolio — TSDR retrieves a
  mark BY NUMBER only. `markbase.ts` maps the index; `tm-status-codes.ts`
  resolves status. Two rules there are load-bearing:
  - **Status resolves from the numeric code, never from its wording.** USPTO's
    own text sends the `normalize.ts` keyword rules wrong: "Fourth
    Extension-Granted" → _granted_, "Publication/Registration review complete" →
    _registered_. Both would promote a pending application to active.
    `tm-status-codes.test.ts` pins this and proves the traps are real.
  - **Bird filters owners, the index does not.** Owner search is a substring
    match, so a query returns similarly-named companies. Keep a row only when
    its owner string normalizes to the researched entity's key, and report what
    was excluded. Never widen this to "close enough".
  - **Carry the resolved status on the record.** `SourceRecord.resolvedStatus`
    exists because canonicalization otherwise re-derives status by keyword-
    matching `nativeStatus`, and USPTO's trademark wording defeats that:
    "Renewed Post Reg." and "Section 8 and 15 — Accepted and acknowledged" are
    live registrations containing no word that says so. Skipping this reported
    66% of a real portfolio as status-undetermined. Any adapter whose source
    publishes a status CODE must set it.

### A patent subject search

`titleQuery` in `uspto-patents.ts` (pure), `searchPatentSubject` in
`uspto-patents.server.ts`, `PatentSubject.tsx` on screen. It runs ONLY when the
input named patents — the qualifier `readAssetIntent` already stripped — so it
is Bird acting on a reinterpretation it has told the reader about, rather than
spending a call on every name search.

- **THE ENDPOINT WAS NEVER THE LIMIT; PROP'S QUESTION WAS.** This file used to
  state in capitals that patents are reachable only through the company,
  "because the ODP endpoint Bird uses searches
  `applicationMetaData.firstApplicantName`". That was true of the QUERY Bird
  sent and not of the API: `q` is a field-scoped query and
  `applicationMetaData.inventionTitle` is one of the fields it indexes. A
  documented limit that is really a description of one's own code is the worst
  kind, because it stops anyone looking.
- **A PHRASE, NEVER LOOSE WORDS.** `asPhraseValue` quotes the term, because
  "secure communication" as bare terms matches any title carrying either — most
  of the register. Same reason `matchTerm` is a phrase rule and the EUIPO term
  is quoted into RSQL.
- **AND THE CEILING IS THE REGISTER'S, WHICH THE PANEL SAYS OUT LOUD.** A US
  design patent is titled by the ARTICLE, not the product — 37 CFR 1.153
  requires it — so Apple's iPod design patents are called "Electronic device"
  and contain the word iPod nowhere. "iPod design patents", the input this was
  built for, therefore returns little or nothing from a title search, and that
  is the register being consistent rather than Bird failing. The panel states
  it and points at the company below, which is the route that does answer it.
- **So it ADDS a channel rather than replacing one.** Title search finds
  SUBJECTS ("secure communication of network traffic"); the OWNER route finds
  PRODUCTS through the company that holds them — see § A brand's patents,
  through its recorded owner, which is what actually answers the input this was
  built for. Bird runs both and says which is which — the same shape as the
  landscape rendering above entity resolution instead of choosing between them.
- **THE OWNER'S OWN FILINGS LEAD, AND SORTING WAS THE WHOLE FIX.** A title
  search for "iPod" returns 42 real US applications and the first one on screen
  was MODALITY, LLC's "System and method for linking and managing audio, image,
  and text data on an iPod" — a correct hit, and not what anybody typing "iPod
  patents" meant. The pool was never wrong; those 42 ARE every application
  whose title carries the word. They only needed sorting by a fact already on
  the page: the trademark register records APPLE INC. on the marks reading
  IPOD. `splitByRecordedOwner` compares on the normalized owner key, so there
  is no ranking to disagree with and no request spent.
- **The rest are KEPT, below a labelled divider.** A third party filing around
  somebody's brand is among the more decision-relevant records this product can
  surface — it is how you learn Belkin is filing cases for your product. It
  moves down, it never disappears.
- **A subject row links to `/?q=<applicant>`, not to `/asset/{id}`.** These
  records carry the synthetic entity id `patent-subject` and have no profile,
  which is exactly the dead end a landscape row already documents. It is
  deliberately NOT namespaced `usp:`, because `isLiveEntityId` promises a route
  that an id can be resolved as a live PROFILE and this one cannot.
- **`null` means Bird could not look.** The server function returns it when the
  key is absent or the request failed, and the panel prints "Not checked" with
  the reason — § Live sources rule 6, where a zero would read as "Apple holds no
  patents with this in the title" on a screen that asked for patents by name.

### A brand's patents, through its recorded owner

`brand-owner.ts` (pure), `searchBrandPatents` in `uspto-patents.server.ts`,
`BrandPatents.tsx` on screen. This is the channel that actually answers "iPod
design patents", and it exists because the previous answer was to explain why
there wasn't one.

- **THE CEILING WAS REAL AND THE DEAD END WAS NOT.** A title search finds
  SUBJECTS, and 37 CFR 1.153 titles a design patent by the ARTICLE, so Apple's
  iPod design patents are called "Electronic device". Bird stated that
  correctly, pointed at the company list, and left the reader to walk the last
  step by hand — on a screen that already held everything needed to walk it.
- **THE LINK BETWEEN THE TWO REGISTERS IS A FILING, NOT A RECOLLECTION.** The
  US trademark register records APPLE INC. on the marks reading IPOD; measured
  live, 25 of the 54 marks the landscape counts. A model asked "who makes the
  iPod" reaches the same answer from memory, which is what the logo prompt and
  the portfolio prompt each forbid by name — it stops reading the evidence, and
  it fails silently for exactly the unknown brands this is worth having for.
- **IT READS THE LANDSCAPE, NOT THE INDEX.** `MarkLandscape.owners` is already
  counted over marks that pass `matchTerm` across the whole paged walk, so the
  denominator is the number printed further down the same screen, the fuzzy
  tail is already excluded, and the owner costs no request at all. Going back
  to `/search` would have given a share of one page and called it a share of
  the register.
- **A MAJORITY IS THE WRONG BAR, AND MEASURING IT IS WHAT SHOWED WHY.** 54 US
  marks read IPOD across about twenty parties; Apple holds 25 and the next
  holder has 2. A majority rule abstains at 46% on a word where the register
  could hardly point harder — long fragmented tails are normal. So `MARGIN`
  (the leader holds at least 3x the runner-up: clear of the field, not merely
  first) and `FLOOR` (at least a quarter: a substantial part of the word's
  presence, so three marks against a tail of singletons does not "dominate" a
  word nobody holds). Both are judgement and neither is hidden —
  `describeBrandOwner` always prints the two counts it acted on.
- **AND THE LANDSCAPE WAS SPLITTING ONE COMPANY IN TWO.** `owners` was keyed on
  the RAW string, so "APPLE INC." (16 marks) and "Apple Inc." (8) were two
  owners of one company and the largest holder of the word appeared as two
  mid-sized ones. That is invariant 5 and the oldest premise in this product.
  Keyed on `normalizeOwnerName` now, first-recorded spelling surviving.
- **A ROW OPENS A REAL PROFILE.** The owner resolves to a `usp:` entity, unlike
  a subject row whose synthetic id has none, so the panel links to the company
  rather than handing off to a search for its own name.
- **THE KIND FILTER NARROWS A PAGE, AND THE PANEL SAYS SO.** `patentKindOf`
  reads series 29 and the `D`/`PP` grant prefixes off identifiers Bird already
  retrieves — no new field, no unverified query syntax — but it therefore
  filters what was RETRIEVED rather than the register. `retrieved` and
  `totalAvailable` both travel with the result, because "3 design patents" and
  "3 among the 100 Bird read of 20,431" are different claims. `undefined` is a
  real kind: an ungranted application outside series 29 names none, and those
  are counted and reported rather than swept into the majority. Narrowing at
  the query is the next improvement and needs a key to verify.

### A company's own patents

**SEARCHING A COMPANY NAME UNDER `Patents` FOUND NONE, AND PROP HAD THE NUMBER
ON THE SAME SCREEN.** Typing "AAA Internet Publishing Inc" on the day that
company's patent was in the news led with "No US patent application has this in
its title" and "0 marks" — and the answer, **eleven US patent applications**,
was sitting inside a candidate card below both of them, uncounted and one tap
away.

- **`readBrandOwner` REACHES A COMPANY THROUGH ITS MARKS, WHICH IS THE WRONG
  ROUTE FOR A CORPORATE NAME.** It is right for a PRODUCT — IPOD to Apple, off
  the marks reading the word — and a company's own name usually reads on no
  mark at all, so nothing dominated and no owner was derived.
- **ENTITY RESOLUTION ALREADY HELD IT.** It searches the patent register BY
  APPLICANT, so a candidate's record hint is a count of that company's filings.
  Bird knew the number and did not show the records.
- **EXACTLY ONE STRONG CANDIDATE, AND THAT BOUND IS INVARIANT 8.** Two `high`
  matches means two companies and Bird does not choose between them. One exact
  match on the owner name is not a choice, it is the answer — and the candidate
  list stays on screen underneath either way. It counts the HIGH matches only:
  a weaker candidate merely mentions the words, and one exact owner beside a
  tail of those is not ambiguous.
- **SO A COMPANY SEARCH OPENS THAT COMPANY RATHER THAN OFFERING IT.**
  `readCompanySearch` holds the rule, pure, in `candidate-view.ts`. Two things
  can settle that a search is about a company and neither is a guess: a LEGAL
  FORM, which is deterministic and known before a request goes out, and an
  EMPTY LANDSCAPE, which settles it after the walk — a term no mark reads is
  not a mark search whatever it looked like.
- **AND THE EMPTY-LANDSCAPE HALF IS WHY THIS IS NOT SIMPLY "ONE STRONG
  CANDIDATE".** "Instagram" resolves to exactly one strong owner too — and 35
  US marks read it, 16 of them live, which is the answer somebody typing a
  brand word wants. Redirecting every such search to a company profile would
  undo § Searching a term, not a company, the oldest correction on this screen.
  It takes a legal form or an empty landscape to override it.
- **`markCount` IS `undefined` WHILE THE WALK IS STILL RUNNING**, and reading
  that as "no marks" would redirect every search a moment before its own answer
  arrived. § Live sources rule 6 in miniature: an unfinished search is not an
  empty one.
- **THE SENTENCE IS DIFFERENT BECAUSE THE ARGUMENT IS.** The landscape route
  earns its company from counted marks and prints the two counts it acted on;
  this one is the register's own applicant name matching what was typed, so it
  says that and nothing more.
- **AND THE GATE TESTS `leading`, NOT THE READING.** `readBrandOwner` ALWAYS
  returns a `BrandOwnerReading` — it carries the counts it weighed even when
  nothing dominated — so branching on the reading itself sent every leaderless
  search down the landscape path, where `describeBrandOwner` correctly returns
  nothing and the panel then had no basis to render with. The owner resolved,
  the sentence did not, and the panel needs both.

### The picture USPTO printed

`patent-drawing.ts` is pure — the number rules, the PDF reading, the page
choice, the crop and the PNG; `patent-drawing.server.ts` makes the one request
and drives the decoder; `PatentDrawing.tsx` puts it on screen. It leads on the
record sheet and on `/patent/$applicationNumber`, and it is a thumbnail on
every patent row.

**A TRADEMARK RECORD IS A NAME AND READS AS ONE; A PATENT RECORD IS A TITLE, A
NUMBER AND THREE DATES.** Nothing in that tells a reader in a second what the
invention is, which is why the front page of every published US patent carries
a figure. A hundred rows of an applicant's filings were a hundred four-line
blocks of grey text distinguishable only by reading them.

**THERE IS NO DRAWING ENDPOINT, AND THAT WAS ESTABLISHED BY PROBING.** TSDR
serves a mark's drawing as a PNG per serial with no credential; the Open Data
Portal has no equivalent — every document and image route under it answers
`403 Missing Authentication Token`, which is what an unmatched route returns,
while `{id}` and `{id}/assignment` answer `401`. Google's image host needs a
path only a scrape of its page would give, and § Out of scope forbids that.

**WHAT IS REACHABLE IS THE WHOLE PUBLISHED DOCUMENT, AS A PDF, WITH NO
CREDENTIAL** — USPTO's public search print endpoint. So a drawing appears on a
deployment whose patent key is missing entirely, and the record beside it may be
unavailable while the picture is not: two requests to two places, and the screen
never implies one from the other.

**AND IT IS AN UNUSUALLY EASY PDF, WHICH IS THE ONLY REASON THIS IS POSSIBLE.**
PDF 1.2, a classic cross-reference table, no object streams — and every page is
ONE bitonal image, `CCITTFaxDecode` with `/K -1`, which IS TIFF's Group 4
compression. So a page is found by reading the file's own object dictionaries
and turned into an image by putting about two hundred bytes of TIFF header in
front of bytes the PDF already holds. Nothing here parses PDF in general; it
reads the one shape USPTO emits and says so when it meets another. Rasterising
a PDF is not possible on the deploy target at all; decoding one Group 4 strip
is, because the strip was already an image and only its container had to change.

- **THE NUMBER IS THE PUBLISHED DOCUMENT'S, NEVER THE APPLICATION'S**, and every
  spelling rule in `printNumber` was probed because getting one wrong is silent.
  `D900000` answers 200 and `900000` answers 400 — a design grant cannot be
  found without its `D`. `D0900000` and `011000000` both 404, so padding must
  go. `US11000000B2` is a 400, so the country and kind codes must go. A 404 is
  indistinguishable downstream from a patent with no drawings, which is how a
  spelling bug would present as a fact about the register.
- **THE DRAWINGS COME FIRST, AND THAT IS A RULE RATHER THAN A HABIT.** 37 CFR
  1.77 orders a published application: drawings precede the specification. So
  the answer is usually page two and the whole question is whether page two is
  really a drawing.
- **A SIZE RULE ANSWERED THAT AND ANSWERED IT WRONG TWICE.** The first version
  compared each page's COMPRESSED LENGTH against the document's median and took
  the sparsest — line art compresses to a tenth of body text, so on an ordinary
  utility patent the separation is an order of magnitude and it costs no pixels
  at all. On **US D900,000** it returned FIG. 8: a design patent is ALL
  drawings, its ten pages ran 27–74 KB with no text population anywhere in them,
  so the median was itself a drawing and "sparsest" picked the emptiest sheet.
  FIG. 1, the perspective view a reader recognises the article from, was on page
  two the whole time. And on **US 11,000,000** the sparsest page was the
  REFERENCES CITED continuation — fourteen lines of citations on an otherwise
  empty sheet, compressing smaller than any drawing in the document.
- **SO A PAGE IS READ RATHER THAN WEIGHED, AND THE TEST IS THE ONE THING TYPE
  CANNOT DO: RUN VERTICALLY.** Measured over 47 pages of five real documents —
  a publication, a utility grant, a design grant, a plant patent and a reissue —
  the longest unbroken column of ink was **34–37px on all sixteen text pages**,
  a four-pixel band, because the bound on a text page is the height of a line of
  type and USPTO sets the type. Drawings ran to 2,395. `LINE_RATIO` states "half
  again a line of type" as a share of the SHEET, so it survives a document
  scanned at another resolution.
- **THE INK TEST IS THE FALLBACK, AND THE DOCUMENT'S OWN FRONT PAGE IS THE
  REFERENCE SPECIMEN.** Three of those 24 drawings had no long vertical stroke
  either — a plant patent's stippled illustration measured 36px, inside the text
  band. Every published US patent begins with a bibliographic front page, and it
  is a KNOWN MIXTURE of dense text and a representative figure, so it sits
  between the two populations by construction rather than by tuning: front
  3.7–5.9%, drawings 0.4–5.0%, description 6.1–7.8%. Together the two tests are
  five for five, including both cases the size rule got wrong.
- **`PHOTO_RATIO` BOUNDS THE COST WITHOUT DECODING ANYTHING.** Reading a page
  costs about 400ms, so the correction is typically two decodes — the front page
  and page two. A page more than three times the front page's compressed size is
  a HALFTONE, which line art never is: measured, it skips a plant patent's
  colour photographs (3.8x and 4.9x, over a second each) and nothing else.
- **ONE PAGE IS HELD IN MEMORY AT A TIME.** A letter sheet decodes to 8.4M bytes
  and the decoder's own intermediate is four times that, so keeping every
  candidate to save a re-decode would be tens of megabytes to spare 400ms. The
  page selection settles on is usually the last one profiled, so the re-decode is
  paid only on the ink fallback.
- **PHOTOMETRIC IS STATED, NEVER DEFAULTED.** PDF writes a 0 bit for black
  unless `BlackIs1` says otherwise; TIFF calls that `WhiteIsZero` only at
  photometric 0. Getting it wrong decodes PERFECTLY into a negative — 96% ink
  where there should be 4% — which reads as a broken image rather than an
  inverted one.
- **A DRAWING SHEET IS MOSTLY MARGIN, SO IT IS CROPPED TO ITS INK** — and the
  running head is excluded from the box, because "Patent Application
  Publication · Sheet 1 of 7 · US 2026/0244279 A1" runs edge to edge and a box
  that counts it is always the full width of the sheet. `HEADER_BAND` is 0.1
  and the FIRST NUMBER WAS MEASURED WRONG: 0.06 looked like a generous allowance
  for a line of type an inch down a letter sheet and changed nothing, because
  the head starts at y=230 of 3299, which is seven percent. Printed and read
  rather than assumed; the box went from 1872x2124 to 636x1386.
- **BOX AVERAGING RATHER THAN SAMPLING**, because the source is BITONAL:
  dropping pixels turns a one-pixel line into a dashed one and loses thin leader
  lines entirely. The grey it produces is what makes a shrunken engineering
  drawing readable at all.
- **ORIENTATION IS LEFT ALONE.** Much US drawing artwork is landscape on a
  portrait sheet and reads sideways. Rotating it would be a guess that is wrong
  on every sheet that is genuinely portrait, and Bird shows what the register
  printed.

**ABSENT IS SILENT, AND IT IS THE ONE PLACE IN PROP WHERE AN UNREACHED SOURCE
PRINTS NOTHING AT ALL.** Every other not-checked answer stands where a NUMBER
would go, and § Live sources rule 6 is about refusing to show a gap as a zero. A
drawing is not a figure: an unpublished application has no document, a chemical
patent may publish no sheet, and "the drawing could not be retrieved" repeated
down a hundred rows is noise about Bird's plumbing rather than a fact about the
register — § What a reader is never told. The record's own coverage lines still
say what was and was not retrieved.

**A HUNDRED ROWS EACH PULL A MEGABYTE, WHICH IS WHAT BOUNDS THE THUMBNAILS.**
The endpoint sends no `Accept-Ranges` and answers a `Range` request with the
full 200, so one drawing costs the entire publication — fine once, on demand,
and not a hundred times because a list rendered. `PatentDrawingThumb` requests
nothing until an `IntersectionObserver` says the row is on screen, a screen
early so the picture arrives before the reader does. Nothing fires on a search.

**NOTHING IS RESERVED FOR A PICTURE THAT IS NOT THERE, AND THAT RULE COST THREE
ATTEMPTS.** Each held space for a different reason and each is worth keeping.

The FIRST reserved a slot on every row as soon as ANY row carried a publication
number, to keep one left edge across the list — measured on a four-row mixed
list, where rendering per row gave a title indented behind artwork, one indented
behind nothing, and one flush with the panel. On a real portfolio that is a full
phone screen of white: filings come back newest first, and a recently filed
application has not published, so it has no document and can never carry a
picture. **A ragged edge looks like a layout that slipped; a column of white
looks like a feature that broke.**

The SECOND reserved it only for rows that COULD carry one and gave the space
back once a lookup came back empty. Better, and still wrong twice over: a row
below the fold has not been ASKED yet, so it held a gap indefinitely waiting for
an observer that had not reached it — and a row being fetched held one for as
long as the document took, which is a megabyte of PDF and up to the request
timeout.

So the slot appears only when there is a drawing in it. **The reflow that argued
for reserving turns out to be small**: a thumbnail is 56px and the text beside it
is taller than that in every row measured, so a picture arriving does not change
the row's HEIGHT — it indents the title — and the request starts a screen and a
half early, so it has usually landed before the row is visible at all. Measured
across the five-row mix that produced the complaint: every title at 33px while
nothing has loaded, and 33px afterwards on all but the one row that actually has
a drawing.

**THE OBSERVER STILL NEEDS SOMETHING TO OBSERVE**, which is what the one-pixel
sentinel is for — and it is ABSOLUTELY POSITIONED, which is the whole trick. An
absolutely positioned child is not a flex item, so it takes no space AND draws
no `gap`. A zero-width flex item would still have pushed the title over by the
gap width, which is this bug in miniature.

**AND IT IS CAPPED AT 60svh, because a drawing sheet is taller than a phone.**
Rendered at its own proportions one publication came to 693px on a 390px
screen, pushing the record's own facts entirely below the fold — which is
exactly what `LongText` had to fix for a goods-and-services recitation.
`object-contain` letterboxes rather than cropping: a figure Bird cannot fit
whole is one it should still show whole.

**`PatentRows.tsx` IS THE SINGLE COPY OF A PATENT LIST.** `PatentSubject` and
`BrandPatents` each carried their own, identical but for one line, and they had
drifted before the drawing was added — § One logo runner, not two, arriving at
the patent panels. The two callers still differ in exactly one thing and it is
real: a SUBJECT search returns filings from many applicants, so each row names
its own; a BRAND panel is one applicant's portfolio, so naming them per row
would print the same company a hundred times.

### Which registers a search answers from

A segmented `Patents | All | Trademarks` under the box, from `start()`.

- **IT TURNS A GUESS INTO A STATEMENT.** `readAssetIntent` reads an intention
  out of a trailing word, which works for the phrasings it knows and says
  nothing about the rest — "patents held by Apple" is deliberately left alone.
  The control removes the parsing problem for anyone willing to press it.
- **THE TYPED QUALIFIER MOVES THE CONTROL RATHER THAN BYPASSING IT**, so a
  reinterpretation the reader could only READ becomes a state they can flip
  back. Set in `start()`, which is the single place a search begins — a `?q=`
  arrival routes through it too.
- **TRADEMARKS IS THE DEFAULT, WHICH REVERSES A RULE HELD HERE.** It was
  `Both`, on the argument that a default of one register would be Bird making
  exactly the choice it refuses to make everywhere else. That argument was
  about a VERDICT — the landscape renders above entity resolution rather than
  choosing between them, and it still does — and a default is not a verdict.
  It is where a search starts, on a product whose trademark path is live with
  no credential and whose headline answer is the landscape.
  **AND IT COSTS SOMETHING WORTH KNOWING**: `wantsPatents` is false under
  `trademark`, so an unqualified search no longer runs the owner route into the
  patent register. Entity resolution still counts a candidate's filings, so the
  NUMBER is still on the screen — it is the records that wait for a tap.
- **IT IS THE SEARCH BAR'S HEIGHT, AND THE TRACK SETS THAT, NOT THE BUTTON.**
  44px buttons inside 8px of padding and a 2px border came to 54 against the
  bar's 48 — six pixels, which a pill this wide reads as more, and the control
  looked vast beside the thing it belongs to. Dropping the border and halving
  the inset gets 44 + 4 = 48 exactly, with the buttons still at 44. The pill
  still reads as inset because the track is a FILL: an outline was never what
  said "these are segments of one control".
- **NO SEGMENT CARRIES A COUNT, AND ONE USED TO.** `Trademarks` showed
  `landscape.marks.length` — the figure the landscape itself prints two panels
  down, so it reconciled exactly, which is what § Quantification asks of every
  number on a screen. It was still wrong HERE. This control chooses which
  registers to SEARCH: a number on one segment and nothing on the other two
  reads as a result rather than a choice, and it unbalances a row whose three
  labels are otherwise the same weight. **A count belongs where it is the
  answer, not on the switch that decides what to ask.**
- **The other two could never have carried one anyway**, which is the tell that
  the first should not have. `Patents` retrieves a capped page of a much larger
  set and its own panel needs a sentence to say so — "read from 100 of the
  20,431 the register records for this applicant" — which a chip cannot hold.
  And `ALL` is not a third quantity: a mark and a patent are different rights
  and Bird does not add them into one figure, the rule that keeps the US and EU
  landscapes as two panels with two counts.
- **`ALL` SITS IN THE MIDDLE, AND THE ORDER IS THE REASON.** It is the widening
  option between two narrow ones, so a reader moving off the default passes
  through it rather than reaching an end of the control. It is also named for
  the COVERAGE rather than for a count: "Both" was a number that a third
  register would have made wrong.
- **Only `Patents` runs the TITLE search.** It is the speculative channel — it
  answers a subject, and a product name appears in no title — so under `Both` it
  would buy an empty panel for a rate-limited call on most searches. `Both`
  runs the owner route, which is one natural answer from each register.
- **AND THE PANEL IS RENDERED ONLY WHEN ITS SEARCH RAN.** Gated on `patentTerm`
  it appeared under `Both` too, where the query is disabled, and printed "Not
  checked" about a request Bird had chosen not to make — this codebase's oldest
  failure in its exact original form, reading here as the patent register being
  unreachable.
- **The landscape FOLDS under `Patents`; it never disappears.** Somebody who
  typed "iPod patents" asked about patents, and a full landscape above the rows
  answers the wrong question first — measured, 4,298px against 1,814px on a
  390px screen. But the sentence naming the company rests entirely on those
  marks, so taking them off the screen would leave Bird asserting a link with
  the evidence gone. `MarkLandscape`'s `collapsed` prop wraps it in the same
  `CollapsiblePanel` the dead marks use, and THE COUNT STAYS ON THE HEADER —
  "54 marks · 18 live" is the whole verdict in the space of an eyebrow. A fold
  may move an answer, never hide one.
- **And the term is printed ONCE.** Collapsed, the disclosure header names it,
  so the panel's own eyebrow is suppressed rather than repeating it eight
  pixels below — the profile header's duplicate-name bug arriving in a new
  panel. The header row switches to `justify-end` with it gone, because
  `justify-between` with one child would push the share control to the left,
  which is the masthead's documented trap.
- **It narrows what is SHOWN, never a verdict.** Same rule the Nice-class
  filter follows: "is this name taken" is a whole-register question.

### What an article cites

`article-identifiers.ts` is pure — the citation rules and the HTML stripper;
`article-text.server.ts` makes the one request and confirms what it found;
`ArticleCitations.tsx` puts it above the names.

**THE ADDRESS NAMED THE DEFENDANT.** Pasting a Bloomberg Law story headed
"JPMorgan Chase Accused of Account Security Patent Infringement", Bird offered
`jpmorgan`, `chase`, `banking`, `law`, `accused`, `account`, `security` — every
word in the path — and the two things the piece was about were in none of them:
the plaintiff, and **US Patent No. RE47,533**. A patent citation is the most
precise thing a story can carry, and Bird had a rule against looking at it.

**SO IT READS THE PAGE, AND IT READS IT FOR IDENTIFIERS ONLY.** That narrowing
IS the safety, and it is the whole of the bargain:

- **Nothing here extracts a name.** Not a party, not a claim, not a sentence, not
  a summary. A name lifted out of prose is an assertion Bird cannot check, and
  § Language forbids exactly that kind of unchecked conclusion. A NUMBER is one
  it can check — that is the entire difference.
- **Only an explicit citation counts.** "Patent No. RE47,533", "Serial No.
  88888888". The register's own words have to be there, because an article is
  full of bare numbers — damages, case numbers, dockets, dates — and any of them
  would parse as a serial. It is the discipline § The universal input already
  applies to a typed patent number.
- **Every identifier is confirmed before it is shown.** A patent through the
  register; a serial through the index. A bad parse therefore produces NOTHING
  rather than a wrong record.
- **AND THE REGISTER NAMES THE HOLDER ON THE VERY NUMBER THE STORY CITES, WHICH
  IS THE HALF THE FIRST VERSION LEFT OUT.** It confirmed `RE47,533` by a HEAD
  against the public document endpoint — cheap, keyless, and an answer to
  "is this number real" alone. So the panel proved a citation and left a reader
  no closer to WHOSE patent it is, on a page whose entire subject is one company
  suing another: the most valuable fact was retrievable, one request away, and
  not retrieved. `lookupPatentApplication` both confirms the citation and
  returns `firstApplicantName`; `lookupSerial` does the same for a mark. **The
  article supplied the number and nothing else.** Every word beside it —
  AAA INTERNET PUBLISHING INC., and the invention's title — came out of a
  register record, so the bargain above is untouched: Bird still lifts no name
  out of prose, it puts a number to USPTO and prints what USPTO answers.
- **THE DOCUMENT ENDPOINT SURVIVES AS THE FALLBACK, and the ordering is the
  point.** It needs no credential where the register lookup does, so a
  deployment that cannot reach the patent register still confirms the number —
  with NO holder beside it rather than a degraded guess, which is § Live sources
  rule 6 in the one place a guess would be most tempting. An `absent` from the
  register is carried to it too: a number that endpoint serves is a published
  patent whatever a search field made of it.
- **`citedHolders` de-duplicates on the NORMALIZED key and keeps the first
  spelling.** A suit citing four of one plaintiff's patents gets the register's
  casing back inconsistently, and printing both would make one plaintiff look
  like two — the defect the landscape's `owners` map already paid for once.
  Invariant 5, arriving from a new direction.
- **A HOLDER IS OFFERED AS A SEARCH, NEVER RESOLVED.** Each name links to
  `/?q=`, which runs Bird's own register-derived entity resolution and ranks the
  real candidates. Deciding which company a string means was never possible from
  the string; the hand-off is what every other surface here already makes.
- **A REGISTRATION NUMBER IS MATCHED IN ORDER TO BE EXCLUDED**, which looks like
  waste and is not. Bird cannot look a mark up by one — § Markbase, verified —
  so it can never be confirmed and never reaches a screen. Matching it
  deliberately is what stops it being swept up by the serial rule and shown as a
  serial, which is a different mark or none at all.
- **`unchecked` IS NOT `unconfirmed`.** "The register says no such patent" and
  "Bird could not ask" are different facts and § Live sources rule 6 is the rule
  that they are never printed as one. A DENIED number was a bad parse and gets
  silence; an UNCHECKED one is a real citation Bird could not confirm, and the
  panel says so — staying quiet there would have the screen claim the article
  cited nothing.
- **Nothing is stored.** The page is fetched, scanned and dropped inside one
  request. What survives the call is a list of numbers a register confirmed.
- **Server-only, and not merely by convention.** A browser fetch would be
  refused by CORS on most publications, and it would put the reader's own IP and
  headers in front of the publisher — not something a search box should do on
  their behalf.
- **The stripper is deliberately crude.** Nothing downstream reads a sentence:
  the only consumers are three regular expressions looking for the register's
  words followed by digits, so tag soup and broken nesting cost nothing. A real
  parser would be a dependency bought to raise a bar that is already high enough.

**THE CITED NUMBERS LEAD THE PANEL**, above the names. The names come from the
ADDRESS and are a QUESTION — which of these is the piece about? — while a
confirmed patent number is an ANSWER, and every row opens the record.

**AND THE COMPANY LEADS THE NUMBERS**, because the company is what the story is
about. "The register records AAA INTERNET PUBLISHING INC. on the number this
page cites" is the first line of the panel; the numbers follow, each carrying
its own holder and title underneath — per row, because a page can cite two
companies' filings and one sentence cannot say which is which. The phrasing is
deliberately what the register RECORDS: Bird is not saying who sued whom, and
the piece may name parties no register does.

**AND MOST ARTICLES CITE NOTHING, so the panel is silent.** A notice on every
paste saying no register number was found is noise about Bird's plumbing on a
screen that already has an answer below it — § What a reader is never told. The
names are the fallback and they are already there.

### EUIPO, the EU register

`euipo.ts` is pure — the wire shapes, the status table, the RSQL builder;
`euipo.server.ts` makes the requests. Verified against EUIPO's published
`trademark-search 1.1.0` specification.

**An EU trade mark is ONE right covering 27 member states, not the sum of the
national registers.** A mark registered in France alone sits at INPI and never
appears here. What it does carry beyond EUTMs is Madrid: an international
registration designating the EU takes effect as an EU right and appears with
`markBasis: "INTERNATIONAL_TRADEMARK"`. That is why EUIPO is the single
highest-value non-US source — the EU-wide right and its Madrid designations in
one place, which is most of what WIPO's captcha'd database would have given.

- **TWO CREDENTIALS ON EVERY CALL, AND IT IS AN AND RATHER THAN A CHOICE.** The
  client id travels on `X-IBM-Client-Id` and a bearer token minted from the id
  AND secret travels on `Authorization`. Probed live, every header alone — and
  no header at all — answers the identical `401 "Invalid client id or secret"`,
  so the error cannot tell a deployment which half is missing. `capabilities()`
  therefore reports `euTrademarks` only when both are set.
- **BOTH TOKEN HOSTS ARE THE ONES EUIPO'S OWN DISCOVERY DOCUMENTS NAME, and
  production is a DIFFERENT HOST AND A DIFFERENT PATH.** The rule was
  `api-sandbox.` pairs with `auth-sandbox.`, so `api.` pairs with `auth.`: one
  setting rather than two chances to pair a sandbox key with a production token
  endpoint. The sandbox half is right —
  `auth-sandbox.euipo.europa.eu/.well-known/openid-configuration` names
  `/oidc/accessToken` as its `token_endpoint`, lists `client_credentials` among
  its grants and both `uid` and `trademark-search.trademarks.read` among its
  scopes, which is exactly the request Bird assembles, and that body with a
  bogus id and secret answers `401`.
  **THE PRODUCTION HALF WAS INVENTION, AND IT COST A CONFIGURED DEPLOYMENT ITS
  EU REGISTER.** `auth.euipo.europa.eu` answers `502` on EVERY path, `/` and
  its own discovery document included — EUIPO's F5 rather than anything in
  front of it: the sandbox host answers through `Server: istio-envoy`, this one
  carries no such header, and the two resolve to adjacent EUIPO addresses. An
  operator who set `EUIPO_BASE_URL` to production, exactly as `.env.example`
  told them to, therefore had a correct credential with nowhere to mint against
  and a reader told the EU register could not be reached. Production's real
  authorisation server is CAS, on the main site, at
  `euipo.europa.eu/cas-server-webapp/oidc/oidcAccessToken` — **`oidcAccessToken`,
  not `accessToken`**, so no host swap could ever have found it, which is why
  the failure was silent rather than a legible 404. Its discovery document
  names it, it lists the same grant and the same two scopes, and Bird's body
  with a bogus credential answers `401`. A base URL matching neither line still
  resolves to `undefined` rather than to a guess, `capabilities()` counts the
  endpoint as part of being configured, and `EUIPO_AUTH_URL` overrides both.
  `euipo-auth-guards.test.ts` pins it.
  The base URL defaults to SANDBOX because that subscription is approved first.
- **`totalElements` IS A TRUE TOTAL, and Bird has never had one before.**
  Markbase saturates at exactly 1000, so a US landscape can state what it
  counted and where it stopped but never the real denominator. Here "how many
  exist" and "how many were read" are both knowable, so `truncated` is a fact
  rather than an inference.
- **Status arrives as one of eighteen NAMED values**, so no numeric code table
  and none of USPTO's wording traps. Two of them are the ones to get right and
  both say "pending" while describing opposite things: `CANCELLATION_PENDING`
  is a REGISTERED mark with an action filed against it — the action may fail,
  and filing it as dead would report an enforceable right as gone — while
  `OPPOSITION_PENDING` is an application still in prosecution. An unrecognised
  value stays `unknown`: the enum is closed today and vocabularies grow.
- **THE OWNER IS USUALLY WITHHELD, AND THAT IS THE FLOW RATHER THAN THE DATA.**
  Under client credentials the caller is anonymous and EUIPO "may choose to hide
  specific parts of the trade mark information" — visible in EUIPO's own
  published example, where `applicants` carries an `office` and an `identifier`
  and no `name`. So an EU record is reliable about whether a mark exists and
  whether it is live, and unreliable about who holds it. `toEuipoRecords` keeps
  the row and counts it as `unattributed` rather than dropping it — the opposite
  of the US path, where records are retrieved BY owner so one without is
  unattributable. There is an Authorization Code flow that identifies the user;
  whether it returns more is unmeasured.
- **Nice classes arrive as INTEGERS and Bird stores them zero-padded.** `[33]`
  becomes `["033"]`, because the class filter, the landscape chips and the
  design index all compare on the padded string. Skipping the pad would split
  one class into two columns, one of which matches nothing.
- **The term is QUOTED into RSQL.** A mark can contain a space, a comma or a
  semicolon and all three are RSQL operators: unquoted, `HEY, YOU` parses as two
  alternatives rather than one phrase — the multi-word failure `matchTerm`
  already paid for once. Retrieval is still a deliberate SUPERSET of what Bird
  counts, so the pure phrase rule decides and one definition of "reads this
  name" holds across every jurisdiction.
- **An EUTM keeps ONE number from application to registration**, so no
  registration number is ever synthesised — a second identifier would give the
  dedup key two values for one right.
- **The fixture is from the SPECIFICATION, not a live capture**, and says so at
  the top of the file. § Test fixtures requires live captures precisely because
  data written to satisfy an invariant proves nothing; the vendor's own examples
  are a real step below that and a long way above invention. **This is the one
  thing still outstanding on the EU path**: replace them with a live capture the
  first time a credential can reach the API.
  **AND THE STATED BLOCKER WAS HALF WRONG, WHICH IS WHY IT IS WORTH RE-TESTING
  A FENCE RATHER THAN TRUSTING THE NOTE.** This said outbound egress to
  `api.euipo.europa.eu` is fenced from a session's sandbox. It is not: measured,
  `api.euipo.europa.eu` and `api-sandbox.euipo.europa.eu` both answer `401` on
  the trademark path and the sandbox auth host serves its discovery document in
  full. What actually blocks a live capture is the CREDENTIAL alone, which does
  live in the deployment's own store — so the capture is possible from a session
  the moment an id and secret are available to it.

**AND IT IS ON A SCREEN NOW, WHICH IT WAS NOT FOR A WHILE.** The adapter was
written, mapped, status-tabled and tested — and `searchEuipoTerm` had ZERO
callers, no hook, no panel, and `euTrademarks` was not even reported by
`getSourceStatus`. So a deployment that set both halves of the credential got
no signal of any kind that it had worked, and one that set half got the same
silence. A source Bird can reach and never asks is indistinguishable from one
it cannot reach.

- **TWO PANELS, NEVER ONE FIGURE.** `EuLandscape` sits beside the US landscape
  and the counts are never added: an EU mark and a US mark are two different
  rights, and invariant 4 links counterparts rather than merging them. A reader
  weighing a name in both jurisdictions is asking two questions and one number
  answers neither.
- **ONE ARITHMETIC, TWO VOICES.** It renders the SAME `MarkLandscape` in
  `compact` mode — `matchTerm` decides what "reads this name" means once, for
  every jurisdiction, and retrieval over-fetches on both sides so the pure rule
  decides. `RegisterVoice` changes only the three sentences that would be FALSE
  if copied across: the adjective; what answered (a third-party index whose
  search is fuzzy, versus the register itself — calling EUIPO "the index" is a
  claim about somebody else's system that is simply untrue); and what a zero
  does NOT mean. In the US that is unregistered and common-law rights. In the
  EU it is the national registers — an EU mark is one right covering 27 member
  states, so a mark registered in France alone sits at INPI and never appears.
  `US_REGISTER` is the default, so every existing caller is unchanged.
- **A TRUE DENOMINATOR, WHICH THE US PATH HAS NEVER HAD.** Markbase saturates
  at exactly 1000, so a US landscape can state what it counted and where it
  stopped but never how many exist. EUIPO answers with a real `totalElements`,
  so "the register holds 214 rows; Bird read 60" is a fact rather than an
  inference, and `truncated` is something the register itself reported.
- **A WITHHELD OWNER IS COUNTED AND SAID OUT LOUD.** Under client credentials
  most rows come back with no applicant name. They are KEPT — the mark exists
  and its status is reliable, only who holds it is missing — and the panel
  states how many, so an empty owner column cannot read as "nobody owns these".
- **`null` IS NOT-CHECKED AND NEVER AN EMPTY LANDSCAPE**, which on this panel
  is § Live sources rule 6 at its most expensive: telling somebody weighing a
  name across two jurisdictions that one of them is clear when Bird never
  asked. And it says the source was not reached WITHOUT naming a credential —
  the reader cannot set one, and § What a reader is never told keeps Bird's
  plumbing off a customer's screen.
- **THE OPERATOR SEES IT INSTEAD.** `euTrademarks` is on `SourceStatus` and on
  `check-deployment.ts`, which prints it as
  `EUIPO_CLIENT_ID + EUIPO_CLIENT_SECRET` — naming the PAIR, because probed
  live every header alone and no header at all answer the identical
  `401 "Invalid client id or secret"`. The error cannot tell a deployment which
  half is missing; that line can.

**A form body is not a JSON one.** `requestJson` gained a `URLSearchParams`
branch for the token exchange: `JSON.stringify` on one yields `{}`, a silently
empty request that a token endpoint answers by rejecting the credential — which
reads as a bad key rather than a bad body.

### Markbase, specifically

The index is Markbase — 14.2M USPTO trademark records, refreshed daily. Six
things about it are load-bearing and none is documented by the vendor; each was
established by probing the live API.

- **`total_hits` saturates at 1000 and is NOT a total.** Both `/search` and
  `/owner` report exactly 1000 for any result set at least that large: "Nike,
  Inc." reports 1000 while its own status facets sum to 6122. `isSaturated`
  marks it and `ownerRecordTotal` recovers the true figure from `by_status`.
  Never sum `by_class` for a record count — a mark in three classes appears
  three times there, which is why Nike's class facets total 7692.
- **The tier clamps the page size.** `limit` is documented up to 100; the open
  tier returns 10 rows however large a limit is sent. So the real page size is
  LEARNED from the first response — assuming the requested one makes page 1 look
  short, which reads as "no more records" and retrieves 10 of an owner's 402.
- **It intermittently answers `200 {"hits": []}` under load**, and that is
  indistinguishable from the end of a result set. Every paging loop stops on an
  empty page, so a blip on page 1 reported a real owner's portfolio as EMPTY and
  a blip on page 4 reported part of one as all of it — silently, since
  `truncated` stays false when the loop believes it read everything.
  `markbasePage` asks once more before believing an empty page; `http.server.ts`
  cannot catch this, because a 200 carrying a well-formed empty result is not a
  failure by any HTTP measure. Page 1 of class 009 came back empty once and
  returned ten rows on each of six immediate retries.
- **`x-api-key` is the header the index validates.** A bogus value there answers
  `401 {"error":"invalid API key"}`; the same value on `Authorization`,
  `api-key` or `X-Markbase-Key` is ignored and the request silently falls back
  to the open tier. A key on the wrong header therefore looks like it worked.
- **There is no lookup by REGISTRATION number.** `/trademark/{n}` resolves an
  application serial only; `registration_number`, `reg_number` and `registration`
  are all rejected as `/search` filters, and the number as free text returns zero
  hits. A record CARRIES its registration number — it just cannot be found by
  one. See § The universal input for why Bird refuses rather than guessing.
- **`POST /trademark/batch` is gated behind the Scale plan** and answers
  `{"error":"batch lookups require the Scale plan"}` below it. It takes serial
  NUMBERS, never mark text — searching by mark has no batch form at any plan, so
  a multi-mark search is one request per mark. `lookupSerials` degrades to
  individual lookups and reports which path ran and what it skipped.
- **`/clearance` returns a `risk` label and Bird drops it.** A vendor's
  three-bucket verdict on whether a mark is safe to file is a legal-risk score,
  which § Out of scope forbids. The similarity figure and the matched records
  survive, because both are things a reader can inspect.

**No register or index can be QUERIED by design code.** Markbase returns
`design_search_codes` on a record but accepts no parameter to search by one, and
`smcronin/uspto-cli` downloads a mark's drawing rather than searching by it. So
so Bird keeps its OWN index — see § The design index. USPTO's bulk catalogue
was queried directly and all eight trademark products are labelled
"(No Images)", while patents get TIFF and PDF sets, so there is no corpus for an
image model and none is used.

**A picture CAN be turned into design codes, and this was wrong here twice.**
`tmdesigncodes.uspto.gov` proxies USPTO's Design Search Code Manual with no
credential: `?query=beaver` answers `03.09.02`, and a POST of
`{category, division, subdivision}` returns a whole category. The earlier
"unreachable" conclusion came from probing parameters it does not take. Two
shapes will ruin a parser — `<em>` markup appears INSIDE the response's keys
(`"<em>03.09</em>.02"`), and a nested node's `id` is only its own two digits, so
a code must be composed from the nesting path or all thirty categories collapse
onto one. See § Reading an uploaded logo.

- **Entity resolution spans both registers.** `live-candidates.ts` merges patent
  applicants and trademark owners onto one owner key, so a company in both is
  ONE candidate. Trademark owners are found by owner name AND by mark text —
  that second search is what lets someone search a BRAND and reach the company
  behind it, which a patent-applicant facet cannot do.
- **DataForSEO holds no IP data at all.** It is not used. Register-derived
  resolution replaced it: same job, grounded in IP records rather than SEO
  signal, and it must never be used to populate a trademark, patent or owner
  record.

### Visual similarity

`design-codes.ts` is pure and rankable without a network; `findSimilarByDesign`
in `markbase.server.ts` builds the pool. Four things are load-bearing.

- **It ranks within a retrieved pool, never within the register.** With no
  design-code parameter to search on, Bird pulls marks from the subject's own
  Nice class and ranks among those. `poolSize` and `poolWithCodes` travel with
  every result and the panel prints both, because "the closest marks to yours"
  and "the closest of 120 Bird looked at" are different claims and only the
  second is true.
- **The pool is ORDERED, and that only started mattering at scale.** The search
  was `codes && wanted limit 200` with no ordering, so Postgres returned
  whichever 200 rows it reached first. At 961 indexed marks the cap rarely
  bound; at 686,197 it binds hard — one upload matched **8,865** marks and Bird
  ranked an arbitrary 2% of them, so the best candidates were usually never
  retrieved. It also returns the TRUE total, because the screen reported "200
  marks that share a design element" when 200 was the cap.
- **The ordering is IDF-weighted Jaccard, not a count of shared codes.**
  Counting them rewards a mark for carrying a LOT of codes. USPTO put exactly
  three on 7-Eleven's striped trapezoid — `260728`, `261701`, `261706` — and a
  correct reading of a logo copying it matches all three: a perfect
  proportional match. It lost to marks carrying sixteen codes that intersected
  five of the wanted set by accident and did not make the top 200 of 127,176.
  Weighted by rarity and divided by the union it ranks **15th**. It deliberately
  mirrors `designSimilarity`, which already divides by the combined size —
  retrieval and ranking disagreeing on what "similar" means meant retrieval
  handed the ranker a pool the ranker would then reject, and nothing downstream
  can rank a mark that was never retrieved.
- **`create temp table` inside a `stable` function raises `0A000` and fails
  every call.** The first version of `prop_match_design_codes` did exactly that.
  Use CTEs.
- **Rarity is measured from the INDEX, not from a captured sample.** The shipped
  prior was taken over 1,947 classified marks and records `270102` — stylised
  lettering — as appearing ONCE, so the ranking treated it as near-unique
  evidence and put every styled-characters mark on top: a red numeral in a
  square came back beside fish logos, paw prints and a letter A. In the index
  that code is on 1,518 of 686,197 marks and its category on 77,720.
  `prop_refresh_design_code_frequency` counts both from the index — the
  population actually being searched, 350x the sample — and
  `prop_match_design_codes` returns the counts for the codes in play.
  `design-code-frequency.ts` stays as the fallback for an uncounted deployment.
- **Rarity comes from a MEASURED sample, not from the query's own pool.**
  `design-code-frequency.ts` is generated by `scripts/capture-design-frequency.ts`
  from 11,407 marks across all 45 classes. It exists because category 26 — the
  geometric borders drawn around artwork — sits on **65% of design-classified
  marks**, and every one of the twelve commonest codes is decorative. A pool of
  ~30 classified rows cannot see that: at n=30 every code looks rare, so a
  shared border outranked a shared animal and a lion mark came back beside a
  raspberry. The prior and the pool are POOLED (counts add, totals add) — no
  tuned coefficient, and with no prior it reduces to pool-only behaviour.
  Re-capture rather than hand-edit; `design-codes.test.ts` asserts the 26-share
  so a bad re-capture fails loudly.
- **Section rarity is multiplied by CATEGORY rarity.** Any one border code is
  individually uncommon — there are dozens — so section-only rarity still ranks
  it as informative. Its category is not uncommon, and that is the signal. This
  is what avoids hardcoding which categories are decorative, which Bird could
  not honestly ship: USPTO publishes the category names only through an
  application with no reachable data endpoint.
- **Drawings are served from USPTO, not copied.** `tsdr.uspto.gov/img/{serial}/large`
  returns a mark's drawing with NO credential, where the documented
  `tsdrapi.uspto.gov/ts/cd/rawImage/{serial}` 401s without a TSDR key.

- **USPTO's four-sided divisions are one figure under four names.** 26.07
  diamonds, 26.09 squares, 26.11 rectangles and 26.13 quadrilaterals form a
  GRID — the same section numbers meaning the same things in each, so only the
  division says which shape an examiner picked. USPTO classified 7-Eleven's
  tapered striped panel `26.07.28`, "Diamond shapes (miscellaneous overall
  shape)"; any honest reading of that panel says quadrilateral and lands in
  26.13. Two adjacent cells describing one figure, and an exact-section search
  can never cross between them: measured, a correct quadrilateral reading
  retrieved NONE of 7-Eleven's marks out of 88,167. `expandShapeFamily` widens
  across the family and REPLACES the shape's other sections rather than adding
  to them — a plain shape word is evidence the mark has that outline and
  nothing more, and carrying all thirteen quadrilateral sections diluted the
  query enough to lose the target again. `design-codes.test.ts` verifies the
  grid against USPTO's captured names, so a taxonomy revision fails loudly.

**THE EIGHT-IMAGE TEST SET, AND THE NUMBER IT PRODUCES.** Eight real logos —
five knock-offs beside the marks they copy, three genuine famous logos as
controls — run through the whole image→code→index pipeline. Rank of the target
owner in the returned pool, under both classification paths:

| upload                  | target     | word lookup | classified |
| ----------------------- | ---------- | ----------- | ---------- |
| SUPER FUELS beaver      | Buc-ee's   | 5           | **1**      |
| 7-ELEVEN (genuine)      | 7-Eleven   | not in 500  | **4**      |
| red apple + white cross | Apple Inc. | 146         | **9**      |
| SUPER 7                 | 7-Eleven   | not in 500  | **17**     |
| STARPREYA COFFEE        | Starbucks  | not in 500  | **27**     |
| GUCCI (genuine)         | Gucci      | not in 500  | 865        |
| SARDARBUKSH COFFEE      | Starbucks  | not in 500  | 1,636      |
| MINI (genuine)          | BMW        | not in 500  | 55,532     |

**Two of eight became five of eight**, on the same index with the same ranking —
only the classification step changed. See § Reading an uploaded logo step 2 for
why the model is now allowed to choose a code.

**The three that still fail say what the ceiling is.** Gucci's interlocking GG
is `26.01.11`, letters comprising a circle; MINI's badge is a shaded circle with
wings. Their entire registered description is geometry tens of thousands of
marks share, and no ranking separates them. SARDARBUKSH fails for a better
reason: it is a bearded MAN, division 02.01, while Starbucks' siren is a WOMAN,
division 02.03. The register is describing two different subjects, correctly.

**The scorer was tested and deliberately left alone.** IDF-weighted Jaccard,
share (`hit/own`), evidence (`hit²/own`) and cosine were each measured across
all eight. Jaccard wins at five; share fixes Gucci to 232 and breaks Buc-ee's to
2,620 and Starpreya to 1,495. Do not change it without running all eight.

**Design codes identify a logo when it has a nameable SUBJECT or a distinctive
CARRIER.** Classifying directly reaches the carrier — squares, seals, concentric
circles — which a word search of the manual never did. What stays beyond them is
the purely geometric and the purely lettering mark. Extend the test set and
change the CHANNEL; do not tune the ranking.

**THE FIGURES ABOVE ARE AN UPPER BOUND, and the reason is worth keeping.** The
classified column was produced by selecting codes by hand against the taxonomy,
standing in for the model, in a session that had already looked up several
targets' real codes. MINI was the one uncontaminated case and it failed. The
live number is somewhere below five and above two; re-run the set against the
deployed classifier to replace this with a measured one.

**WHERE THIS CHANNEL ENDS, measured rather than assumed.** After all of the
above, a logo copying 7-Eleven's trapezoid still does not retrieve it from an
unfiltered search, and the reason is not a bug. Its three codes are `260728`
plus straight bands (**72,947** marks) and diagonal bands (**19,521**). What
the register records about that mark is "a four-sided panel with stripes", and
168,680 indexed marks answer to the same description — about 850 of them match
the query better on the codes alone. Narrowed to its Nice class the same search
ranks it **14th of 856**, which is the shape of the honest answer: design codes
carry a NARROWED search and cannot carry an unfiltered one over 686k marks.
They do not encode proportion, colour or silhouette, and those are what make
the copy recognisable. Closing that gap needs a visual index — embeddings over
the drawings — not a better code query. Do not tune the code ranking further
for this case; it has been tried, and each tuning that fixed it broke the
general behaviour.

Verified against six live marks: a woman photo → a woman in a boat (`02.03.07`
exactly), an eagle → a rooster then three other animals, a tree → a tree
(`05.01.02`). The residue is honest and stated: a shared _lettering_ code can
still tie a shared subject code, because frequency measures commonness and not
semantic depth. Both are shown with their codes so a reader can weigh them.

### Reading an uploaded logo

Drag a logo in, get registered marks classified under the same design elements.
Four steps, and each is shown to the reader.

**AN IMAGE IS NOT ALWAYS A LOGO, and the funnel forks on that.** The commonest
thing people paste is a SCREENSHOT. Dropped a TechCrunch article headed "Meta
brings Pocket, an app that lets you vibe-code and share games", Bird hunted for
design codes in a page of body text and reported that USPTO's manual had no code
for what it saw — true, and an answer to a question nobody asked. The question
the picture actually raises is written in it: does Meta hold a US mark reading
POCKET? So `LogoReading.kind` decides the path — a `mark` goes to the design
index, anything else goes to the register BY NAME through `mark-holders.ts`.
Checked before the figurative test, because a screenshot is full of pictures and
would otherwise spend a design search on the layout of a web page.

**Two rules about names, and the line between them is the whole thing.** READ,
always: a name written in the picture is data, and transcribing "Meta" and
"Pocket" off a screen is OCR. INFER, never: a model that RECOGNISES a logo
answers "the Buc-ee's beaver", which has Bird searching for a conclusion it
already assumed. Transcribe what is written; never supply what is not.

**The heading and any visible URL are transcribed too, and the URL is READ,
NEVER FETCHED.** Both come free in the same call. A legible address names a
company through the same deterministic rule the search box uses for a typed one
(`techcrunch.com` → `techcrunch`), which is one more candidate owner at no cost.
It is a FALLBACK only, and the ordering is the point: a name written in the page
beats a domain in the address bar, because the domain names the PUBLISHER and
the article is about somebody else. The page behind it is still not retrieved
HERE, and now for a narrower reason than "scraping is forbidden": a URL read off
a SCREENSHOT is a guess at a string — OCR can drop a character and there is no
address bar to check it against — so Bird would be fetching a page nobody
actually handed it. A URL somebody PASTED is a different thing, and § What an
article cites reads that one. Reverse image search was considered and rejected: a
screenshot is a novel composite that no index holds, so it would usually miss,
and the only real developer API is paid.

**The owner answer is THREE-STATE, never a boolean.** A screenshot says "Meta";
the register holds "Meta Platforms, Inc." and also "Meta Materials Inc.". Both
begin with the word, one is the company the article meant, and nothing in the
name decides it. A boolean has to guess, and the wrong guess is the worst thing
this could print: a confident "yes, they hold it" naming an unrelated business.
So `matchOwner` returns `exact` / `possible` / `none`, a `possible` names the
owners in question, and the reader resolves it — the same rule entity resolution
already follows. Verified live: ten marks read POCKET and none is Meta's.

**And the resolution is HANDED OVER rather than guessed.** Every recorded owner
links to `/?q=<name>`, which runs Bird's own register-derived entity resolution
and ranks the real candidates. Deciding which company a string means was never
possible from the string; offering the register's answer is. That is what `?q=`
on the home route is for, and it makes any search shareable as a side effect.

**The drop runs the search.** There is no confirm step: someone who drops a logo
on a panel headed "check this logo against the register" has said what they
want. The disclosure naming the vendors moves to the TOP of the panel rather
than disappearing — it is the first thing rendered, because the act that
transmits is now the drop itself. The remaining button re-runs against a
narrower set of Nice classes.

1. **A vision model describes the picture in plain English.** `logo-vision.ts`
   holds the schema and the prompt; the model's entire output is words —
   "a beaver", "a baseball cap".
2. **The model CLASSIFIES the picture against USPTO's own manual.**
   `design-classify.ts` sends the captured taxonomy with the image and asks
   which sections an examiner would assign; `selectCodes` then DROPS anything
   absent from `design-code-names.ts`.

   **THIS REVERSED A RULE HELD IN CAPITALS — "the model never emits a code" —
   and the reversal is measured, not preferred.** The old arrangement went
   picture → plain words → full-text search of the manual → codes, on the
   argument that a model producing a code would be inventing register
   vocabulary. Three things overturned it:

   - **The detour produced wrong codes anyway.** `?query=numeral` answers led by
     `27.01.02`, "Letters or numerals forming representations of ANIMALS",
     because every entry in category 27 contains the word. That was the first
     code Bird derived for a convenience-store logo. The rule prevented one KIND
     of wrong code and quietly permitted another.
   - **Selection is not invention, and the check is structural.** Bird already
     ships USPTO's complete manual. The model chooses from it and `selectCodes`
     verifies every answer back against it, so a code Bird never captured cannot
     reach a search however confidently it was produced. The prompt asks; the
     validator enforces.
   - **USPTO does exactly this.** Its **Class ACT** tool assigns international
     classes, design search codes and pseudo marks to filings automatically —
     67,000 filings processed, "5 months into 5 seconds" — and those assignments
     go on the record Bird reads back. Its April 2026 AI image search exists for
     the same reason Bird's code search struggles: visually similar marks are
     hard to find by classification code alone.

   **Measured over the eight-image set: two of eight became five of eight**, and
   the case this was built for — a 7-Eleven knock-off — went from nowhere in 500
   to rank 17. Uploading 7-Eleven's own logo went from nowhere to rank 4.

   The safeguard that made the old rule attractive is untouched: every code is
   shown with USPTO's own name, so a reader who thinks the beaver is a groundhog
   can see exactly where it went wrong.

   **The word lookup stays as the FALLBACK, not as history.** It needs no vendor,
   so a deployment whose vision chain is down still classifies — degraded, and
   visibly so, rather than reporting a mark with no design codes. Everything
   below still governs that path.

   **The manual is a CONTROLLED VOCABULARY, and a plain word can miss it.** The
   response carries both `dsc` (the curated code matches) and `highlight`
   (full-text hits, including scope notes). `?query=numeral` answers `dsc` with
   twenty entries led by `27.01.02`; `?query=number seven` answers `dsc` with
   **zero** and puts the relevant code sixth in `highlight`, behind five
   seven-pointed STARS. So a model that says "number seven" gets nothing, and
   the screen reports "no code in USPTO's manual" for the most distinctive thing
   in the mark — which is how a 7-Eleven knock-off came back ranked only on its
   border. `highlight` is not a safe fallback for an empty `dsc`: it is what
   ranks the stars. The prompt asks for the manual's own words instead. One asked
   for `03.09.02` directly would be inventing register vocabulary, and a
   confidently wrong code is indistinguishable from a right one until someone
   checks. The prompt also forbids naming the brand: a model that recognises a
   logo answers "the Buc-ee's beaver", which has Bird searching for a conclusion
   it already assumed and fails for exactly the unknown marks this exists to
   find.

   **THE MANUAL'S ORDER IS NOT RELEVANCE, and Bird used to keep the first three
   hits.** It is a full-text search: `?query=bands` answers `26.17.08,
20.01.25, 17.01.25, 02.01.24, 26.17.09, 26.17.06, 26.17.05, 26.17.01, …` —
   a rubber band, a WATCH band and a marching band UNIFORM ahead of the
   horizontal, diagonal and straight band codes. Keeping three kept the rubber
   band and discarded `26.17.01` and `26.17.06`, which are two of the three
   codes USPTO put on 7-Eleven's striped trapezoid. `rankHits` scores every hit
   before any is dropped, and it takes ALL the terms at once on purpose:
   nothing inside the word "bands" can tell a rubber band from the band across
   a striped sign — only whether the rest of the picture agrees.

   **A COMPOUND SECTION DESCRIBES TWO THINGS AND NEEDS BOTH.** `26.01.08` is
   "Letters, numerals or punctuation forming or bordering the perimeter of a
   CIRCLE"; `27.01.02` is "Letters or numerals forming representations of
   ANIMALS". Every entry in category 27 contains the word "numerals", so all
   twenty match `?query=numeral` and the animal ones come back first — which is
   how a convenience-store logo was classified under small mammals, and those
   were literally its first two codes. `ELEMENT_FAMILIES` keeps a compound only
   when the reading reported both halves. The honest consequence is that a term
   can resolve to NOTHING: a plain numeral against a picture with no circle and
   no animal reaches no code at all, which is correct — none of 7-Eleven's own
   62 indexed marks carries a numeral code for the 7 in its name either.

   **The prompt asks for the panel and the bands by name.** A striped four-sided
   panel with a character on it IS catalogued by its panel and its stripes, and
   a reading that treats those as decoration cannot match one. It also states
   the two words USPTO's manual will not answer: "trapezoid" returns nothing at
   all, and "stripes" returns nothing in `dsc`.

3. **Bird's design index returns candidates** — see § The design index.
4. **The model looks at both drawings.** Shared codes FIND candidates; a code
   only says two marks were each catalogued under "small mammals", which is not
   the claim "these look alike". The side-by-side is what separates a beaver
   resembling a beaver from a beaver filed near one, and it is what makes the
   ranking match what a person expects.

#### What a result row shows

- **THE UPLOAD IS SHOWN ONCE, NOT ONCE PER ROW.** Every row opened with a
  thumbnail of the image the reader had just dropped, then "vs", then the
  register drawing — the same picture in all thirty-six rows, spending about
  90px of each one restating the only thing on the screen nobody could have
  forgotten. It sits in a STICKY subject bar above the list, which is what makes
  removing it from the rows an improvement rather than a loss: somebody
  comparing thirty-six drawings against their own logo needs it in view.
- **The width that buys goes to the TEXT.** "Mdmaio Incorp Educacional L…" and
  "8565…" are what the old row could fit. The owner is how a reader decides
  whether a hit matters and the serial is the handle for everything downstream;
  neither survives clipping. Mark, owner, status and serial each take a line,
  and the owner wraps to two rather than truncating.
- **A SHARED DESIGN CODE IS NOT A STATUS.** The codes were drawn in the status
  GREEN — `border-positive/45 bg-positive/8 text-positive-foreground`, the colour
  that means registered on every other screen — so a dead mark could show four
  green chips and read as live at a glance. `DesignMatches` had the same defect
  in its own copy, with the status YELLOW for the second tier. Both take the
  accent ink now, separated by border weight, and the only hue left in a row is
  the dot beside the mark's own register status. § Design's rule: a colour here
  encodes a register fact or nothing.
- **The RANK is the thing the rows could not say.** They are ordered by
  IDF-weighted Jaccard and showed nothing about it, so row thirty looked exactly
  as considered as row one. It is a position and deliberately NOT a percentage:
  the ordering is over the indexed pool rather than the register, and a figure
  would read as a similarity score Bird has not earned.

**It reports a finding, never a verdict.** It shows both drawings, what they
share, and the codes an examiner assigned. It never says a mark is too close to
file, that anyone would be confused, or that anything infringes — a multi-factor
legal test on evidence Bird does not hold. § Out of scope still governs.

**The credential is capability, not permission.** This is the only place in Bird
that transmits something a user supplied rather than retrieving a public record,
and an uploaded logo may be an unreleased brand. Consent is a step in the UI.

**PROP NEVER NAMES THE COMPANIES IT IS BUILT ON, ANYWHERE A READER CAN SEE.**
This reverses a rule that stood here in capitals: the consent step used to name
the vendors, read live off `SourceStatus.visionProviders` so the sentence could
never go stale, on the argument that a notice naming the wrong company is worse
than a vague one. That is a good instinct pointed at the wrong target — which
company processes the image changes nothing about the decision a reader is
making, and the identity is not Bird's to publish.

What SURVIVES is every fact the consent actually rests on: the image LEAVES
Bird, it goes to a third party, it is not stored, and artwork that cannot be
shared outside should not be dropped here. Registers are exempt and always will
be — USPTO and TSDR are named for the same reason a citation is, and Bird's
whole promise is that a number traces back to a record.

- **The boundary is STRUCTURAL, not editorial.** `SourceStatus` has no field for
  a vendor label, so no screen can print one and reintroducing it means adding
  a field back.
- **AND THE TYPES WRITTEN AFTERWARDS DID NOT INHERIT THE LESSON.** Both
  `ArticleSubject` and `PortfolioReading` grew a `model` field, set from
  whichever vendor answered, and both reached a customer's screen: "Ordered by
  gpt-5-nano, from the words in the address only" under an article, and "Written
  by …" under a portfolio reading. `vendor-anonymity.test.ts` scans SOURCE, and
  the name arrived as DATA at runtime, so it saw nothing. The guard now checks
  the SHAPE as well — no client-reachable type may carry a `model`, `vendor`,
  `provider` or `engine` field — and that check takes NO exemptions, because the
  prompt files it would otherwise have skipped are the very files those two
  types are declared in. Text is one rule; shape is another.
- **THE MACHINERY IS AS PRIVATE AS THE VENDOR.** A reader does not need to be
  told that a judgement came from a model, and telling them describes Bird's
  plumbing rather than their search — § What a reader is never told, arriving at
  the one thing that rule had not covered. "A model reads the records on this
  page" is now "Bird reads the records on this page": the honesty the sentence
  carried is untouched, because what it has to establish is that the
  observations are DERIVED rather than stated by the register, and Bird is who
  derived them. `AI`, `LLM`, `machine learning`, `neural` and a bare "a model"
  are all guarded alongside the vendor names.
- **A PROMPT IS EXEMPT, BECAUSE IT IS WRITTEN TO THE MACHINERY.** "You must not
  guess it", "use the words exactly as supplied" — that text addresses a model
  by necessity and no reader ever meets it. So is USPTO's own captured
  vocabulary, which catalogues "atomic or molecular models". The labels live in `*.server.ts` and nothing client-reachable
  imports the module that holds them. `vendor-anonymity.test.ts` checks rendered
  strings — literals and JSX text — and leaves type names and import paths
  alone: `toGeminiSchema` says which dialect it transforms into, and no reader
  ever meets it.
- **A FAILURE IS REPORTED BY POSITION.** `askVision` used to return "OpenAI
  answered 401 and Google answered 403"; it returns "the first provider answered
  401" now. The ordinal carries the same diagnostic weight — how many were asked
  and how each one failed — and dropping the names must never turn a stated
  failure into a silent one. The operator's LOG line keeps the label, because
  which key is wrong is the whole question an operator has.

### Which model reads the logo

Reading an image is the only metered call in Bird, so its price decides whether
the logo search can be offered at all. `vision.ts` (pure) holds the vendor
order and the schema dialects; `vision.server.ts` makes the requests.

- **The order is never stated on screen.** See the rule above: it is a cost
  decision Bird keeps to itself, and a failure names a position rather than a
  company.
- **Cheapest first, and the order is the point.** Default `openai` then
  `google` — gpt-5-nano at $0.05/1M input against Gemini 2.5 Flash-Lite at
  $0.10/1M, both verified against the live endpoints. Anthropic is implemented
  and deliberately NOT in the default order: the capability stays available
  without being paid for. `PROP_VISION_ORDER` overrides, and an unrecognised
  value falls back to the default rather than to an empty chain — an empty one
  would switch the search off and present as "the model could not read this
  image".
- **The fallback is not a retry.** Asking the next vendor is a different request
  to a different company, made only when the first produced no usable answer.
  Each vendor is asked once, ever, for a given call. The metered-POST rule still
  forbids repeating a call to the SAME vendor, which is why the Anthropic SDK is
  constructed with `maxRetries: 0` — its default bills three times per upload.
- **Every vendor is asked the SAME question.** Only the dialect differs, and the
  differences are pure transforms with tests:
  - Gemini's `responseSchema` rejects `additionalProperties`, has no union
    types (`["string","null"]` is `nullable: true`), and spells types in upper
    case. `toGeminiSchema` handles all three at every depth — a nested
    `additionalProperties` fails the request exactly as a top-level one does.
  - OpenAI's `strict: true` requires EVERY property in `required`, which Bird's
    schema breaks by marking `note` optional. `toOpenAiStrictSchema` promotes
    them and makes the promoted ones nullable, so the meaning is unchanged.
- **The registered drawing is fetched and inlined, not passed as a URL.** OpenAI
  will retrieve a remote image and Gemini will not, so a link would mean the two
  models were asked measurably different questions — and a fallback that changes
  the question is not a fallback.
- **Keys stay in `credentials.server.ts`,** like every other secret.
  `vision.server.ts` asks for assembled headers and never reads a key. Each
  vendor's key is accepted under the spellings people actually use
  (`GEMINI_API_KEY` / `GOOGLE_API_KEY` / `GOOGLE_GENERATIVE_AI_API_KEY`),
  because a key set under a name Bird does not read looks exactly like no key at
  all.
- **The token cap covers REASONING, and the reasoning is spent first.**
  gpt-5-nano is a reasoning model: run the budget out and the call returns
  `200`, is billed, and carries EMPTY content with `finish_reason: "length"`.
  That is the failure that looks like success, and downstream it was
  indistinguishable from "the model looked at the logo and saw nothing" — which
  is a finding Bird must never invent. Two things guard it: `openAiModelFields`
  sends `reasoning_effort: "minimal"` to the GPT-5 family ONLY, since an
  unrecognised field is a 400 rather than an ignored one and a deployment may
  pin another model; and the caller asks for far more room than the answer needs
  (`READING_TOKENS`), which costs nothing unused. Gemini's `finishReason` is
  checked the same way — a cut-off answer and a safety refusal both arrive as a
  200 with no text.
- **A failure NAMES ITSELF, and only in words this code composed.** `askVision`
  returns `attempts`: one phrase per vendor, vendor label plus HTTP status or a
  fixed sentence. `describeUnreadable` turns those into the line on screen, and
  it separates the two refusals that spend NOTHING (`unsupported-type`,
  `too-large` — the reader's to fix, never transmitted) from `no-vendor` (the
  deployment has no key) and `vendor-failed` (an outage). All four used to read
  as one sentence blaming the picture, and four rounds of investigation went
  into a question the server already knew the answer to. The `VendorRefusal`
  type is the guard: anything else that throws is reported as "could not be
  reached", because a raw error here can carry request context and the request
  context is a user's image.
- **Nothing logs a request body.** An error from any of these APIs can carry
  request context, and that context includes a user's image; only the message
  is ever printed.

### Portfolio reading

`portfolio-reading.ts` is pure — the digest, the schema, the prompt;
`portfolio-reading.server.ts` makes the one metered call, through `askVision`
with no image so there is a single place a vendor is ever asked anything.

**IT PRODUCES WORDS, NOT A SCORE, and the history is the argument.** This was a
0–100 figure with bands. It was built, shipped, and removed, because the number
had no referent — see § Out of scope for the full account. What a model actually
adds over a formula is READING: given forty mark texts, filing years and status
codes it can say a portfolio splits into two families, that one of them has
nothing registered, that filing stopped three years ago. Each of those is
checkable against the records on the same page; a number nobody defined is not.

- **The model is given the RECORDS and never the name.** `buildDigest` omits the
  entity and the owners on purpose. Handed "Nike" a model writes about Nike from
  memory, traceable to nothing on the page. Same rule as the logo prompt
  forbidding brand names, and the same reason: a model that recognises the
  subject stops reading the evidence.
- **Every observation carries the figures it rests on**, and one without
  `evidence` is DROPPED rather than shown bare. The evidence is printed under
  each sentence, not implied — this is the one panel whose claims a reader has
  to check for themselves.
- **A headline with no observations is REFUSED**, not rendered. That shape — an
  assertion with nothing behind it — is exactly what the score was.
- **`gaps` says what the records do not contain**, phrased as observation. Never
  a recommendation: what to file is a decision on evidence Bird does not hold,
  and the prompt forbids it by name.
- **`limits` is never empty.** `FALLBACK_LIMIT` fills it when a model returns
  none, because the caveat is what keeps a partial-coverage reading from reading
  as a complete one. `gaps` MAY be empty — "nothing missing" is a real answer,
  "no caveats" is not.
- **Asked for, never automatic.** It sits last on the overview, after the
  coverage notes that say what the records are and are not. It also spends a
  metered call.

Valuation, legal risk, registrability and any score remain out of scope, and the
prompt forbids all of them by name.

### The register spine

`prop_marks` in Supabase: **one row per US serial number**, from the same bulk
ingest, with the service-role key. `0011_prop_marks.sql` is the schema and
carries the reasoning per column.

**It exists because the design index answered one question and Bird asks
several.** That table keeps the ~20% of the register carrying design codes,
which is correct for "which marks look like this" and wrong for every other
question — most of all the one the landscape asks. "How many US marks read this
term?" cannot be answered from a fifth of the register, and until now it was not
being answered from the register at all: it walked a third-party fuzzy search
whose `total_hits` saturates at exactly 1000, so Bird could state what it counted
and where it stopped but never a true total.

Three things it unblocks, in order of how much they matter:

- **An EXACT term count.** `matchTerm` is a phrase rule over whole words and has
  always run in TypeScript over whatever retrieval handed it. The candidate set
  is now the whole register. `mark_squashed` is a GENERATED column holding the
  mark's letters and digits with everything else removed — `BUC-EE'S` becomes
  `bucees` — with a `pg_trgm` GIN index over it, so an unanchored
  `LIKE '%needle%'` is an index lookup rather than a scan of twelve million
  rows. That predicate is a deliberate SUPERSET of `matchTerm`: it also matches
  mid-word, and the pure module rejects those. Retrieval over-fetches, the rule
  decides — the same division the design search already uses.
- **The descriptiveness signal.** `supplemental_register`, `section_2f` and the
  three flags beside them are USPTO recording that a mark was found merely
  descriptive. A mark sits on the Supplemental Register BECAUSE it was refused
  the Principal one. Bird counts those; it never decides that a term is
  descriptive, which § Out of scope forbids outright.
- **Quota.** Owner search, mark search and serial lookup stop being metered.

**A row here is a CACHE, and it is the first thing in Bird that ever was.**
Everything else the product displays was retrieved from a register during that
request. `source_edition` and `retrieved_at` are on every row so a screen can
date the claim and offer a live re-check; § Live sources rule 4 has been waiting
for exactly this.

**It does not replace `prop_design_index` yet.** Both are written on the same
pass, deliberately: the logo search is the one flow where retrieval decides
whether an answer is possible at all, and pointing it at an unpopulated table
would surface as "nothing resembles your logo" — a confident finding from a
search that never ran. Cutover is its own change, after the spine is populated
and verified.

**A read path must state its denominator before it states a count.**
`prop_marks_coverage()` returns the row count, the editions present and the
OLDEST `retrieved_at` — oldest, because a copy is only as current as its
stalest part, the same rule the design index follows per class. An empty
`prop_marks` means "not checked", never "not registered".

#### Owners and statements

`prop_mark_owners` and `prop_mark_statements`, from the SAME records. USPTO's
DTD settles what a probe was going to have to: `<case-file-owners>` and
`<case-file-statements>` are CHILDREN of the case file, not separate products —
they are inside the very record the ingest already streams and splits on. The
expensive thing in this pipeline is the run, and it is the same run whether it
extracts one nested element or three, so landing these separately would have
paid a 60 GB cost three times for data that was in hand on the first.

- **OWNERSHIP IS A CHAIN, NOT A FIELD.** `party_type` walks it: 10 is the
  original applicant, 11–19 new owners before publication, 20 the owner at
  publication, 21–29 after it, 30 the original registrant, 40+ after
  registration. So the CURRENT owner is the highest party type on a serial —
  a `distinct on`, not a filter — and `prop_mark_current_owners` is the one
  place that definition lives. Every link is kept rather than only the last,
  because invariant 3 says deduplication never discards provenance, and because
  an assignment count and an ownership conflict are derived from the chain
  rather than asserted.
- **A DISCLAIMER IS THE MOST DECISION-RELEVANT FACT THE REGISTER HOLDS ABOUT A
  TERM.** `type_code` is six positions where the first TWO are the category, and
  the index is on `left(type_code, 2)` because every query asks about the
  category and never about positions 3–6.
- **USPTO'S OWN DTD DOES NOT DESCRIBE THE ANNUAL FILE'S VOCABULARY, and this
  cost a run to find out.** The daily-XML documentation defines the disclaimers
  as `D0` (free text) and `D1` (predetermined text). Measured over partition 45:
  155,000 marks, 361,000 statements, **not one `D0` and not one `D1`**. The
  categories that are there are `GS` 186,729 · `PM` 45,151 · **`DS` 41,651** ·
  `CC` 38,680 · `DM` 37,202 · `TR` 6,828 · `B0` 1,268 · `TF` 919 · `AF` 895 ·
  `A0` 811 · `TL` 548 · `CS` 266 · `CU` 33 · `OR` 19 — summing to 361,000
  exactly, so every element was categorised and none was a documented
  disclaimer. `DS` and `TL` appear in no USPTO document found so far.
  Storing `D0,D1` therefore captured NOTHING, and the run reported "0
  disclaiming (0.0%)" — a figure that reads as a fact about the register and was
  a fact about the filter.
- **So the survey carries the TEXT, and the validator warns rather than
  refuses.** A code alone could only raise the question of what `DS` is; a
  sample of the wording answers it. And a whitelist built from the documentation
  would have REJECTED `STATEMENTS=DS` — trusting the docs over the data, and
  refusing the one setting needed to capture the thing. `resolveStatements` now
  enforces the SHAPE (exactly two alphanumerics, which "banana" fails) and
  accepts a well-formed unknown with a note.
- **A STATEMENT'S TEXT IS SPLIT ACROSS REPEATING ELEMENTS.** `<text>` is a
  40-position field occurring "zero or more times" — the overflow of a
  fixed-width record — so one disclaimer arrives as several elements that must
  be joined. Taking the first truncates the sentence mid-word, and a
  half-quoted disclaimer is worse than none: it reads as the register having
  said less than it did.
- **Which categories are stored is a RUNTIME choice.** `STATEMENTS` defaults to
  `D0,D1,TF`, a thin slice. `STATEMENTS=all` also takes goods-and-services,
  which is the bulk by volume and whose only consumer is an SEO corpus that does
  not exist yet — worth capturing in the same pass if that path is chosen and
  dead weight if it is not, and only the operator knows which. An unrecognised
  value falls back to the default rather than to an empty list, because an empty
  list means "every category" and a typo must not multiply the run's output.
- **`prop_mark_extras_coverage()` counts `disclaiming_marks` directly**, because
  that is the figure a landscape sentence rests on and it should not be derived
  on a screen.

Bird never decides that a term is descriptive — § Out of scope forbids it. It
counts how often the register already said so.

### The design index

`prop_design_index` in Supabase: one row per mark, codes in a `text[]` with a
GIN index, so `codes && array['030902']` is a millisecond lookup. Populated by
`scripts/ingest-uspto-bulk.ts` from USPTO's own bulk data, with the service-role
key — see § Where the rows come from.

It exists because **no public source can be QUERIED by design code** — the one
question a logo search most needs to ask. Without it Bird retrieved a pool by
class and hoped the answer was inside; tested honestly, a 200-mark class pool
contained no beaver at all.

- **Public rows, readable by anon and authenticated; writable by nobody.** These
  are register facts, so a visitor can check a logo before signing up. There is
  deliberately NO write policy: a signed-in user who could insert here could put
  anything into what the product presents as the register. Ingestion runs with
  the service role, which bypasses RLS.
- **Coverage travels with every answer.** The index is always partial.
  `prop_design_index_coverage` is what lets a screen say "3,412 marks indexed in
  class 035" instead of implying it searched the register. An empty result means
  "not in the indexed set", never "not registered" — the not-checked rule, and
  it matters most here, because a confident empty answer to "is my logo too
  close to something?" is the most damaging thing this product could say.
- **An empty class filter must mean NO filter, never a filter on nothing.**
  `parseNiceClasses` is the one parser and it drops empty parts BEFORE padding,
  because `"".split(/[,\s]+/)` yields one empty string and padding it to `"000"`
  invents a Nice class that has never existed. Every search with the box left
  empty then filtered the index to class 000, matched nothing, and reported "no
  mark in the indexed set carries any of these design codes" — directly under a
  hint reading "leave empty to search every class Bird has indexed". It is this
  codebase's recurring failure arriving from a new direction: a request that
  never really ran, presented as a finding. Here it was the worst version of it,
  because the finding was "nothing resembles your logo". The 1–45 range is
  checked for the same reason, not for tidiness.
- **Coverage reports the OLDEST refresh across the classes searched**, not the
  newest. Coverage is only as current as its stalest part.
- **A class that was not genuinely searched gets NO coverage row.** It is absent
  from the denominator rather than recorded as empty. `page()` returns a
  discriminated result for exactly this: it used to answer `[]` for both "no
  more records" and "the request failed", so a quota wall mid-run looked like
  the end of a result set and wrote `marks: 0, refreshed_at: now` — turning a
  request that never ran into "Searched 0 design-classified marks in class 012,
  last refreshed today" on the reader's screen.
- **`classified` is counted FROM THE TABLE, not from the sweep.** The index is
  the union of every run that ever touched it, so a sweep's own tally would
  have a shallow re-run report a class holding twenty marks when it holds two
  hundred. `marks` has no table to count and takes the high-water mark instead;
  nothing deletes rows, so a later shallow pass has not un-searched what an
  earlier deep one covered.
- **Breadth beats depth here.** A logo search with no class filter queries every
  indexed class, so each class added widens the pool every search draws on,
  while another page of one class only deepens that one.

#### Where the rows come from

**`scripts/ingest-uspto-bulk.ts`, from USPTO's own bulk data.** This replaced
the trademark-index ingest, which was hopeless arithmetic: ten rows a page and a
thousand requests a month means a year of quota buys 120,000 marks against a
register of 14.2 million. It reached 961, and a logo search over 961 marks
cannot find anything — a model only ranks what retrieval hands it.

`TRTYRAP` — "Trademark Full Text XML Data (No Images) – Annual Applications" —
is APR 1884 to DEC 2025 in 91 zip files, and states its own contents: word mark,
serial number, status code, classification numbers and DESIGN SEARCH CODES. No
new vendor, no new credential: the same `USPTO_ODP_API_KEY` the patent adapter
already uses opens it.

Five things about that data, each established by running it:

- **The XML is ~110× its zip and must never be written to disk.** One 5.9 MB
  archive expands to 659 MB, so the set is over a terabyte unpacked. The script
  streams `unzip -p` into a split on the record delimiter and releases each
  record as it goes.
- **The partitions are ordered by serial number and the low ones are not modern
  marks.** Partition 03 holds 155,000 case files in the 60-series with ZERO
  design classifications. A run that sampled from the front would conclude the
  dataset has no design codes in it at all.
- **A download answers `302` to a storage host.** Unfollowed, you get a
  632-byte document and `unzip` calls it a corrupt archive rather than a bad
  request.
- **About one mark in five carries design codes** — 20.8% measured across
  155,000 records in partition 45. That is a property of the register, so the
  run reports both numbers rather than treating the other four fifths as a
  parse failure.
- **`<status-code>` IS NOT UNIQUE WITHIN A RECORD**, and neither are the dates.
  It appears once in `<case-file-header>` and again in every
  `<classification>`, in two unrelated vocabularies: 800 is "registered" on the
  header, 6 is a class status. A scan of the whole record for the first match
  reads correctly only because USPTO happens to emit the header first — a
  property of the file's current ordering, not of its schema. Every header
  field is therefore taken from the header BLOCK, and the test reverses the
  element order on purpose. Reading a class status as a mark status reports a
  live registration as something else, which is what § Live sources rule 7
  exists to prevent.

Two things about the parse that are not obvious from the DTD. **A USPTO boolean
is read by VALUE, never by presence** — the file emits `<section-2f-in>F</…>`
rather than omitting the element, so a presence check would mark all twelve
million records as having been refused the Principal Register. And **an absent
date is `00000000`, not a missing element**, which Postgres rejects outright, so
one unregistered mark would otherwise fail a whole batch of two thousand.

**IT RUNS FROM A BROWSER TOO.** `.github/workflows/ingest-register.yml` is the
same script on a hosted runner, started from a form on github.com — which works
from a phone or from a machine whose terminal is out of reach. Three things
about it are deliberate:

- **It DEFAULTS to a dry run, and that is the security design.** A dry run
  parses, counts and measures payload size while writing nothing, so it needs
  only `USPTO_ODP_API_KEY` — a low-privilege key for a public dataset. It
  answers what a first run is for without the service-role key existing in
  GitHub at all. Writing is a checkbox, and the Supabase secrets are not even
  passed to the step unless it is ticked.
- **`workflow_dispatch` ONLY.** Never on push, never on `pull_request`, and
  never on `pull_request_target`: a workflow holding these secrets that any
  branch could trigger is a workflow that hands them to anyone who can open a
  pull request.
- **A dry run reports JSON payload bytes per table**, labelled as exactly that.
  It is not Postgres storage — a stored row carries tuple headers and index
  entries and drops the key names JSON repeats — but it is a real per-row
  measurement where the alternative was extrapolating from a six-column table
  to a twenty-column one.

`prop_refresh_design_coverage()` recomputes the coverage table FROM THE INDEX
afterwards, never from a run's own tally — the index is the union of every run,
so a three-partition pass would otherwise report a class holding two hundred
marks when it holds forty thousand. `prop_marks_coverage()` does the same job
for the spine and for the same reason.

### Supabase

Bird shared the **Atom** project with another application by explicit choice.
Everything Bird owns is prefixed `prop_` so it can never collide, and RLS scopes
every row. Identify the project by looking for `prop_saved_profiles`, never by
its name or its ref — which is the rule that made the move below survivable.

**AND THE DATABASE HAS MOVED, TEMPORARILY, TO LOVABLE CLOUD.** Atom's
organisation has unpaid invoices, so the project is PAUSED and cannot be
restored until they are settled. A paused project answers nothing, and every
Supabase-backed feature therefore refused at once — the bell on every record,
the logo allowance on every upload, share links, accounts, the operator panel's
own figures. None of that was a bug in the app, and two sessions were spent
proving it: the code fixes those investigations produced are worth keeping and
were not the cause.

So the seventeen migrations were applied to the project's own Lovable Cloud
database instead, which is provisioned and billed with the workspace rather than
separately. Three things about that are worth knowing.

- **NOT ONE LINE OF APPLICATION CODE CHANGED, AND THAT IS `supabasePublicConfig`
  EARNING ITS KEEP.** It reads eight spellings of the URL and the key, and the
  names Lovable Cloud injects are already among them. The section below explains
  why that list is long; this is the first time the length paid for itself.
- **THE NEW DATABASE IS EMPTY, WHICH IS NOT THE SAME AS BROKEN.** The schema is
  identical and every visitor path was exercised as `anon` — a logo search
  claims, a share code mints and resolves, an absolute URL is still refused, the
  operator credential is unclaimed and claimable, and the sweep is scheduled.
  What did not come across is the DATA: `prop_design_index` and `prop_marks` are
  the bulk ingest's output and hold nothing here, so a logo search runs, reads
  the image and honestly reports that nothing in the indexed set resembles it.
  That is § Live sources rule 6 behaving correctly and it is still a worse answer
  than the one Atom could give. Re-run `scripts/ingest-uspto-bulk.ts` against
  this database to close it.
- **MOVING BACK IS A CONFIGURATION CHANGE, NOT A MIGRATION.** The schema is in
  this directory and the code names no project. What would be lost is whatever
  was written in between, which for a two-person beta is a claimed operator
  credential, some events and a few share codes — worth knowing before the
  switch back, and not worth blocking it.

**AND THEN THE CLOUD DATABASE STOPPED ANSWERING TOO, SO THE PROJECT IS PINNED
IN SOURCE.** On 2 December 2026 Lovable's own query tool answered "Database is
possibly not accessible" and the deployed app could not read `prop_marks`. The
eighteen migrations plus `0019` were applied to the `fillsign` project, shared
with other applications by explicit choice — everything here is `prop_` and
nothing collided — and `services/supabase-project.ts` names it. It is pinned in
SOURCE rather than as a secret because the host injects the dead project in two
places: runtime `SUPABASE_*` for the server and build-time `VITE_SUPABASE_*` for
the browser, and a secret reaches only the first. Both pinned values are public
by design. `PROP_SUPABASE_URL` + `PROP_SUPABASE_PUBLISHABLE_KEY` still override
on the server; the service-role key for the pinned project must be set as
`PROP_SUPABASE_SERVICE_ROLE_KEY`, because the host's own service key belongs to
the old project and pairing it with the pinned URL would fail every read.
**That project is on the FREE tier, 500 MB**, so the register spine cannot hold
all twelve million marks — a partition is roughly 155,000. Two consequences:
new accounts need "Confirm email" OFF on that project, and the old database's
accounts, shares and operator credential did not come across.

**AND THE `PROP_` PREFIX OUTRANKS THE HOST, WHICH IS THE WHOLE POINT OF IT AND
WAS THEREFORE THE BUG.** Enabling Cloud changed nothing on its own: the
deployment still held `PROP_SUPABASE_URL` and `PROP_SUPABASE_PUBLISHABLE_KEY`
pointing at the paused project, and those are read FIRST — deliberately, because
the section below explains that Lovable refuses a secret named `SUPABASE_URL`.
So the app went on querying a database that cannot answer, and the logo search
refused every upload with "the allowance could not be checked", which is the
request-did-not-complete branch rather than the missing-function one. Reading
the two branches apart is what said so, and `getSupabasePublicConfig` on the
DEPLOYED app is what proved it: an escape hatch that is still set is
indistinguishable from a host that is misconfigured, and only the running server
can tell you which. The fix was to DELETE the pair rather than repoint it, so
the host's own values win; re-adding them is how the switch back happens.

**AND ENABLING CLOUD SCAFFOLDS AN INTEGRATION THIS APP DOES NOT USE.** It
commits `src/integrations/supabase/` — a client, a server client, an auth
middleware, a preview storage shim and 800 lines of generated `Database` types.
Nothing here imports any of it: Bird has had its own client in
`account/client.ts` and its own credential module since long before. Left in
place it fails three guards at once, and each one is right to fire —
`auth-middleware.ts` imports `@tanstack/react-start/server` from a file that is
not `.server.ts`, which is rule 2 and the documented cause of a full-screen
"Import denied in client environment"; and both clients throw a message naming
the variables they could not find, which is § What a reader is never told. So it
is deleted rather than exempted: carving a hole in three invariants for code
with no callers is the wrong trade. If a later agent run regenerates it, the
same three guards fail again and say so. `supabase/config.toml` STAYS — one
line naming the Cloud project, which is the only place the app records which
database this deployment's schema was applied to.

**Lovable RESERVES the `SUPABASE_` prefix and will not let you create a secret
under it.** This is the deployment fact to remember, because it is invisible
from the code: `SUPABASE_URL` cannot be set, so instructing an operator to add
one is advice they cannot follow — and the app stays dark while the setting
looks correct. The name Bird actually reads first is **`PROP_SUPABASE_URL`** and
**`PROP_SUPABASE_PUBLISHABLE_KEY`**, matching the `PROP_` prefix already used
for `PROP_VISION_ORDER` and friends. `SUPABASE_*`, `VITE_*` and `NEXT_PUBLIC_*`
are all still read, because each is correct on some host.

**The browser gets its Supabase configuration FROM THE SERVER when the build
had none**, and that path exists for a related reason. `VITE_` values are
substituted into the bundle at BUILD time, `.env` is gitignored, and Lovable
supplies configuration as RUNTIME secrets — which reach `process.env` on the
server and can never reach a build-time substitution. So the pair silently
resolved to empty strings, `isAccountsConfigured()` went false, and every
Supabase-backed feature switched itself off while the logo screen blamed an
allowance it could not check. `ensureClient()` asks the server once per session;
build-time values still win when present. Both values are public by design, so
serving them is the same two values reaching the same place by another route —
the service-role key is a different object and is never returned.

### What people did: `prop_events`

**NOTHING IN PROP RECORDED A SEARCH, and the operator panel could not say a
word until it did.** Recent searches, saved profiles, research jobs and share
links are all `localStorage` keys behind `store.ts` and never reach a server;
share tokens live in the browser that created them, by design. The only
server-side trace of a visitor was `prop_logo_searches`, and that exists to
bound a metered call rather than to describe usage. So a panel about engagement
had nothing to read, and a panel that renders a `0` where nothing was ever
counted is § Live sources rule 6 broken by a dashboard.

`0013_prop_events.sql` is one row per search: `at`, `kind`, `term`.

- **It holds NO IDENTIFIER.** No user id, no client key, no IP, no session, no
  user agent. `prop_logo_searches` already carries a per-browser `client_key`,
  and reusing it here would turn anonymous counts into per-visitor history — a
  different product on a tool with no login and nothing on screen about
  tracking. Counts answer every question the panel asks. Adding a column later
  is a decision somebody can make deliberately; un-collecting one is not.
- **It holds the TERM, because that is the whole value.** On Bird a search is
  usually a company checking whether a name is free, so "what are people
  checking" is the question an operator opens the panel to answer. The one
  exception is `unsupported` — the branch Bird takes when it has READ an address
  and refuses to search it, usually a social profile — where the refusal is
  counted and the address is not.
- **`kind` is free.** `readIntent` already classifies every input
  deterministically and prints the reading under the box before searching, so
  recording the label it chose costs a column and no new judgement. It is also
  the one metric here about THIS product rather than about web traffic.
- **The writer validates its own copy of the kind list**, the same discipline
  `isSettingKey` applies to the settings writer: reaching a handler must not be
  the same as being able to seed arbitrary categories into a table a screen
  groups by. An unknown kind becomes `other` rather than failing — losing the
  row would understate a total that is a count of SEARCHES, not of searches Bird
  could categorise. `events.test.ts` checks the SQL list against the TS one so
  the two cannot drift.
- **Recording can never fail a search.** The server function swallows
  everything and the caller floats the promise. An events table is something
  Bird keeps for its own benefit; no failure of it may become a failure of the
  thing the visitor asked for.

**THE WRITE AND THE READ USE DIFFERENT CREDENTIALS, and the asymmetry is the
design.** Writing goes through the PUBLISHABLE key and `prop_record_event`, a
`security definer` function granted to `anon` that validates what it is handed —
so recording still works on a deployment with no service-role key, and only the
panel goes dark. Reading goes through the SERVICE-ROLE key, because the
aggregate of everything everyone searched is not something a browser key may
reach.

**REVOKING A FUNCTION FROM `public` DOES NOT REVOKE IT FROM `anon`, AND THAT
SHIPPED AS A LEAK FOR ABOUT A MINUTE.** Supabase grants EXECUTE on every new
function in `public` to `anon` and `authenticated` DIRECTLY, through
`alter default privileges`, and a direct grant survives
`revoke all ... from public`. Measured on the live project with
`has_function_privilege`: `prop_events_overview` — which returns the top search
terms across every visitor — was callable with the publishable key that ships in
the browser. Any `security invoker` function meant for the operator alone must
`revoke execute ... from anon, authenticated` BY NAME, and the grant should be
checked rather than assumed.

### Watching a record

`0016_prop_watches.sql` is the schema; `services/watch/fingerprint.ts` is what a
change IS (pure); `vapid.ts` signs; `push.server.ts` sends; `sweep.server.ts` is
one pass; `public/sw.js` shows it; `WatchButton.tsx` is the tap; `/watching`
lists them.

**EVERY ANSWER PROP GIVES IS A SNAPSHOT.** A mark that is live today is
cancelled in eight months, an application pending today registers next spring,
an owner changes when a company is bought — and a reader who cared about one
record had no way to hear about any of it short of searching again. Bird already
normalizes exactly the fields that move, so it can tell.

- **A WATCH IS A KIND AND A NUMBER, never an entity or a saved search.** A
  serial and a patent number are the handles the registers are keyed by and the
  only things Bird can re-ask with. A company's portfolio and a term's landscape
  legitimately move every day; a notification for each would be noise.
- **THE PUSH ENDPOINT IS THE IDENTITY, so watching needs no account.** A browser
  that grants permission hands over an endpoint carrying an unguessable token —
  it IS a capability, and every read is keyed by it, so one browser cannot
  enumerate or reach another's. Nothing about the person is stored: no user id,
  no client key, no IP, no user agent, the same rule `prop_events` follows.
  § Accounts is for carrying research across devices; being told your own answer
  changed is not where a login should start.
- **A FINGERPRINT IS AN EXPLICIT LIST OF FACTS, NOT A HASH OF THE RECORD.**
  Hashing everything fires on a reformatted field, a re-ordered array and the
  retrieval timestamp — which alone would report every record as changed every
  six hours. What is compared is the normalized status, the register's OWN
  status wording (Bird's five buckets deliberately collapse states USPTO
  distinguishes — "Section 8 accepted" and "Renewed" are both `active` and are
  different events), the normalized owner, the identifiers and the dates.
- **IT IS NOT A CACHE, AND THE DISTINCTION IS THE ONE § The register spine
  DRAWS.** What is stored is a digest to COMPARE, never anything Bird displays;
  a reader always sees the live record. It is deliberately readable rather than
  hashed, so an operator looking at a row that keeps firing can see which field
  is moving.
- **NO PREVIOUS STATE IS NOT A CHANGE, and neither is an unreachable register.**
  Postgres decides, not the sweep: `prop_watch_checked` treats a difference as
  news only when there was a previous fingerprint, so the first successful read
  establishes a baseline instead of announcing it — and a `null` fingerprint
  leaves the last one standing. § Live sources rule 6 in the one place where
  getting it wrong sends somebody a notification saying their mark moved because
  a request timed out. `last_checked_at` still advances, so a dead source does
  not jam the queue behind it.
- **THE SENTENCE NAMES THE FACT AND NEVER INTERPRETS IT.** "Status moved from
  pending to registered" is what USPTO published; "your mark is now protected"
  is a legal conclusion on evidence Bird does not hold. An owner change is
  reported as _the recorded owner changed_ — Bird compares normalized keys and
  knows only that the register now records somebody else, not that anything was
  assigned. § Out of scope, arriving in a notification.
- **THE PUSH CARRIES NO PAYLOAD, and that is the design rather than a
  shortcut.** A push travels through Apple's, Google's or Mozilla's service;
  even encrypted, a payload would route records about a reader's own brand
  through a third party on a schedule. So Bird sends a WAKE and the service
  worker fetches the words from Bird itself. It also avoids hand-writing ECDH +
  HKDF + AES-128-GCM to buy something Bird does not want.
- **THE SERVICE WORKER CACHES NOTHING AND INTERCEPTS NOTHING.** It has no
  `fetch` handler at all. A cached answer would be a stored copy presented as a
  live one, which is the one thing § Live sources refuses outright — so the
  worker exists only for the two events nothing else can receive.
- **VAPID IS HAND-WRITTEN BECAUSE THE USUAL LIBRARY IS NODE-ONLY.** Everything
  it needs is in WebCrypto: a P-256 pair and an ES256 JWS. Two things a signer
  gets wrong and every push service answers with a bare 401 — the audience is
  the push service's ORIGIN with the path dropped, and the signature is the raw
  r‖s WebCrypto returns, never DER-wrapped.
- **THE KEYPAIR IS CLAIMED, NOT CONFIGURED**, exactly as the operator credential
  is, and every later caller gets the FIRST pair back: a subscription is bound
  to the key it was made with, so a second pair would silently orphan everybody
  already watching.
- **THE SWEEP'S TOKEN NEVER SITS IN A SETTING.** pg_cron reads it out of
  `prop_push_keys`, sends it to the Worker, and the Worker hands it straight
  back to the functions that verify it — so there is no push credential in the
  deployment's configuration, in GitHub, or in the bundle. The private key is
  readable only by a caller holding that token, and signing happens in exactly
  one place.
- **THE SCHEDULE IS POSTGRES'S, and the address is learned.** pg_cron every
  fifteen minutes, posting to an origin written by the first request that ever
  subscribed — `requestOrigin()` again, the same reason § The picture on the
  card stopped depending on a build-time setting. Not a Cloudflare cron trigger,
  because Bird does not own the worker configuration on this deploy target; not
  a GitHub Action, because that needs a credential in GitHub. It no-ops entirely
  until somebody subscribes.
- **AND THAT SCHEDULE TOOK THE WHOLE FEATURE DOWN WITH IT, BECAUSE A MIGRATION
  IS ONE TRANSACTION.** `0016_prop_watches.sql` ended with a bare
  `select cron.schedule(...)` and named `net.http_post` inside
  `prop_sweep_tick`, and it created NEITHER extension — while
  `0011_prop_marks.sql` five files over creates `pg_trgm` the moment it needs
  it. Without pg_cron enabled, `cron.job` does not resolve, the statement
  raises `3F000`, and the tables, the functions and the grants above it roll
  back with it. Nothing is left behind and nothing says so. From a phone that
  is the whole feature refusing: the browser asks for an application-server
  key, `prop_push_claim_keys` does not exist, and the bell answers **"Could not
  set that up just now — try again in a moment."** on every record, on every
  device, for ever. **A sweep that cannot be scheduled is a feature that is
  LATE; a store that was never created is a feature that is ABSENT**, and the
  second was standing in for the first. The extensions are declared now and the
  scheduling half runs inside a block that CATCHES, so the worst it can cost is
  the half that needs the extension. `watch-migration-guards.test.ts` draws the
  rule where it actually bites: a `do` block executes while the migration is
  applying, so an unresolved schema inside one aborts the transaction, while a
  plpgsql FUNCTION body is planned at its first CALL — which is why
  `prop_sweep_tick` may name `net.http_post` on a project with no `net` schema
  and still be created. Measured against the file as it shipped, it fails on
  every count.
- **AND THE ERROR WAS NEVER READ, WHICH IS WHY IT LOOKED LIKE A BAD MINUTE.**
  `applicationServerKey` ignored the first RPC's `error`, so "nobody has claimed
  a key yet" and "there is no such function" were one answer — and Bird replied
  to the second by generating a P-256 keypair and making a SECOND call that
  could not work either. § Live sources rule 6 is usually about a zero standing
  in for an unchecked source; this is the same substitution one level down, with
  a retry standing in for a repair. `outcome.ts` holds the vocabulary both
  halves speak, because `watch.ts` is client-reachable and may not import a
  `.server` file even for a type.
- **SO THERE ARE FIVE REFUSALS, NOT FOUR.** `subscribe.ts` has always refused to
  collapse the browser's four into one sentence, and the server's two were
  collapsed the whole time. `no-store` says Bird cannot watch records here yet
  and stops — it does not offer a retry that cannot help, and it names no table,
  credential or setting, because § What a reader is never told does not relax
  for a failure the reader cannot act on.
- **AND THE OPERATOR PANEL COULD NOT SAY A WORD, WHICH IS THE OLDEST FAILURE IN
  THIS FILE ARRIVING AT ITS NEWEST FEATURE.** A browser is told a watch did not
  happen and deliberately not told why; `check-deployment.ts` may not ask,
  because claiming the keypair is a WRITE and a diagnostic that changes what it
  diagnoses is not one; and all three tables grant `anon` no select. So the one
  surface exempt from § What a reader is never told was the only place this
  could be answered, and it was not asking — a check that never ran.
  `prop_watch_overview()` is service-role only, revoked from `anon` and
  `authenticated` BY NAME per § What people did, and `/aaravos` leads on
  `claimed`: a browser subscribes with the key out of `prop_push_keys`, so until
  that row exists no bell on any device works whatever the counts say. Its
  `scheduled` is THREE-STATE — pg_cron may not be installed, and printing that
  as "not scheduled" would be rule 6 on the figure an operator would act on.
- **EACH PASS IS BOUNDED**, because it runs in one request on a runtime with a
  CPU budget — the lesson § The credential is claimed already paid for. Whatever
  is not reached is reached next pass; the queue is ordered by who was checked
  longest ago, so a backlog drains rather than starving anybody.
- **ONE WAKE PER BROWSER, NOT PER CHANGE.** Somebody watching four records that
  all moved gets one push and reads four changes out of it.
- **TWO FAILED PUSHES PRUNE AN ENDPOINT; A REQUEST THAT DID NOT COMPLETE PRUNES
  NOTHING.** 404 and 410 are the push service ANSWERING that the browser dropped
  the subscription; a timeout is Bird's own network having a moment, and
  treating it as death would quietly delete live watches.
- **ON IPHONE IT NEEDS THE HOME SCREEN FIRST, and Bird says so rather than
  refusing.** Apple exposes no `PushManager` in Safari until the site is
  installed, at which point it does. So the control STAYS VISIBLE on an iPhone
  where it would be hidden on a browser that genuinely cannot — hiding it there
  would be Bird deciding somebody is not interested rather than telling them the
  one step. Four refusals, four sentences: no push at all, needs installing,
  permission denied, and Bird could not produce a key.
- **IT IS ON EVERY RECORD SURFACE, AND IT SHIPPED ON TWO OF FIVE.** The bell
  went onto `/mark/$serial` and `/patent/$applicationNumber` and onto neither
  record SHEET nor `/asset/$assetId` — so the screen a reader actually reaches
  from a landscape of twenty rows had a share glyph and nothing beside it, and
  the feature was live, correct and invisible where it mattered most. § One
  logo runner, not two, arriving at the record surfaces: `RecordDetail` was
  already the single copy of the record BODY, and the header controls cannot be
  shared as a component because each surface composes its own heading.
  `scripts/record-surface-guards.test.ts` holds the LIST, so adding a sixth
  surface is the moment somebody decides whether it carries both controls
  rather than discovering months later that it carries one.
- **AND `/watching` SHIPPED WITH NO WAY IN, WHICH IS THIS FEATURE'S OWN LESSON
  ONE LEVEL UP.** The bell went onto all five record surfaces, the sweep ran,
  the push arrived — and nothing in the nav pointed at the page listing what a
  browser watches, so the only way back to your own watches was to remember the
  address. A feature that is live, correct and unreachable is indistinguishable
  from one that was never built. It sits directly after Saved, because the two
  answer the same question from different directions: what did I keep, and what
  am I being told about. `scripts/nav-reach-guards.test.ts` now holds the rule —
  every static route is in the nav or named with the reason it is not, so adding
  a page is the moment somebody decides how a reader gets to it. A route may not
  be BOTH, and that half caught a stale excuse on its first run.
- **AND THE BASELINE COMES FROM THE RECORD ON SCREEN.** Every surface passes
  the `fingerprint` it already has in hand, so watching starts from what the
  register says right now. A watch created without one has nothing for its
  first sweep to compare against, and the change that happened while nobody was
  watching is then swallowed as the baseline instead of reported.
- **A RECORD WITH NO REGISTER NUMBER CANNOT BE WATCHED, and draws no bell.** A
  watch is re-checked by putting the number back to the register, so
  `/asset/$assetId` offers one only where a serial or an application number
  exists — the same constraint its share destinations already turn on.
- **A FILLED GLYPH IS THE ONE EARNED HUE, AND THE RULE IS ABOUT STATE RATHER
  THAN ABOUT THE BELL.** This said "the filled bell" and meant the principle: a
  control whose fill reports whether the reader ALREADY DID THIS is a STATE, not
  a decoration, and a reader coming back to a record has to see it at a glance.
  It takes the ACCENT as ink rather than a status colour, because green, yellow,
  black and grey already mean registered, pending, dead and undetermined on the
  same screen. § Keeping a record's bookmark is the second one and is the same
  exception, not a widening of it — anything that is not a two-state control on
  the record itself still gets no hue.

### Keeping a record

`SavedRecord` and `savedRecordKey` in `domain/types.ts`; the store half in
`store.ts`; `account/saved-records.ts` syncs it; `use-saved-records.ts` is the
one hook; `SaveRecordButton.tsx` is the tap; `/saved` lists them.

**`/saved` HELD PROFILES, JOBS AND SEARCHES — EVERYTHING EXCEPT THE THING A
READER IS LOOKING AT WHEN THEY DECIDE SOMETHING IS WORTH COMING BACK TO.** The
record sheet for UP BY JAWBONE carried a bell and a share glyph and no way to
keep the record at all, so the only way back to it was to remember the serial or
re-run the search that found it.

- **A SAVED RECORD IS A KIND AND A NUMBER, exactly as a watch is**, and for the
  same reason: those are the handles the registers are keyed by and the only
  things Bird can re-ask with. Bending `SavedProfile` around it was the obvious
  alternative and it cannot work — that type is an entity id, a display name
  and a count of what a company holds, and a mark reached from a landscape is
  canonicalized under the synthetic entity `tm-landscape`, which has no profile.
  That dead end is the whole reason `/mark/$serial` exists. It would have put an
  empty `entityId` into a type whose entire value is that it is never empty —
  the argument `OpenSearch` already made against being a `ResearchJob`.
- **AND IT STORES NO STATUS, WHICH IS THE LINE WORTH DEFENDING.** `assetCount`
  on a profile is a count as it stood when it was pinned and reads as one. A
  status is the fact that MOVES — it is the entire reason § Watching a record
  exists — so a cached "Registered" beside a mark cancelled six months later is
  a confident wrong answer, printed on the one list whose heading promises that
  nothing on it goes stale. The row carries the label, the owner and the number;
  the status is on the record, one tap away, retrieved.
- **`savedRecordKey` IS ONE DEFINITION ASKED IN THREE PLACES.** The store
  de-duplicates on it, the button asks it whether this record is already kept,
  and `prop_saved_records`'s uniqueness constraint is the same pair of columns.
  Invariant 5 arriving at a bookmark list: a second spelling in any one of the
  three is how pressing Save twice starts accumulating rows. It upper-cases,
  because a register number is case-insensitive and `RE47533` is `re47533` — the
  rule `WatchButton` already applies — and it keys on the KIND as well, because
  a serial and an application number are different series that can collide as
  strings, so keying on the number alone lets saving a patent silently replace
  a mark.
- **IT IS ON THE SURFACE GUARD, WHICH IS WHY IT SHIPPED ON FIVE AND NOT TWO.**
  The bell went onto two of five and the feature was live, correct and invisible
  where it mattered most; `record-surface-guards.test.ts` exists so the next
  control is not discovered months later on whichever surface its author had
  open. A record with no register number draws no bookmark, the same refusal the
  bell makes one line down and for the same reason.
- **THE ROW HAS TWO DESTINATIONS AND NEITHER IS `/asset/{id}`.** A mark opens
  `/mark/{serial}` and a filing `/patent/{number}`; both resolve from the number
  alone, with no owner, no portfolio and no `?from=`. And the number is named by
  its own register's word — a trademark carries a SERIAL and a patent an
  APPLICATION number, and printing either as the other is the small lie a reader
  checking Bird against a filing catches immediately.
- **`SavedRecordList` IS A SIBLING OF `SavedProfileList`, NOT A VARIANT.** A
  profile row leads with a company and a count of its holdings; a record row
  leads with the mark's own words and ends at the register number. Two shapes,
  two routes — collapsing them behind a discriminator would put every later fix
  to one of them in a branch.
- **THE SECTION RENDERS ONLY WHEN THERE IS SOMETHING IN IT.** A heading over an
  empty-state card for a feature a reader may never have used is 100px of the
  page spent saying nothing, which is the argument that took "What is missing"
  off the profile overview. Saved profiles keep their empty state, because that
  is the one this page has always led with.

**AND THE ACCOUNT SYNC IT MIRRORS HAD NEVER ONCE COMPLETED.**
`saved-profiles.ts` reads and upserts `last_checked_at` — the value the card
prints as "Verified 3 days ago" — and `0001_prop_saved_profiles.sql` never
created that column. So every account read answered
`42703 column ... does not exist`, `quietly` swallowed it exactly as it is
documented to, and the hook fell back to this browser's own list. Signing in
carried nothing up and nothing down, silently, for as long as the feature has
existed: not broken so much as never run. `0018` adds the column.

**AND SUPABASE HAD GRANTED `anon` EVERYTHING ON BOTH TABLES, WHICH NEITHER
MIGRATION ASKED FOR.** `0001` states in a comment that "`anon` is deliberately
granted nothing", and reading either file that is exactly what it looks like —
there is no `grant ... to anon` anywhere in them. Measured on the live project,
`anon` held SELECT, INSERT, UPDATE, DELETE, REFERENCES, TRIGGER and TRUNCATE on
both. Supabase runs `alter default privileges` over schema `public`, so every
table created there arrives already granted to `anon` and `authenticated` —
§ What people did records that trap for FUNCTIONS, where a `revoke from public`
does not remove Supabase's direct grant, and this is the same trap on TABLES and
on migrations that never wrote a grant at all. Nothing was exposed, because RLS
is enabled and every policy is `to authenticated`, so an anonymous caller
matched none and read no rows. But it means the defence rested ENTIRELY on RLS
on a table whose own comment claims two layers, and a policy edited later in
good faith is one mistake away from a publishable key reading everybody's saved
research. Both are revoked BY NAME now. **A grant nobody wrote is still a grant,
so check it rather than reading the file.**

**`rows.ts` EXISTS BECAUSE THE SECOND TABLE WOULD OTHERWISE HAVE COPIED THE
FIRST.** `quietly` and `userId` lived inside `saved-profiles.ts` while it was
the only module syncing anything. `quietly` in particular encodes a promise its
own header makes — never throw, so the caller falls back to this browser — and
it took a real outage to get right; a second spelling of it is a second chance
to get it wrong silently. § One logo runner, not two, noticed before the copy
existed rather than after.

### The credential is claimed, not configured

`0015_prop_admin.sql` is the table; `services/admin/credential.ts` is the pure
derivation and the claim rules; `credential.server.ts` puts them to Postgres;
`session.server.ts` holds the token.

**THE PANEL TOLD ITS OWN OPERATOR TO GO AND SET TWO SERVER SECRETS.** `/aaravos`
read `PROP_ADMIN_PASSWORD` and `PROP_ADMIN_PIN` out of the environment, so a
deployment that had not set them rendered a screen naming both variables, saying
neither is prefixed `VITE_`, and telling the reader to publish. Nothing else in
Bird asks that of anybody; the requirement is invisible from the code; and a
deployment that was working perfectly in every other respect sat dark behind it.
The credential is CLAIMED now: the first person to open the panel sets a
password and a PIN, and that pair is the operator from then on.

- **FIRST CLAIM WINS, AND IT IS THE SCHEMA THAT SAYS SO.** `prop_admin.id` is
  fixed at 1 by a check constraint, so a second claim is a primary-key violation
  rather than a race somebody has to have reasoned about correctly. Every
  self-hosted tool bootstraps this way and nobody has to be told how.
- **AND THE SCREEN SAYS THE UNCOMFORTABLE HALF OUT LOUD.** "Until you do,
  anyone who finds this address can." That is what first-claim-wins means and it
  is exactly what makes it need no configuration; hiding it would be the one
  dishonest sentence on the page. Once claimed, the lock screen prints WHEN —
  an operator who did not claim it themselves has to be able to see that.
- **PBKDF2-SHA256, CHOSEN RATHER THAN INHERITED.** The deploy target is a
  Workers runtime: no native modules, so bcrypt, scrypt and Argon2 are all out
  and PBKDF2 is what WebCrypto actually implements there. The floor is checked
  in the TypeScript and again in `prop_admin_claim`, because that function is
  reachable by any anonymous caller and a weakened client must not be able to
  write a weakly-derived digest into the one row standing between a stranger
  and the panel.
- **AND 210,000 ITERATIONS BROKE THE CLAIM ON THE DEPLOYMENT AND NOWHERE ELSE.**
  OWASP's figure, asked for in one `deriveBits`. bun, node, a browser and a
  local `wrangler dev` all do it happily, so the tests, the dev server and the
  build were green while every claim on the live panel came back "could not set
  that just now". **Postgres's own logs are what settled it**: across every
  attempt the deployment made only `prop_admin_state` calls and not one
  `prop_admin_claim`, so the throw was between reading the state and reaching
  the database — the derivation, and nothing else.
- **WHAT IS PROVEN IS WHERE, NOT WHY, AND THE FIX DOES NOT DEPEND ON WHY.** Two
  candidates and local reproduction rules out neither: workerd documents a
  100,000-iteration ceiling per PBKDF2 call, and a Worker also has a CPU budget
  that 210,000 iterations twice over can exceed. So the answer is to spend
  strictly LESS than the configuration already known to fail — 100,000 a factor,
  measured at ~46ms against the shipped ~97ms. **A first attempt raised the
  total to 300,000 a factor and would have spent 43% MORE than the version that
  broke**: "harden it" was the instinct and it was pointed the wrong way.
  `deriveFactor` still CHAINS rounds under `MAX_PER_CALL`, so the total can be
  raised later without meeting the per-call ceiling.
- **A LOCAL RUNTIME IS NOT THE TARGET, and no amount of passing tests says
  otherwise.** `scripts/worker-crypto-guards.test.ts` pins the per-call ceiling,
  pins that the total stays under the number that failed, and reads the
  `iterations:` argument out of server-reachable source — the value handed to
  the call, not every literal in the file, because `ITERATIONS` is a legitimate
  total. `pin-vault.ts` keeps its 600,000: it runs in the BROWSER, which has no
  such cap, and the guard checks it is not imported by anything the Worker runs.
- **AND A DERIVATION FAILURE MUST NOT REPORT AS AN UNREACHABLE DATABASE.** The
  derivation sat OUTSIDE the try that distinguishes them, so the throw escaped
  to the outer catch and the screen said Bird could not reach Supabase about a
  request that never went near it — which is what sent a whole investigation
  after a database that was working perfectly. `failed` is now its own outcome,
  and `/aaravos` names it: § What a reader is never told exempts the operator's
  own surfaces, and this page exists to tell one person what is wrong.
- **THE TWO FACTORS DERIVE UNDER DIFFERENT LABELS.** A single digest over
  `password + pin` would be one comparison and would behave identically for
  every legitimate sign-in — and a PIN of "1234" and a password of "1234" would
  then produce identical strings sitting in adjacent columns of one row, which
  is a tell nobody reading that table should be handed.
- **THE RATE LIMIT IS IN POSTGRES, NOT IN THE HANDLER.** `prop_admin_sign_in`
  has to be callable by an anonymous request — there is nobody signed in yet —
  so it is an online guessing oracle unless something counts the misses, and a
  delay in a server function bounds one connection while an attacker opens as
  many as they like. Five consecutive misses lock the credential for fifteen
  minutes and every further miss extends it to a two-hour ceiling; a success
  clears the counter. That is roughly twenty tries an hour against a password
  AND a PIN, and it is the whole of the defence rather than a supplement to one.
- **`locked` IS NOT `rejected`.** A refusal still never says which factor was
  wrong. It does say when the credential is locked out, because that is a fact
  about the deployment rather than about the attempt, and an operator staring at
  a refusal that will keep refusing them for fifteen minutes needs to know that
  is what is happening.
- **NEITHER TABLE GRANTS `anon` A SELECT**, verified against the live project
  with `has_table_privilege`. Every door is a `security definer` function, and
  what they RETURN is what makes them safe to expose: whether the panel is
  claimed, a salt (which is not a secret), or an opaque token. No stored digest
  ever leaves Postgres, and `prop_admin_mint_session` is granted to nobody at
  all — per § What people did, a `revoke from public` does not remove Supabase's
  direct grant to `anon`, so it is revoked from `anon` and `authenticated` by
  name.
- **pgcrypto IS SCHEMA-QUALIFIED.** Supabase installs it into `extensions`, so a
  definer pinned to `search_path = public` — which is what keeps a definer safe
  from search-path injection — cannot see `digest` or `gen_random_bytes` at all.
  Widening the path trades one problem for a worse one; naming the schema costs
  nothing.
- **A SESSION TOKEN IS STORED AS ITS DIGEST**, so a read of
  `prop_admin_sessions` resumes nobody's session. The raw token exists only in
  the operator's cookie.
- **THE PASSWORD IS REPEATED AT THE CLAIM, and there is no reset behind it.**
  Bird holds no address to mail one to and this is not an account, so a password
  mistyped once here is a panel nobody can ever open again. § Accounts repeats a
  password for the same reason and has more recourse than this does, not less.
- **`adminRotate` EXISTS BECAUSE THE CLAIM IS ONCE-ONLY.** Without it, changing
  a password would mean reaching into the database — the class of chore this
  whole change removes. The live session is the authorisation, so the old
  password is not asked for again; every other session is dropped, which is what
  the derived sealing key used to do for free.
- **RECOVERY IS DELETING THE ROW** with the service-role key, after which the
  next person to open `/aaravos` claims it. That is the one operation this
  design cannot do for itself, and it is stated in `.env.example` rather than
  left to be worked out.

**AND THE FOURTH DIGIT DID NOT SUBMIT, WHICH NOBODY HAD NOTICED.**
`OperatorLock` held a `press` helper that submitted on the last digit and passed
`onChange={setPin}` to the pad, so the helper was referenced from nowhere: the
pad filled four dots, the screen said "Four digits unlocks", and nothing
happened. `/account`'s unlock pad does the identical job and had the working
version the whole time — § One logo runner, not two, arriving at the two PIN
screens. `scripts/pin-pad-guards.test.ts` pins both halves: a pad with no submit
button beneath it may not take a bare state setter, and `OperatorLock` may not
declare a helper nothing calls. Typescript, lint and 1,400 tests were all
perfectly happy with the original.

### The operator panel

`/aaravos`, unlinked, `noindex`. It reports what this deployment reaches and
what people did with it, and toggles the settings that apply to everyone.

**ONE SCROLL, NO TABS.** Four sections already crowded a segmented control at
390px — 89px a label, one word each — and engagement does not fit as a fifth;
cutting the labels to make it fit is how a nav stops being readable. A panel
somebody glances at on a phone scrolls better than it tab-hunts, so it is one
column with the sections in the order an operator cares about them, and the
PERIOD is the only switch at the top because it is the only control that changes
every number below it.

**EVERY FIGURE CARRIES A CHIP NAMING ITS SOURCE** — a solid one naming a real
table, a dashed "not recorded" when the source did not answer — and an unread
source prints a DASH, never a zero. `Figure` and `SourceChip` in
`OperatorPanel.tsx` are the only places that distinction is drawn, and
`NOT_RECORDED` is the single empty value every failure path returns, because
`{recorded: true, total: 0}` is one careless spread away at every call site and
it tells an operator nobody used the product today.

**GETTING IN IS TWO SCREENS, NOT ONE FORM.** Both factors used to sit in one
form as two 36px inputs: on a phone that is two keyboard raises, a keyboard over
the second field, and a submit below the fold. The password wants a real
keyboard and a password manager and keeps a text input; a PIN wants neither, so
it gets a 64px pad and THE FOURTH DIGIT IS THE SUBMIT. The pad sits at the
BOTTOM of the screen — in reading order it lands in the top third, the one part
of a phone a thumb cannot reach. A refusal clears BOTH fields and returns to the
password step: leaving the password filled would tell whoever is trying that
half of the pair was accepted, which is exactly what the coarse message
withholds.

**Being unlinked is not the security.** The path would be known to anyone who
read a bundle. What keeps it shut is that every handler behind it checks a
sealed session, and that session can only be sealed by a password and a PIN the
server compares in constant time against values only the deployment holds.

- **Two factors, no username.** There is exactly one operator, so a username
  would be a third constant rather than a factor. A password and a four-digit
  PIN — and they are CLAIMED rather than configured; see § The credential is
  claimed, not configured.
- **Constant-time on the DIGESTS, not the strings.** `===` returns at the first
  differing byte and leaks the password one character at a time. Comparing
  SHA-256 digests is constant-time by construction — both operands are always 32
  bytes — where padding two raw strings to equal length is easy to write subtly
  wrong. Both factors are checked even when the first fails.
- **UNREACHABLE IS A REFUSAL, AND IT IS NOT "UNCLAIMED".** With the database
  unreachable Bird cannot tell whether this panel has an owner, so it says that
  and shows no form. § Live sources rule 6 at the front door, and the one place
  getting it wrong does real damage: rendering an unreachable database as
  "nobody has claimed this" is an invitation to a stranger. Every failure path
  in `getAdminStatus` returns signed-out AND unreachable for the same reason.
- **A BEARER TOKEN CHECKED AGAINST THE DATABASE, not a sealed cookie, and the
  swap was forced.** `useSession` encrypts its payload with a key the browser
  never sees, which is a good arrangement and needs a server secret — and the
  key was derived from the environment credential that no longer exists. The
  obvious repair, keeping the sealing key in the database, cannot work: reading
  it needs a function an anonymous caller can call, and a caller who can read
  the sealing key can forge an operator cookie. So the cookie carries a random
  64-hex token and `prop_admin_sessions` decides whether it is live. Nothing is
  signed because nothing needs to be: a forged token is a token no row matches.
  It also gains two things the sealed cookie never had — a session can be
  revoked server-side, and rotating the credential drops every session that
  credential ever issued, in one statement. `httpOnly` keeps it out of
  `document.cookie`; `sameSite: lax` is what makes CSRF against the write
  handlers hard rather than merely unlikely. **The expiry is Postgres's**, not
  the cookie's: a browser enforces `maxAge` and a browser is not something to
  take a security decision from.
- **`prop_site_settings` grants write access to NOBODY.** Public select, no
  insert/update/delete policy at all — a publishable key that could change what
  the site says about its own coverage would undo the point of saying it. Writes
  arrive from a server function holding the service-role key, after the session
  check, and from nothing else. Same shape as `prop_design_index`.
- **A setting is declared in `settings.ts` and nowhere else.** `isSettingKey`
  guards the writer, so reaching the handler is not the same as being able to
  seed arbitrary rows into a table every visitor reads. Unknown rows are ignored
  on read; missing rows fall back to defaults, and the defaults are the QUIET
  answer in every case — an outage must not look like a decision somebody made.
- **The panel never names the service-role variable.** `server-only.test.ts`
  refuses any mention of that credential in client-reachable code, and it is
  right to: a component that names it is one edit away from a component that
  holds it. The spelling lives in `.env.example`.
- **Read-only is stated once, at the top.** With no write credential the
  toggles disable and say why, rather than each one failing when it is tried.

### Checking a deployment

`bun run scripts/check-deployment.ts [host]` asks a DEPLOYED Bird what its
server can actually reach, and prints one line per source.

**A missing server secret is invisible from outside.** The build succeeds, every
page serves, and the feature that needed the secret reports itself unavailable —
which reads as a bug in the feature rather than a gap in the deployment. Four
separate rounds of "why won't this work?" ended in a one-line answer that took a
long investigation to reach each time. Four facts made those investigations
long, and all four are now encoded in the script:

- **Server functions are invoked at `/_serverFn/<id>`**, and the id is a hash
  the build produces. The script READS them from
  `.output/server/__*-server-fn-resolver-*.mjs`, so `bun run build` has to have
  run. Pinning an id here would go stale silently and report a healthy
  deployment as broken.
- **A request carrying no `Sec-Fetch-Site`, `Origin` or `Referer` is refused
  `403 Forbidden`** by TanStack Start's CSRF middleware, and that 403 is exactly
  what a route that does not exist returns. A plain `curl` gets it. Sending
  `Origin` is what makes the call answerable.
- **The wire format is seroval's CROSS-reference JSON, not its plain one.**
  `fromJSON` throws on it; `fromCrossJSON` reads it. The distinction that
  matters is `null` versus `undefined` — they are different constants on the
  wire, and `getSupabasePublicConfig` returning `null` IS the diagnosis.
- **THE FIXTURE IS A LIVE CAPTURE, AND KEEPING IT ONE IS LOAD-BEARING.** The
  report read `status.visionProviders.join(", ")` long after § vendor anonymity
  removed that field from `SourceStatus` — so the script threw on every real
  deployment while its tests passed against a fixture that still carried it.
  A diagnostic that crashes reports nothing at all, which is the worst version
  of this codebase's recurring failure: a check that never ran. Re-capture off
  the deployed app rather than editing the payload by hand, and assert the
  report over the DECODED capture so a field the server stopped sending fails
  here instead of in a terminal.
- **`getSourceStatus` and `getSupabasePublicConfig` are the only handlers it may
  call.** Both take no argument, change nothing and cost nothing. `readLogo` and
  `compareLogo` spend a metered vision call and claim a slice of the shared
  daily allowance — a diagnostic that bills the product it is diagnosing is not
  a diagnostic.

It prints booleans, vendor labels and the Supabase project HOST. Never a key,
even though the publishable one is public: a diagnostic that echoes credentials
into a terminal, a screenshot or a CI log teaches the wrong habit.

On Lovable, remember the two-stage rule when reading a result: **a secret added
after the last publish reaches the preview immediately and the published app
only on the next publish.** So "the secret is set" and "the live server has it"
are different claims, and this is what tells them apart.

### Sharing a result: `prop_shares`

**SHARING DID NOT WORK, AND THE APP SAID SO OUT LOUD.** `createShare` wrote a
token to `localStorage` and `/share/{token}` read it back from `localStorage`,
so a link resolved only in the browser that created it — the toast under the
button admitted it, and the empty state said "Bird has no server-side share
store yet". A link somebody cannot send to anybody is not a share link, and
this is the one feature whose entire purpose is to leave the device.

`0014_prop_shares.sql` is one row per short code: `code`, `path`, `created_at`.
`src/services/share/links.ts` is the pure rules and the two server functions;
`links.server.ts` makes the requests with the PUBLISHABLE key.

- **A CODE MAPS TO A RELATIVE PATH INSIDE PROP, NEVER TO A URL, AND THAT RULE
  IS THE WHOLE SECURITY OF THE FEATURE.** A shortener that will store
  `https://` or `//evil.tld` turns Bird's own domain into an OPEN REDIRECT — a
  link wearing Bird's name that lands somewhere else, which is exactly how a
  shortener becomes a phishing tool. The rule is enforced in THREE places on
  purpose: `isShareablePath`, so a bad path never leaves the client; inside
  `prop_create_share`, because every caller is anonymous and every argument is
  hostile; and as a table CHECK, because a constraint outlives whichever
  function happens to be writing today. Every hostile shape was verified against
  the live function — `https://`, `//`, `javascript:`, a backslash, a path with
  no leading slash, empty, and over-long all return null.
- **The path is re-checked on the way OUT.** The row was validated when it was
  written, but the value read back is about to become a redirect, so
  `resolveShareLink` tests it again rather than trusting it. It costs nothing
  and closes the gap if a row ever arrives by a route that skipped the function.
  A control character is rejected for the same reason a scheme is: a newline in
  a redirect target is a header-splitting primitive, not a formatting choice.
- **The alphabet drops `i`, `l`, `o` and `u`.** A short link gets read aloud and
  typed from a photograph. Four characters that get misread cost more than the
  handful of codes they remove.
- **The same path always gets the same code.** Pressing Share twice on one
  record hands out one link rather than accumulating rows that all resolve
  identically — `on conflict (path) do update` returning the existing code.
- **`anon` may CREATE and RESOLVE and may not SELECT the table.** Both are
  `security definer` functions and the table has no policies at all, so the
  functions are the only door. Listing every link everybody has ever made is
  not something a browser key may do — and per § What people did, revoking from
  `public` does NOT remove Supabase's direct grant to `anon`, so anything the
  operator alone may call is revoked BY NAME.
- **A code that resolves to nothing says so and offers a search.** Never a
  redirect to the landing page: silently landing somebody on `/` after they
  opened a link is Bird pretending the link worked.

**ONE TAP MEANS THE OS SHARE SHEET, NOT A DIALOG PROP DRAWS.**
`navigator.share` opens Messages, Mail, AirDrop — whatever the phone has — and
that is genuinely one tap from the record. A custom share dialog would be a
second tap to reach the first, so there is not one. A cancelled share throws
`AbortError`, which is somebody changing their mind rather than a failure: it is
swallowed silently, because falling through to the clipboard after a deliberate
cancel puts a link they chose not to send onto it.

**A LANDSCAPE SHARES A PICTURE, NOT A LINK.** "Is Spots taken?" is answered by
two lines, and a URL puts a tap between the question and the answer — in a group
thread most people never take it, so the finding Bird worked out arrives as a
grey rectangle nobody opens. `card.ts` composes the verdict card and
`card-canvas.ts` paints it at 1200px wide; the link travels WITH the image for
anyone who wants the records behind the number.

- **AN IMAGE IS A STORED COPY, AND THIS PRODUCT HAS A RULE ABOUT THOSE.** A
  shared search re-runs against the register precisely because Bird holds no
  stored copy and a link claiming to be one would go stale silently. A picture
  cannot re-run. So it carries the DATE it was taken and the address that does,
  which is what makes it a snapshot rather than a claim about today — the same
  reason a screenshot of a share price is honest and the number retyped into a
  sentence is not. Without that footer the card must not ship, and
  `card.test.ts` asserts it.
- **Every figure on it is one already on the panel.** The verdict is
  `verdictLines` verbatim, the segments are the same status buckets, the caveat
  is `describeLandscape`. No rounding, no new metric, no score. If the card ever
  needs a number the panel does not show, the number is wrong rather than the
  card.
- **THE COLOURS ARE A SECOND COPY OF THE PALETTE, AND IT WENT STALE — SO A TEST
  NOW PARSES THE TOKENS AND COMPARES THEM.** A canvas takes a colour string, so
  `BUCKET_FILL` and `INK` hold resolved sRGB where the app holds `oklch()`
  tokens, and they stayed on the retired greyscale-and-neon values right through
  the rebrand. Nothing said so: a card is drawn once, sent, and never seen beside
  the screen it came from, so the only reader who can notice is a test.
  `card.test.ts` reads `styles.css`, converts each `:root` token through
  oklch → linear sRGB, and asserts the two copies agree within one count. It
  earned its place on the first run, catching a two-count drift on the amber.
  **Two consequences.** The tokens are written to ROUND-TRIP exactly — that is
  why `--warning` is `oklch(0.803 0.1704 73.8)` rather than a tidier three
  decimals. And the guard reads the LIGHT block only, since the card is always
  painted on the light ground whatever theme the reader is in.
- **THE CARD DRAWS THE SAME EDGE AND THE SAME HATCH THE APP DOES.** A segment
  gets an inset ink hairline, because `pending` is 1.8:1 against the card on its
  own; undetermined gets the 45° stripe. Both are what let the card be read at
  the size a thread actually renders it, and a card that disagreed with the
  screen about what a bucket looks like would be the second-copy defect again in
  a different channel.
- **AND THE BAR'S SEGMENTS NOW NEED A GAP THAT THEY USED TO NEED CLOSED.** The
  painter drew each segment a pixel wide on purpose, so rounding could never
  leave a seam of track showing through a bar meant to be continuous. On bone
  that is exactly backwards: every segment clears the 3:1 a graphical object
  needs against the TRACK (3.2:1 to 10.1:1) and no adjacent PAIR does — active
  against pending is 1.12:1 — so a continuous bar is one block whose
  proportions cannot be read. A 2px hairline of the ground separates them,
  which is the rule the app's own bar already follows.
- **The wordmark is set in the DISPLAY SERIF**, like every other surface. The
  card is painted in the browser with the app's stylesheet active, so the
  loaded webfont is available to the canvas and the stack falls back the way
  the app's does.
- **The composition is PURE and the painting is thin.** `layoutShareCard` takes
  a MEASURER as an argument — text width is the one thing only a canvas knows —
  so the rhythm, the type sizes and the resulting height are all decided where
  they can be asserted without a browser.
- **Fixed width, MEASURED height.** A fixed 1200×900 left about 240px of nothing
  above the footer on a one-line caveat, and the caveat is the part that varies
  most: it gains a whole sentence whenever the index returned near-misses. A
  card sized to its own content is tight in both cases.
- **ONE LINE IF IT FITS, TWO IF IT DOES NOT, AND NEVER A BROKEN SENTENCE.** The
  verdict is two sentences and reads as one: "120 US marks have this name. 46
  are live." A fixed 84px could not hold even the first half, so the headline
  wrapped to three lines with "name." stranded alone. Both shapes are tried in
  order — one line is preferred and gets its own lower floor (48px), because
  fitting the whole verdict is worth some size but not unboundedly; below it the
  two sentences take a line each at their own floor (56px), and only there does
  anything wrap. It wraps rather than clipping: a verdict Bird cannot fit is one
  it should still show whole.
- **THE ADDRESS CARRIES A QR, AND IT IS THE ADDRESS RATHER THAN A DECORATION.**
  A picture is forwarded, screenshotted and photographed off somebody's screen,
  and at each of those the typed link is the first thing to stop working — a
  camera cannot tap it. The code holds the same short URL the text does, hard
  against the right margin because that is where a camera hunts. The two are
  read by different things, so they carry different strings: the text drops the
  scheme nobody needs to see, the code keeps it, because a camera handed a bare
  string has nothing to open. `uqr` encodes it — zero dependencies, and it
  returns a matrix rather than an SVG, which is what a canvas wants.
- **AND IT IS SIZED BY ITS MODULES, NOT BY THE CORNER IT SITS IN.** A short
  share URL encodes to 31 modules, so `RHYTHM.qr` is a CEILING of 31 x 3px = 93
  and the painter takes the largest WHOLE number of pixels per module that fits.
  **The module has to be integral, and the y-position rounded**: a fractional
  grid anti-aliases every module edge into grey, and centring in the band lands
  on a half pixel whenever the two differ by an odd number.
- **THE FLOOR WAS FOUR PIXELS, AND FOUR WAS MEASURING THE WRONG THING.** A
  4.39px module on a fractional grid stopped decoding once the card was
  downscaled, and the conclusion drawn was that the code needed to be BIGGER —
  so the box went to 124 and the code became 3.3x the height of the wordmark
  beside it, the heaviest object on a card whose subject is a sentence. The
  fault was the grid, not the size. With the module integral and the position
  rounded, **3px decodes everything 4px did** — measured three times over with
  a decoder, at full size, at a 600px downscale and at the 400px a thread
  thumbnail shows. So 93 is 25% narrower and 44% less area than the 124 it
  replaces at no cost a decoder can see, and a measurement that says "make it
  bigger" is worth re-running against the thing it is actually blaming.
- **Two is the real floor and it sits below this one.** A 2px module scans
  nowhere, which would make the code decoration — and the rule above says it is
  the address or it does not belong on the card. A longer address drops to 2px
  rather than overflowing the box; every host a deployment realistically mints
  stays at 31 modules (v3 holds 42 bytes, so a 25-character host still fits),
  and `card.test.ts` pins the floored module across a short host and a long one.
  Lowering the error correction was tried and is WORSE: `ecc: "L"` buys 27
  modules instead of 31 and stops decoding at 600px, because at this scale
  module size dominates redundancy.
- **Drawn in the browser, on the tap.** The figures are already on screen, so
  rendering them reaches no network and spends nothing — and it works with the
  whole app offline. Minted on tap for the same reason the short code is: a PNG
  for every result somebody merely looked at is work nobody asked for.
- **`canShare({ files })` is the test, AND IT HAS TO BE ASKED ABOUT THE OBJECT
  ACTUALLY SHARED.** A platform that cannot attach a file rejects the WHOLE
  share rather than dropping the attachment, so offering the image blind would
  break sharing on every desktop. But Bird asked about `{ files }` and then
  shared `{ title, text, url, files }` — a different object — so a platform
  that takes a file BUT NOT ALONGSIDE A URL passed the test and then silently
  dropped the attachment. Observed on an iPhone: the sheet opened on the link,
  with no image in it, from a card that had drawn correctly, and the whole
  feature looked unbuilt.
- **A SHARE CARRYING A PICTURE DOES NOT ALSO CARRY A `url`.** Sending both asks
  the sheet to choose and iOS chooses the link, which is the one outcome the
  picture exists to prevent. Nothing is lost, and that is not a consolation —
  it is why the card is built the way it is: the address is printed across the
  footer and encoded in the QR beside it, so the link travels INSIDE the image
  and the `url` field was a second copy costing the first. `payload.ts` holds
  the rule, pure, with the platform's answer passed IN so it can be asserted
  without a share sheet; `payload.test.ts` requires the `url` key to be absent
  rather than merely undefined, because a key present and empty is still a key
  the sheet can prefer.
- **A PICTURE THAT WAS ASKED FOR AND NEVER DREW IS SAID OUT LOUD.** Falling
  through to the link silently leaves somebody unable to tell whether Bird chose
  that or whether the card broke. The share still happens — the link has never
  needed anything to work — and the toast says which of the two it was.

**FIVE OUTCOMES, AND NONE OF THEM IS A DEAD END.** Native sheet with the picture
attached · native sheet with the link alone · the picture saved to the device ·
clipboard · clipboard refused, so the link is shown selectable in a toast. A
share control that can leave somebody with nothing is worse than no share
control, and neither the shortener nor the card failing may take the share down
with it — a card that will not draw is not a failed share, the link still goes.

**THE CONTROL IS A QUIET GLYPH, NOT A RAISED ONE.** It shipped wearing § Design's
BEZEL — `border-strong` over the top-lit `control` gradient with
`shadow-control` — and that treatment means "this is the action on this
surface". A submit button and a PIN key are that; a share affordance is not. On
the landscape panel it put a 44px filled control against an 11px grey eyebrow,
so the heaviest object on the card was the one thing nobody came to the page to
press. The weight is the icon alone now: 16px at `muted-foreground`, in a 36px
box that is a TAP TARGET rather than a shape anybody is meant to see, with the
wash appearing only on hover and press. The profile header is the one exception
and states why — there it is the middle of three actions between two outline
buttons, where an unchromed icon reads as a control that failed to render.

**`Share`, not `Share2`.** The three-node graph is the abstract
share-to-a-network mark; the box-and-arrow is what every iPhone puts on the
control that opens the sheet this button opens, and it is the lighter of the two
at 16px.

**THE LINK IS MINTED ON TAP, NOT IN ADVANCE.** A code created for every record
somebody merely looked at is a table full of links nobody sent.

#### `/mark/$serial`

**A SHARED RECORD NEEDS A PAGE, NOT A MODAL.** The record sheet is state on
`MarkLandscape` — no URL, so there was literally nothing to share. The obvious
fix is a `?mark=` parameter on the landing page and it is the wrong one: it
drops a recipient into somebody else's search with a panel over it, and makes
them dismiss a sheet to reach a landscape they never asked for.

This route is possible now where it was not before. `/asset/{id}` resolves a
record out of its owner's PROFILE and a landscape mark has none — the dead end
the sheet was built to work around. `getMarkRecord` resolves a mark from the
SERIAL alone: no owner, no portfolio, no canonical id. A serial is exactly what
a shared link can carry. It renders the same `RecordedDetail` and
`StatusHistory` as the sheet and `/asset/$assetId` — three surfaces, one copy.

**THE RECORD LOADS ON THE SERVER, AND THAT IS WHAT MAKES THE LINK CARD NAME THE
MARK.** This page once carried a note saying the mark's words "are not available
at head time — the record is retrieved in the browser". That was true of the
arrangement rather than of the problem: a route `loader` runs during SSR, so the
record IS available before the head is written. The title is the mark's own
words with the serial standing in when there are none, and the description is
the register's facts — owner, status, classes — every one of them retrieved
rather than composed. `useMarkRecord` is seeded from the loader so the browser
does not fetch again what it was served with.

**It also shows the OWNER, which it never did.** `canonicalize` runs here with
no owner table — a serial lookup has no portfolio to resolve against — so
`recordedOwnerId` never landed and the line rendered nothing but the serial.
`MarkRecordResult.owner` carries the register's own spelling beside the asset,
and it links into entity resolution rather than asserting which company it
means.

#### `/patent/$applicationNumber`

The mirror of `/mark/$serial`, and it exists because a patent had no address of
its own: `/asset/{id}` resolves a record out of its owner's PROFILE, so a shared
patent link had to carry a `?from=` — and that route has no loader, so every
patent anybody sent previewed as "Record detail — Bird". The application number
is the patent's serial: the handle the register is keyed by, and what a link can
carry.

- **TWO ROUTES TO THE SAME RECORD, AND THE ORDER OF CONCLUSIONS IS THE POINT.**
  `GET /patent/applications/{id}` mirrors the assignment endpoint the adapter
  has called since it shipped, which is the strongest evidence available that
  the collection is keyed by that identifier — and it could NOT be confirmed
  from here. Probed without a key, every path under `/patent/applications/`
  answers `401`, including a deliberately invalid one, so the gateway
  authenticates before it routes and this file's own 401-means-exists rule
  cannot discriminate at that depth. The verified search endpoint stands behind
  it, and `absent` is claimed only when a request COMPLETED and found nothing:
  a 404 from the direct route is not enough on its own, because that is also
  what a route that does not exist returns. Both paths failing is `unavailable`.
  Telling somebody a real filing does not exist is the one outcome worth a
  second request to avoid.
- **IT TAKES A GRANT NUMBER AS WELL AS AN APPLICATION NUMBER, and the two are
  DIFFERENT SERIES.** A patent is cited by its grant number and never by its
  application number, so a lookup that only knew the latter answered "the
  register holds no application under this number" about a patent with a
  22-page published document — the register contradicted rather than consulted.
  Worse, `getPatentRecord` stripped every non-digit before the lookup saw it, so
  `RE47,533` arrived as `47533`, which is neither. `printNumber` keeps `RE`, `D`
  and `PP`; the ODP search asks `applicationMetaData.patentNumber` for a grant
  and `applicationNumberText` for an application.
- **THE PICTURE DOES NOT WAIT ON THE RECORD.** The published document is served
  by a different endpoint from the register lookup, so a page reached by a
  patent NUMBER shows the figure whether or not the register answered. A page
  that had the drawing in reach and printed only a sentence about a failed
  request would be describing its own plumbing where a reader wanted the
  invention.
- **THE NUMBER PRINTS AS IT IS CITED.** `RE47533` in the address is `RE47,533`
  in every citation of it, so `citedNumber` groups the digits back in threes
  after the series prefix — and calls it a "patent" rather than an
  "application", because printing one as the other is a small lie a reader
  checking Bird against a news story catches immediately.
- **`not-configured` IS AN OUTCOME THE MARK PAGE NEVER NEEDED.** US trademarks
  are live with no credential; patents need a key, so a deployment without one
  has to say the register was never asked. Printed as "no such application" it
  would be § Live sources rule 6 broken on a page somebody arrived at from a
  link.
- **A PATENT TITLE IS SET AS PROSE, NOT IN THE DISPLAY SERIF.** § Design puts
  the serif on a mark because a mark IS a name — three words, the thing itself.
  "Adaptive physical downlink control channel (PDCCH) monitoring" set that way
  is five lines of decoration before a single fact. `link-preview-guards`
  asserts the `h1` carries no `display` class.
- **The next step it offers is the HOLDER, not the name.** A mark page offers
  "every US mark reading this", because a mark is a name others may also hold; a
  patent title describes one invention and searching the register for it answers
  nothing. What a reader wants next is the rest of that applicant's portfolio.
- **AND A PATENT ROW OPENS A SHEET, NOT THIS PAGE.** `PatentRecordSheet` is the
  mirror of `RecordSheet`, for the mirror of its reason: a link here is a
  correct destination and the wrong gesture, because somebody reading down a
  hundred of an applicant's filings is comparing them against each other and
  navigating away costs them their place in a list they cannot cheaply
  re-reach. That is the correction the mark landscape already made against
  opening TSDR in a tab. This page is still where the sheet's share control
  points, so nothing about the shareable address changes.
  - **The header renders from the ROW, the panels from the fetch**, so a lookup
    that fails still leaves a sheet stating what the list knows.
  - **One sheet per PANEL, not per row.** A hundred rows would mount a hundred
    portals to have at most one open; the open row is kept while the sheet
    closes so it is not emptied mid-slide.
  - **`not-configured` is one of its four sentences**, which the mark sheet has
    no equivalent of — a keyless deployment says the register was never asked
    rather than that the application does not exist.
  - Stretched-target pattern: the title is the control and its `::after` covers
    the row, so the accessibility tree sees one per row and the applicant sits
    on `z-10`, because nesting a link inside a button is invalid.
- **THE KIND APPEARS ONLY WHEN THE REGISTER STATED ONE.** "Kind not stated" was
  printed on every row of a hundred — an ungranted application outside series 29
  names none, which is the ORDINARY case — so a column said nothing a hundred
  times over. The panel's coverage line already counts how many could not be
  told apart.

#### The picture on the card

**EVERY LINK PROP HAD EVER MINTED PREVIEWED WITH NO IMAGE AT ALL.** Measured on
the deployment: `og:image` was emitted as the ROOT-RELATIVE `/og.png`, and
iMessage, WhatsApp and Slack all refuse a relative one. This file's own comment
had guessed that a relative path is "what most — but not all — crawlers
resolve"; the guess was wrong for every client this product is actually shared
in, and the fallback was silent, so the setting looked fine and the feature was
simply absent.

**AND `VITE_SITE_URL` WAS A SETTING NOBODY COULD SET.** `VITE_` values are
substituted into the bundle at BUILD time and Lovable supplies configuration as
RUNTIME secrets — § Supabase's oldest defect, arriving at the link previews.
`requestOrigin()` in `site-origin.server.ts` reads the host the request actually
arrived at, so nothing has to be configured and nothing can go stale. The
variable is still honoured as an override; it is no longer needed.

- **The Host header is VALIDATED, not trusted.** It is supplied by the caller,
  and it decides what the page says its own card lives at — which is the open-
  redirect shape § Sharing a result spends three separate checks preventing. One
  grep-able rule beats deciding case by case that a given one is harmless.
- **`og:url` is the PAGE's address, not the site's.** It was the bare origin
  when it appeared at all, so every shared record advertised the front door as
  its canonical URL.
- **THE ORIGIN IS RESOLVED PER ROUTE, and `matches` is why.** A child route's
  `head` gets its own `loaderData` and a `matches` array — and the matches carry
  no loader data at all: measured, every entry came back
  `{ id: "__root__", loaderData: undefined }`. So a route that needs a card
  resolves the origin in its own loader, which costs nothing on either side.
- **`cardUrl` returns `undefined` rather than a relative URL**, so a page with
  no origin keeps the root's card instead of quietly restoring the bug.

**AND THE CARD NOW SHOWS THE RECORD, WHICH IS THE POINT OF HAVING ONE.** A
record sent in a message is decided on from its preview, so a card showing
Bird's front door said nothing about the mark or the invention it pointed at —
the same argument § Sharing a result already makes for the landscape card. A
mark's card is USPTO's own drawing; a patent's is the published figure.

- **`/og/mark/{serial}.png` and `/og/patent/{number}.png` are REAL ENDPOINTS,
  served from `src/server.ts` before the router.** Everything else Bird asks of
  its server goes through `createServerFn`, which speaks JSON to code already
  running. A scraper runs no code: it reads `og:image` and makes one ordinary
  GET, so this has to be a URL that answers with image bytes.
- **EVERY FAILURE STILL LEAVES A PICTURE.** A card whose image 404s renders with
  no image — the exact fault this fixes — so a mark with no drawing on file, an
  unpublished application and a source that could not be reached all redirect to
  Bird's own card. The redirect is cached for five minutes rather than a week:
  the reason is usually an unreachable source, which is worth retrying sooner
  than the picture itself.
- **The card is 1200x630, always**, so the `og:image:width` and
  `og:image:height` the root declares stay TRUE whichever image a page points
  at. A record card and the default card are interchangeable.
- **LETTERBOXED, NEVER CROPPED.** Cropping to fill would cut the top off a tall
  device mark, which is the one thing a picture of somebody's trademark must not
  do.
- **It is a register picture, not a composition.** No text is drawn on it: the
  card's own title and description already carry the register's words, and
  drawing type would mean shipping a font rasteriser to a runtime with no
  canvas.
- **Cached hard** — a week at the edge, a day in a browser. A patent card pulls
  the whole published document and decodes two pages of it, and a mark's drawing
  is the drawing that was filed. Neither changes.

**`image/png.ts` IS THE ONE PNG CODEC, and the encoder moved rather than being
copied.** It was written for the patent thumbnails; a card needs exactly the
same thing — § One logo runner, not two, noticed this time before the second
copy existed. Three things about the decoder:

- **It reads ONLY what USPTO actually serves, measured rather than assumed.**
  Every TSDR drawing sampled is 8-bit and non-interlaced, greyscale for a word
  mark and RGB for a device. Palette, alpha, 16-bit and Adam7 are REFUSED: a
  decoder that half-handles a format produces a plausible wrong picture, and a
  wrong drawing on a forwarded card is a claim about somebody's brand.
- **COLOUR IS KEPT.** Two sampled device marks are genuinely coloured — 22% and
  61% of their pixels carry a hue — so flattening to grey would publish a brand
  in the wrong colours.
- **The fixture uses all five row filters**, which is why it is a real capture:
  a PNG written by Bird's own encoder only ever uses filter 0, so a round trip
  through it would prove almost nothing. `tsdr-wordmark.png` carries 86 rows of
  Up, 15 of Paeth, 5 of Sub, one Average and one None.
- **`resample` box-averages DOWN and interpolates UP**, and the boundary is
  where it bit: the branch tested `>= 1`, so a resample shrinking one axis while
  leaving the other alone took the averaging path for an axis it was meant to
  interpolate. `fitOnto` scales both axes together, so only the 1:1 case was
  ever wrong — which is exactly where it is hardest to notice.

#### What a link preview shows

**A SCRAPER DOES NOT RUN JAVASCRIPT, AND EVERY SHORT LINK PROP HAD EVER MINTED
PREVIEWED AS THE FRONT DOOR.** `/s/{code}` resolved in the BROWSER and then
navigated — correct for a person, invisible to everything else. iMessage, Slack,
WhatsApp and Twitter each fetch the URL once and read the HTML, so they saw the
resolver page and fell through to the root's `og:title`: "Bird — research and
quantify intellectual property", whatever the link actually pointed at.
Measured on the deployed app, `/s/fyqmqp` answered `200` carrying the landing
page's own card.

- **The resolver REDIRECTS from a loader.** `throw redirect({ href })` during
  SSR makes the server answer `307`, which every scraper follows, so the card
  comes from the DESTINATION. It is also simply faster for a person: no round
  trip after the page has drawn, and no "Opening the shared link…" in between.
  A code that resolves to nothing still falls through to the component that says
  so — never a redirect to `/`.
- **`og:title` is the tag that matters, not `title`.** The resolver set a
  `<title>` and nothing else, so the tab said one thing and the card said
  another. A route that overrides only `title` inherits the root's `og:*`.
- **A shared SEARCH is titled by its term**, from `?q=` in the URL, so it costs
  no request. It stops short of a count: the counts are retrieved in the browser
  and a card must not promise a number it has not read.
- **A bare `/` keeps the product's own card.** The landing page is the one link
  where the front door IS the subject.

`link-preview-guards.test.ts` pins all of it, including that the browser-side
`useNavigate` is GONE rather than merely bypassed — left in place it would still
work for a person and still leave the card wrong, which is the failure that
hides.

#### Where the control lives

Five surfaces, one component, and each shares the thing on screen rather than a
snapshot of it: the record sheet and `/mark/$serial` share `/mark/{serial}`, the
landscape shares `/?q={term}`, and a profile shares `/profile/{id}`.

**`/asset/$assetId` WAS THE ONE RECORD SURFACE WITH NO SHARE CONTROL, and the
reason it was skipped is the reason it needed one most.** That page resolves an
asset out of its OWNER'S PROFILE — no register offers "fetch one record by
Bird's canonical id" — so `/asset/{id}` alone is not a link that works, and the
obvious share would have handed somebody a URL landing on "Record not found".

- **A US MARK SHARES `/mark/{serial}` INSTEAD, and that is strictly better where
  it exists.** The serial is the handle the index actually keys on, so that
  route needs no owner, no portfolio and no `?from=` — and it loads on the
  SERVER, so the link previews with the mark's own words rather than Bird's
  front door. Verified: the trademark record page shares `/mark/99897981`.
- **Everything else shares THIS path with its `from`**, which is the link that
  really resolves. It is the only shared path carrying a query string, and the
  encoded owner key inside it contains a colon — the character `isShareablePath`
  exists to police — so `links.test.ts` pins both that it is accepted and that a
  scheme at the START is still refused.
- **A patent shares `/patent/{applicationNumber}`**, which is the same move for
  the same reason — see § `/patent/$applicationNumber`.
- **THE CONTROL SITS TOP RIGHT, LEVEL WITH THE EYEBROW**, which is where
  `/mark/$serial` and `/patent/$applicationNumber` already put it. It arrived
  under the status chip beside a "View entity" button — a different place on the
  one page a reader reaches those two FROM, for no reason other than what
  happened to be in that row already.
- **AND THE "VIEW ENTITY" BUTTON IS GONE, because the back link is the same
  control.** `← Back to FITSTAR PRO INC.` and `View FITSTAR PRO INC.` sat about
  100px apart and went to the same profile: a repeated fact, and the wordier
  copy of it. Its removal takes the `basis-72` guard with it — that existed
  because the button squeezed the title block to roughly a chip's width,
  stacking the chips one per line and breaking the mark name across four, and a
  36px glyph cannot do that. A shared
  search RE-RUNS against the register — which is the honest destination, because
  Bird holds no stored copy of what a search returned and a link claiming to be
  one would go stale silently.

**The old `/share/$token` route stays; `createShare` is gone.** Nothing mints a
device-local token any more, so a second broken sharing path cannot be wired up
again by accident — but a token already sitting in somebody's browser is a link
that did work for them, and breaking it would regress the one case the old
design served.

### Accounts: a username, a password and a PIN

**NO EMAIL ADDRESS IS COLLECTED, SHOWN OR SENT, ANYWHERE.** The whole surface is
a username, a password, and an optional per-device PIN. `identity.ts` is the
pure rules, `account.ts` the four operations, `pin-vault.ts` the sealed session.

- **Supabase Auth has no username-only provider**, so an address is DERIVED:
  `capemount` → `capemount@prop.internal`. Sign-in computes the same string
  sign-up did, locally. The usual workaround is a username→address lookup table,
  and that table has to be readable by an anonymous request — you need it BEFORE
  you are signed in — which makes every username in the system public. Deriving
  removes the table and the exposure with it, and Supabase still owns password
  hashing, rate limiting and sessions: the parts worth never hand-rolling.
- **`.internal`, not `.invalid`.** `.invalid` is the more obvious RFC 2606
  choice and was the first attempt: Supabase's own validator rejects it with
  `email_address_invalid`, so every signup failed. `.internal` is reserved by
  ICANN, will never be delegated, and passes validation — verified live.
- **"Confirm email" must be OFF on the project, and signup DETECTS it.** With it
  on, Supabase creates the user, tries to mail a confirmation link to an address
  that can never receive one, and returns no session — so nobody can ever finish
  signing up, and it looks like success. `signUp` checks for a user with no
  session and says exactly that.
- **There is no password reset, and the screen says so BEFORE the password is
  chosen.** Nothing can be mailed to somebody whose address Bird does not hold.
  That is a real consequence of collecting no email and belongs above the fold,
  not in a support page after the fact.
- **The PIN never leaves the device and reaches no server.** It seals the
  REFRESH TOKEN in `localStorage` (`pin-vault.ts`); unlocking decrypts that and
  exchanges it for a live session. So there is no PIN anywhere to disclose and
  no endpoint to attack — only that blob, in that browser. It is six digits, and
  `isWeakPin` refuses repeated digits and straight runs: not theatre standing in
  for a rate limit, but because whoever is holding the phone tries `000000`
  first.
- **A wrong PIN and a tampered vault are indistinguishable by construction**, so
  the message never says which. A refresh token Supabase REJECTS drops the vault
  — that session can never work again — but a request that did not COMPLETE must
  not, or a phone in a lift destroys a good PIN.

Verified against the live project through Bird's own derivation: signup issues a
session (so confirmation is off), a duplicate answers `User already registered`,
a wrong password answers `Invalid login credentials`, the refresh-token exchange
behind a PIN unlock succeeds, a saved profile round-trips under RLS, and an
anonymous key reading `prop_saved_profiles` is refused outright.

#### The screen

**ONE SCREEN, TWO WAYS IN.** Log in / Sign up as a full-width segmented control,
a username, a password, and — when this device has a sealed session — the PIN
pad underneath. The password path submits on the button, the PIN path submits on
its final digit, and neither hides the other.

- **The PIN used to be a screen of its own that REPLACED the password form**,
  with a "use a password instead" link to get back. Two screens for one question
  — how do you want to get in — and the second hid the answer most people would
  give on a device they had not used before.
- **The pad appears only when it can do something.** A PIN here unseals a
  refresh token stored in THIS browser, so on a fresh device there is nothing to
  unseal. Rendering it unconditionally would be a control that cannot work,
  which is a request that never ran wearing a different hat. It is hidden on the
  sign-up tab for the same reason.
- **THE PASSWORD IS REPEATED ON SIGN-UP, AND CAN BE READ BACK.** Every other
  product falls back to a reset mail; Bird holds no address, so a password
  mistyped once on a phone keyboard is an account locked before anyone reaches
  it. The confirmation field and the eye toggle are not friction here — between
  them they are the only correction the design leaves available. The rule
  (`PASSWORD_MIN`) lives in `identity.ts`, because it was the literal `8` in the
  check and the literal `8` in the message explaining the check.
- **ONE PIN PAD, NOT TWO.** `PinPad.tsx` is used by `/account` and `/aaravos`.
  They were separate and had already drifted — the operator's keys are 64px with
  the raised-control bezel and a spring press, the account screen's were ~52px,
  flat, with no press feedback — so § Design's rules about a pad were written for
  one and simply absent from the other. The LENGTH is a Bird, because four
  digits for the operator and six for an account is the only difference either
  actually needed.
- **NO WORDMARK ON THE PAGE, because the masthead already prints one.** All four
  states printed a second one eight pixels below it — the landing page's
  duplicate-wordmark bug arriving on an interior route. Here the masthead is
  also the way back, so it is the copy that stays and the heading takes the
  page-level slot. `home="none"` is only for a page whose HERO is the wordmark,
  which is the landing page and nothing else.

#### Why accounts were dark, and the rule that keeps them lit

**THE ACCOUNT LAYER REPORTED ITSELF UNCONFIGURED ON A DEPLOYMENT THAT HAD IT.**
`/account` printed "Accounts are not configured here" and the menu toasted the
same sentence — from `isAccountsConfigured()`, which reads BUILD-TIME `VITE_`
values only. Lovable supplies configuration as RUNTIME secrets, so those are
empty in the bundle on a project that is configured and working. `ensureClient`
already existed to solve exactly this for the logo allowance and the design
index; the account layer was deliberately left synchronous "for the dormant
account layer", and stayed dormant because of it.

That is this codebase's oldest failure arriving at the last feature that had not
met it: **a request that never ran, presented as a finding** — here as a
sentence telling somebody the product does not have accounts.

- **`configuredState()` has FOUR states and only one is "no".** `checking` (the
  server has not answered — claim nothing, render a `PendingBar`), `ready`,
  `absent` (asked, and this deployment genuinely has none), `unreachable`
  (asked, and the request did not complete — offered a retry, never printed as
  `absent`). `client.test.ts` pins the distinction.
- **Concurrent callers share ONE request.** `runtimeConfig` is set only when the
  answer ARRIVES, so every caller starting before then asked again — the account
  page alone fired three identical lookups on mount. The in-flight PROMISE is
  what has to be shared, not the result.
- **A FAILURE HAS TO SAY SOMETHING, AND THIS ONE SAID NOTHING AT ALL.**
  supabase-js REJECTS on a transport fault, and the rejection escaped
  `submit()`'s floated promise: no toast, no message, the button simply
  re-enabled. On a login form that reads as the password being silently wrong.
  Observed, not theorised — a browser that could not reach the project produced
  exactly that. `attempt()` catches it; `readableError` also matches the
  transport wording supabase-js returns as `{ error }` rather than throwing,
  because the generic fallback blames the user's input for the network.
  **"Load failed" is in that list because it is Safari's wording**, and this
  product is used on a phone.
- **`saved-profiles.ts` documents that it never throws, and now does not.** The
  header promised `undefined`/`false` so a caller falls back to local storage;
  that held for a Supabase `{ error }` and not for a transport fault. A pinned
  profile is a convenience — losing the sync must never become an error on a
  screen nobody asked about.

### The logo-search allowance

`prop_logo_searches`, claimed before anything is spent. Every other search in
Bird reads a public register and costs nothing; this one spends a metered call
to read the image and another per comparison, so a ceiling is what makes it safe
to offer.

**No login, for the duration of the beta.** Nothing else in Bird requires one,
and an account bounds the wrong thing anyway: it limits each PERSON, when what
needs bounding is the TOTAL. So the ceiling is GLOBAL — a rolling 24-hour cap
across everyone — which needs no identity to enforce. Accounts EXIST now (see
§ Accounts) and this ceiling still does not consult one: signing in is for
keeping saved research across devices, never for buying an allowance.

**NOTHING LIMITS A VISITOR, and nothing on screen mentions a limit.** A soft
per-browser cap of five sat under the global one as courtesy; it was reached in
a single sitting of testing the feature, which is the wrong thing to happen on
the screen Bird is being shown for. It is removed, not raised. `client_key` is
still RECORDED so usage can be read back — it simply refuses nobody.

**The one remaining ceiling is a runaway-bill backstop, not a ration**, and that
distinction decides how it is presented. Every other search reads a public
register and costs nothing; this one spends a metered call per image and another
per comparison, on a public page with no login, one loop away from spending
without limit. So it sits far above anything a person reaches by using the
product and is deliberately SILENT: a limit nobody meets is not a fact a reader
needs, and the refusal explains itself if it is ever hit. Never add a "checks
left" line back — if the number ever gets low enough to be worth showing, the
number is wrong.

**Ceilings are constants inside the SQL function, never arguments.** They were
parameters once, which made the whole allowance decorative: every caller is
anonymous and holds the publishable key, so any of them could pass a limit of
999999 and claim without bound — refusing only the people who did not think to
ask for more. A `security definer` function callable by `anon` must treat every
argument as hostile. Raising the number does not change that, so the number
stays in the function body.

**The claim is atomic and the table has no RLS policies at all.** Both functions
run as owner and are the only door; granting `anon` direct INSERT would let any
visitor forge the counter, and SELECT would expose one browser's usage to
another.

**AND "THE ALLOWANCE COULD NOT BE CHECKED" WAS COVERING TWO OPPOSITE FACTS.**
Every upload refused with that sentence, and it is what `claimSearch` returns
for anything at all: a request that never completed, and Postgres answering
that there is no such function. One is fixed by trying again and the other by
applying a migration, and the screen could not tell a reader — or an operator —
which. `no-counter` is its own refusal now, reading the SAME PostgREST code
list the watch store reads: `store-outcome.ts` moved out of `services/watch/`
the first time a second caller needed it, because writing that list twice is the
defect this codebase has already paid for in two logo runners, two saved-record
lists and two PIN pads.

**AND THE PANEL'S OWN COUNT COULD NOT CONTRADICT IT, WHICH IS WHY IT MISLEADS.**
`logoSearches` is read with the SERVICE key straight off `prop_logo_searches`,
while a visitor claims through `prop_claim_logo_search` with the PUBLISHABLE
one — different doors, and only one of them was broken. So a deployment missing
the function printed a healthy figure on `/aaravos` directly above a feature
refusing everybody. `prop_logo_allowance_health()` is the other door: the
function, the `anon` grant, the table and its SHAPE, each of which refuses a
visitor identically and needs a different repair. It reads the catalogue through
`to_regprocedure` — which answers null rather than throwing for a name nothing
holds, so the check survives the very absence it reports — and it writes
nothing, because claiming is a WRITE and a diagnostic that spends the allowance
it is inspecting is not a diagnostic. That is the same rule that keeps
`check-deployment.ts` away from it.

**THE SHAPE IS THE ONE WORTH KNOWING ABOUT.** `0003` created the signed-in
table — `user_id not null`, no `client_key` — and `0004` drops and recreates it
for anonymous use. A project holding the older shape has a table that exists and
that an anonymous claim can never write to, which from a browser is
indistinguishable from a function that is missing.

**An unreadable counter refuses, never assumes an allowance.** Reading a failed
check as "plenty left" turns an outage into an unbounded bill; refusing costs a
visitor one retry. The table stores no image and no result, only that a search
happened.

### Two live behaviours the adapter absorbs

- A search matching nothing answers **`404 "No matching records found"`**, not an
  empty set. It must not surface as an error.
- Status text is the real prosecution vocabulary, not the seeded set. Unmatched
  text buckets as inactive, which would report live applications as dead rights;
  `uspto-status-vocabulary.test.ts` pins the normalizer to the register's actual
  list. Extend `STATUS_RULES` when the live smoke test reports an unknown.

`bun run test` stays offline. `uspto-patents.live.test.ts` skips unless
`USPTO_ODP_API_KEY` is set — run it deliberately after changing the adapter.

## Deferred integrations

International adapters are **not** implemented — EUIPO, UKIPO and WIPO. Every
screen that would otherwise imply coverage says so instead. `ports.ts` defines
the interfaces; `README.md § Integrations` records what each one needs. Do not
add API keys to client code, and do not add scraping — with three bounded
exceptions, every one of which takes STRUCTURED FACTS out of a page and never a
sentence: § What an article cites, which retrieves a page the reader pasted and
takes register identifiers out of it; § What the file says was asked, which
retrieves USPTO's own status view for a serial Bird already cites and takes the
prosecution-history table out of it; and § What the letter set out, which
retrieves USPTO's own office action for an action that file already names and
takes the register's own issue list, section headings and statutory citations
out of it. **The third is the one that most looks like an exception and is not:
what it reads is a controlled structure the register wrote about itself, and
the paragraph of argument sitting between those headings is never read,
shortened or shown.**

Also deferred: a production database. A server-side share store and
authentication were both on this list and are now built — see § Sharing a result
and § Accounts.

**Do not reintroduce seeded data.** If a screen looks empty, that is Bird
correctly reporting what the registers returned. Fix it by widening real
coverage or by stating the gap — never by shipping records nobody filed.

## Out of scope — do not build

USPTO account login · browser automation or extensions · automated form filing ·
automated signatures · payment collection or card handling · Mercury Agent Cards ·
automatic submission · an attorney marketplace · **subjective
portfolio-strength, monetary-valuation, legal-risk or registrability scores**.

Each turns on evidence Bird does not hold, and each is a conclusion someone
could be harmed by relying on. No amount of caveat makes "this mark is
registrable" safe to compute here.

**Portfolio strength came off this list once and went back on**, and the round
trip is worth keeping. A 0-100 score with bands was built, shipped and then
removed, because the number had no REFERENT. Every other figure on a profile
page does: "ownership clarity 83%" means 83% of canonical assets have exactly
one resolved recorded owner and no unresolved conflict, and a reader can count
it. "64 / 100, Established" meant nothing in particular, and the band
thresholds were invented.

The safeguards made it worse rather than better. Requiring each factor to cite a
figure sounded rigorous, but the citations were figures already on the page,
restated — so the panel read as though the score were derived from evidence when
the evidence was decoration and the score was a guess. In the same card style at
the foot of a column of traceable metrics, it borrowed their credibility. An
openly subjective score would have been more honest than one dressed as a
measurement.

**What a model adds here is READING, not rating — see § Portfolio reading.**
Only data completeness, ownership clarity and source confidence are acceptable
scores, and only because their calculation is stated on screen.

### A record page

- **A PATENT TITLE IS A SENTENCE, NOT A NAME.** "Computing platform and method
  for providing interoperability between distinct payment platforms" ran to five
  lines of display serif — a whole phone screen before a single fact. § Design
  puts the serif on TITLES because a serif in dense material reads as
  decoration, and the reason it works for CAPITAL ONE OFFERS is that a mark IS a
  name. A specification title is prose and is set as prose. One conditional, not
  two components, and the rule is about what a title IS rather than which route
  renders it.
- **Recorded detail never restates the header.** "Official title / mark"
  repeated the h1 verbatim, "Asset type: Patent" repeated the eyebrow and
  "Normalized status: pending" repeated the chip — three of the first four rows.
  Same rule as the profile header: a line earns its place by saying something
  the reader has not just read.
- **AND "SOURCE-NATIVE STATUS" SAID IT A THIRD TIME, ON EVERY RECORD.** The
  block rendered unconditionally, so the ordinary record — one register, and
  wording that normalizes to the same word — carried "USPTO Trademark Register:
  Registered" and "Normalized to registered" directly under a pill reading
  **Registered**. The header had already run that wording through `statusAdds`,
  which is the rule that decides how much of it is worth printing, so this was
  one fact stated three times — plus a sentence ("a terminal status reported by
  any register is never presented as active") that is true of every record Bird
  has ever shown and therefore says nothing about the one in front of you.
- **WHAT IT IS ACTUALLY FOR IS TWO REGISTERS DISAGREEING**, so it is GATED
  rather than deleted. `nativeStatuses` carries one entry per contributing
  source record — invariant 6 — so an asset deduplicated across two registers
  has two wordings and `resolveStatus` picks one. That is worth a block: the
  pill can only show the resolved answer, and which register said what is the
  evidence behind it. Nothing produces that shape today and it renders nothing
  until something does, which is the enforcement point `isDemo` already is.
  `record-surface-guards.test.ts` pins the gate, so it cannot come back
  unconditional.
- **AND THE QUALIFIER IS NOT LOST ON THE ORDINARY RECORD.** All five surfaces
  print the register's own wording through `statusAdds` on their HEADER —
  "Registered · Renewed Post Reg.", "Abandoned · Failure to Respond" — and
  nothing when it adds nothing. The normalization RULE lives in § Why this
  status, keyed on this record's own code rather than stated as a constant.
- **A GOODS AND SERVICES RECITATION IS THE LONGEST THING ANY REGISTER
  PUBLISHES, and it was rendered whole.** STAY TOONED's runs to 4,719
  characters — every class of clothing, every kind of broadcast — so the record
  page was one eyebrow, four short fields and then a wall of text taller than
  everything else put together, with the status history and the landscape link
  stranded past the bottom of it. Measured: 3,509px, of which the recitation was
  most. `LongText` clamps it to six lines and the page is 1,394px.
- **TRUNCATED, NOT COLLAPSED, and the difference is what a reader gets for
  free.** A closed disclosure says only that there IS a recitation; six lines
  say what it starts with — "Clothing, namely, tops, bottoms, shirts…" — which
  is usually the whole answer to what the mark covers. The recitation is a legal
  boundary rather than something anybody reads top to bottom.
- **The toggle is assumed NECESSARY until measurement says otherwise.**
  Rendering it only after measuring would leave a clamped value with no way out
  of the clamp on the server and on the first paint — text that looks complete
  and is not, which is this codebase's recurring failure wearing a new hat. The
  wrong way round costs a redundant "Show all" on a value that was already
  whole; this way round costs a register value nobody can read. It is MEASURED
  rather than counted in characters, because the same string wraps to three
  lines on a desktop and nine at 320px.
- **A long value takes the width.** Six CPC codes or a goods-and-services
  recitation cannot live in a right-hand column; in the old two-column grid they
  wrapped against a label that had scrolled out of sight. Short values stay on
  one line with their label.

#### Why this status

`status-explanation.ts` is pure — the tables, the windows, the caveats;
`StatusExplanationPanel` in `RecordDetail.tsx` renders it, folded, on all five
record surfaces. It answers the question a record page raised and left hanging.

**THE PAGE STATED A FACT AND ANSWERED NOTHING.** Mark "V", serial 88867949:
"Abandoned — Failure to Respond", filed 10 April 2020, abandoned 30 August 2021. Every word retrieved and true, and a reader looking at it still cannot
tell what happened, whether anybody decided the mark was unregistrable, or
whether the register allows anything from here. The answer was never in the
record — it is in the register's own procedure, which USPTO publishes.

- **IT IS AUTHORED AND CITED, NEVER GENERATED.** Every sentence is written
  against a rule named beside it — 37 CFR, 15 U.S.C., TMEP, EUTMR. A model
  asked "why was this abandoned?" writes a fluent paragraph about a file it has
  not read, and a deadline it invents is indistinguishable from one the statute
  sets until somebody misses it. Same discipline `tm-status-codes.ts` already
  applies to the labels: the register's vocabulary is a table, not a guess.
- **KEYED ON THE CODE, WHICH IS WHY THE CODE IS NOW CARRIED.**
  `SourceRecord.nativeStatusCode` and `IpAsset.nativeStatuses[].code` are
  invariant 6 in its ordinary form, and the code is the more useful half of the
  pair: USPTO's procedure is keyed on the number. `602` IS "the response period
  ran out under 37 CFR 2.65(a)"; "Abandoned — Failure to Respond" is that
  sentence's summary and cannot be matched back to the rule with confidence. A
  code with no entry falls to its documented RANGE, a record with no code falls
  to the normalized status, and each step SAYS which it took — a general
  explanation offered as a specific one is this codebase's oldest failure in a
  new coat.
- **IT DESCRIBES PROCEDURE AND NEVER ADVISES.** "USPTO publishes a petition to
  revive under 37 CFR 2.66, filed within two months of the notice of
  abandonment" is a fact about the register. "You should petition to revive" is
  legal advice on evidence Bird does not hold, and § Out of scope forbids it as
  it forbids saying whether this mark was registrable or what it is worth. A
  route whose window has CLOSED still prints: "this cannot be revived any more"
  is the most decision-relevant sentence on the panel and hiding it would be
  the worst kind of tact. `status-explanation.test.ts` scans every reachable
  record shape for the vocabulary of recommendation and of the refused scores,
  because copy added later in good faith slips past a reviewer's eye.
- **AND IT DOES NOT SHOUT.** This file writes its emphasis in capitals and the
  first draft carried the habit onto a customer's screen — "ABANDONMENT HERE IS
  THE CLOCK RUNNING OUT" in a panel where every other sentence in Bird is
  sentence case. Emphasis belongs in the word order. The guard allows `USPTO`,
  `TMEP`, `EUTMR`, `EUIPO` and `CFR` and nothing else.
- **A DEADLINE IS COMPUTED FROM A DATE ON THIS RECORD AND SAYS WHAT IT MEASURED
  FROM.** The statute measures revival from the date USPTO issued the NOTICE of
  abandonment; the index publishes the date the abandonment was RECORDED, which
  is close and is not the same date. So a window names its anchor, says when
  Bird used a stand-in, and shows the arithmetic. Inventing the missing anchor
  would produce a confident wrong deadline. A window whose anchor is absent is
  omitted rather than measured from something else.
- **A REPEATING WINDOW ROLLS FORWARD.** A renewal is not one deadline, it is
  one every ten years — so a 1998 registration still live has had two and has a
  third coming, and printing the first would tell its owner their window closed
  in 2008. True, useless, and it reads as the registration being in trouble.
- **AND MONTHS ARE CALENDAR MONTHS, IN BOTH DIRECTIONS.** Adding them clamps to
  the end of a short month, or 31 December plus two lands in March. Counting
  them by dividing elapsed days by 30.44 put 10 April 2020 to 30 August 2021 at
  "1 year, 5 months" — a month past where a reader counting on their fingers
  lands, and this span is printed beside two dates they can see.
- **A ROUTE OUT OF A STATE THE RECORD IS NOT IN IS NOT A ROUTE.** "The register
  does not reinstate this" shipped on live registrations, where "this" is a
  cancellation that has not happened — a dead end printed under a healthy mark.
  It belongs on the cancelled and the expired; the fact a live registration
  needs is folded into the maintenance route that could cause it.
- **THE REGISTER'S OWN WORDS ARE A QUOTATION, SO THEY ARE QUOTED.**
  "Abandoned — Failure to Respond · USPTO status code 602" was set as one grey
  sentence with the code trailing off the end of the line, on a panel whose
  whole subject is that phrase. It is the one thing here Bird did not write, so
  it is the one block that is quoted: bone ground, no border, making it the
  only tinted surface in the panel, with the attribution under a hairline the
  way a citation sets. The code is named only when the explanation was keyed on
  one — a label with nothing after it is an unchecked thing printed as an empty
  one.
- **A LEAD, THEN THE WORKING.** It shipped as three paragraphs at one weight
  and one colour, which gives a reader nowhere to land: the finding and the
  background look equally important, so the eye starts at the top and reads
  everything or gives up. `StatusExplanation.lead` is one sentence at reading
  size — "This ended on a deadline, not on a decision" — and the rest drops to
  muted. It is `verdictLines`' rule arriving one panel over.
- **AND A LEAD MAY NOT RESTATE THE PARAGRAPH UNDER IT.** Authored per entry
  only where the first paragraph is too long to be a headline; elsewhere the
  first paragraph IS the lead and is not printed again below itself. That
  defect reads perfectly well in isolation and is only wrong beside the
  sentence it repeats — which is exactly what an author editing one entry
  cannot see — so `status-explanation.test.ts` measures the word overlap
  across every reachable entry. It caught five on its first run.
- **A ROUTE IS A ROW, AND ITS WINDOW IS A CHIP.** "This window closed 30
  October 2021" was the fourth line of a paragraph, and it is the single fact a
  reader is hunting for: can I still do this? `windowChip` puts it on the title
  line, so scanning and reading are two passes over the same card, and the
  arithmetic sits under a hairline in the card's own foot. A FUTURE window
  carries its YEAR rather than a word, because "not yet" tells a reader nothing
  they cannot already see.
- **ONLY A CLOSED ROUTE DIMS.** A maintenance filing due in 2029 is a real
  obligation on a live registration, and muting its title because the window
  has not opened yet reads as "unavailable" — the opposite of what it is.
  Closed is the one state that has stopped being a route; open against not-yet
  is carried by the chip's fill instead.
- **AND THE REPLY BLOCK ATTACHES TO THE ROW IT EXPLAINS.** It was a bordered,
  tinted card floating under the timeline with nothing tying it to the final
  refusal above — the same detachment `CollapsiblePanel` had to fix when a
  disclosure's body was a separate panel beneath its own header. A hairline
  stem and an indent say "this is a note on that line". It is deliberately NOT
  the bone surface: exactly one block on this panel is the register speaking.
- **NO HUE ANYWHERE IN THE PANEL.** Green, yellow, black and grey already mean
  registered, pending, dead and undetermined on the same screen, and a fifth
  meaning would blunt four that carry register facts. An open window takes
  WEIGHT and the state sentence takes the ink, while the arithmetic behind it
  stays muted — the rule the research steps already follow.
- **AND WHAT THE RECORD'S OWN DATES ADD IS NOT WHAT THE HISTORY ALREADY SAYS.**
  The status history prints the events; repeating them here would be the
  profile header's duplicate-name defect in a new panel. What it cannot show is
  the SPAN between them and what is missing from between them — "no office
  action is dated on this record" is a fact about what a register SEARCH
  returns, which is exactly what this panel is for, and it is the difference
  between "Bird cannot find it" and "it is not in a record of this kind".
- **`limits` IS NEVER EMPTY**, the rule `PortfolioReading` already follows: the
  caveat is what keeps a general explanation from reading as a finding about
  this particular record.
- **AND IT IS ON THE SURFACE GUARD.** `record-surface-guards.test.ts` holds the
  list of the five, so a sixth surface is the moment somebody decides whether
  it explains its own status rather than discovering months later that it does
  not — the bell's lesson, arriving before the second copy existed.

#### What a milestone means

`milestone-summary.ts` is pure — the code table, the wording rules and the one
line each produces; `canonicalize.ts` calls it where it used to write a constant.

**EVERY NON-FILING EVENT CARRIED THE SAME SENTENCE, AND IT WAS ABOUT PROP.**
`canonicalize.ts` wrote `Status change recorded by ${record.register}.` for all
of them, so a status history read "Published for Opposition / Status change
recorded by uspto-tsdr." and then "USPTO status 653 — suspension / Status change
recorded by uspto-tsdr." Two failures in one line: it is IDENTICAL every time,
so a timeline of five milestones stated five dates and explained none of them,
and what it did say named the register id Bird retrieved from — a fact about the
retrieval on a screen about somebody's mark, which is § What a reader is never
told in the place a reader is looking hardest.

- **AUTHORED AND CITED, NEVER GENERATED**, the discipline § Why this status
  already applies one panel down. Each line is written against a rule and names
  it — 37 CFR 2.101, 2.62, TMEP 716 — because a deadline a model invents is
  indistinguishable from one the statute sets until somebody misses it.
- **IT DESCRIBES PROCEDURE AND NEVER ADVISES.** "The applicant must answer
  within 40 days" is 37 CFR 2.106; "you should answer" is legal advice on
  evidence Bird does not hold. The test scans every reachable line for the
  vocabulary of recommendation, as `status-explanation.test.ts` does.
- **AND EVERY CODE IS ONE `tm-status-codes.ts` ALREADY DEFINES, WHICH IS NOT
  TIDINESS.** The first draft was authored from memory and had **681 and 686 the
  wrong way round**, so a mark PUBLISHED FOR OPPOSITION was summarised as
  somebody having asked for more time to oppose it — confidently wrong, on the
  one milestone a reader most needs, and invisible without checking it against
  the table sitting one directory over. 606 and 711 were wrong too. That module
  is the single place that says what a code means, and authoring a second
  remembered opinion about the same numbers is invariant 5 broken.
  `milestone-summary.test.ts` asserts every key exists there, so a code this
  file invents fails rather than ships.
- **The fallback says only what is certain** — "The register recorded a change
  of status on this date" — and names no register. A reader cannot act on which
  system answered.

**AND IT HANGS OFF THE LATEST MILESTONE, WHICH REPLACES A PANEL OF ITS OWN.** It
was a `CollapsiblePanel` directly beneath the timeline, closed — as it should
be, since not every reader is asking it — and the whole of what a reader saw was
its own title with a hint restating the title. A card whose visible content is
"Why this status. What the register's own rules say about a record in this
state." has spent 100px saying nothing, on a surface where every other block is
a fact about somebody's mark.

**IT BELONGS TO THE LAST EVENT, BECAUSE THAT EVENT IS THE STATUS.** The question
a reader has at "Abandoned — Failure to Respond" is why THAT line happened, so
the control sits on that line, the answer opens under it, and the event's rail
runs the height of the explanation to say whose it is. Detaching a note from
what it explains is the defect `CollapsiblePanel` had to fix when a disclosure's
body was a separate card beneath its header — and the reply block INSIDE this
explanation already answers it with a stem and an indent.

**THE ORDER IT WAS CORRECTED INTO IS KEPT EXACTLY.** "Why this status" once sat
ABOVE the timeline, so a reader met an offer to explain a state before they had
seen how the record reached it. The milestones are the evidence and the
explanation is what the register's rules make of them; evidence then reading is
the order `verdictLines` already follows above its own arithmetic — and an
explanation attached to the END of the evidence is that order with nothing
between them. The guard moved with it: it was five per-surface index
comparisons and it is now one structural check that `StatusHistory` renders the
explanation, because one component holding both is what makes the ordering
unbreakable rather than merely tested.

**AND THE LATEST EVENT SAYS SO.** Without the word, "Why this status" on the
last row of an oldest-first list reads as a question about that row's own
wording rather than about the state the record is in. A record with no dated
events still has a status, so the control stands on its own there rather than
disappearing with the timeline.

#### The action the file turns on

`summariseAction`, `replyPeriod` and `parseMadridBasis` in
`tsdr-prosecution.ts` (pure); `ActionSummary` in `RecordDetail.tsx` renders it
under the dated list.

**THE PANEL EXPLAINED A STATUS CODE AND SAID NOTHING ABOUT THE LETTER.**
Reviewed on serial 99648232 — I FRUITZ, pending, "Response after non-final
action — Entered" — four blocks were on screen and three of them were about
nothing in particular. A quotation restated the status wording the HEADER
prints twelve pixels above it, which is § What a screen says twice arriving in
the one panel built to explain that very phrase. A lead and two paragraphs gave
a general account of the code, true of every record carrying it. "On this
record" measured the span between two dates already on screen and then
explained what a register search returns, which is a fact about Bird's
plumbing. And "What this does not say" ran to two paragraphs of caveat.

The one block that carried anything was the dated file — and it named an office
action on 17 June and then said nothing whatever about it.

- **THE SUMMARY RAN ONLY ON A FILE THAT HAD STALLED, WHICH IS THE WHOLE
  DEFECT.** `unansweredAction` returns nothing once anything moved past the
  action — correctly, because that is the question an ABANDONED mark raises. So
  `REPLY_RULES` reached the screen only where a file was in trouble, and an
  application proceeding perfectly normally got a list of dates with a letter in
  the middle of it and no account of the letter. `summariseAction` takes the
  latest action whether or not it was answered, and carries the answer beside it.
- **IT SUMMARISES THE ACTION, NEVER THE ARGUMENT.** What the letter ARGUED is
  the examining attorney's reasoning about this mark; paraphrasing it is a
  legal conclusion on evidence Bird does not hold, which § Out of scope
  forbids. What the card carries is the action's KIND, what an action of that
  kind asks, the period the register set, and what answered it — every one of
  them published, and every sentence still `REPLY_RULES`', authored against a
  cited rule.
- **AND "THE DOCUMENT SITS BEHIND A TSDR CREDENTIAL IN ANY CASE" WAS A SECOND
  REASON THAT WAS SIMPLY FALSE.** It stood in this paragraph and in
  `tsdr-prosecution.server.ts`'s own header, and nobody had measured it: the
  rule generalised `tsdrapi.uspto.gov` answering `401` into "every document
  route", when `tsdr.uspto.gov/documentviewer?caseId=sn…` answers `200`
  carrying the whole file manifest inline and the `tsdrsec.uspto.gov` proxy it
  names serves the letter itself, both keyless. So a card on five record
  surfaces told readers the letter could not be read while it was one request
  away — § A patent subject search's lesson exactly, one register over: **a
  documented limit that is really a description of one's own code is the worst
  kind, because it stops anyone looking.** The letter IS read now — see § What
  the letter set out — and the half of the argument that was true is what
  shapes the reading.
- **AND THE PERIOD BRANCHES ON A FIELD NOTHING ELSE IN BIRD READS.** The
  Trademark Modernization Act cut the response period from six months to three
  for actions issued on or after 3 December 2022 and left §66(a) applications on
  six with no extension — so the same letter on the same day sets two deadlines
  three months apart. `Filed 66A` is a labelled Yes/No on the status view this
  module already fetches, so `parseMadridBasis` reads it off the page in hand
  and `madridBasis` rides on the result. **An unread basis prints NO period at
  all**: two defensible answers a quarter apart, and stating either as exact is
  the confident wrong answer this codebase keeps paying for.
- **AND ONLY AN ACTION THAT STARTS A CLOCK GETS A DEADLINE.** A letter of
  suspension STOPS the clock and an examiner's amendment records a change
  already agreed, so neither takes a period and neither draws the state chip —
  "Not answered" over one of those reports a default nobody is in.
  `expectsReply` holds that judgement in the pure module, so one place decides
  what the register asked of anybody.
- **THE ROWS NAME THE EVENT RATHER THAN NARRATING IT.** `plainAction` returned
  sentence fragments — "an office action", "a response was filed" — in a list
  with no sentence around them, and the first was the vaguest line on the panel.
  A row in a dated list is a LABEL: "Non-final office action issued".
- **THE CAVEAT MOVED INSIDE THE CARD, WHICH IS HOW A WHOLE SECTION CAME OFF.**
  `limits` is still never empty on the DATA — the rule `PortfolioReading`
  follows — but a general disclaimer standing as its own section above a panel
  cut to a list of dates is noise. One line, in the card, answering the question
  that card raises: the letter is not read here.
- **AND THE DEADLINE ROWS STAY.** "What the register allows from here" was not
  on the screen being reviewed — a pending application has no revival window —
  and dropping it with the rest would have taken the petition-to-revive deadline
  off every abandoned mark and the renewal window off every registration. Those
  are the register's own dates and § Why this status calls the closed one the
  most decision-relevant sentence on the panel.

`record-surface-guards.test.ts` pins the SHAPE and not the sentences — a test
that named the copy would become the reason the copy could not change, which
this file already records three times.

#### Who fought over it

`ttab.ts` is pure — the query, the parse, the vocabulary and the sentences;
`ttab.server.ts` makes the requests; `BoardProceedingsPanel` in
`RecordDetail.tsx` puts it on all five record surfaces.

**A RECORD SAID WHAT THE REGISTER RECORDS AND NOTHING ABOUT WHAT WAS
CONTESTED.** Serial 86323403 is Maplebear's INSTACART registration. It reads
"Registered", and the Trademark Trial and Appeal Board holds **ten**
proceedings touching it: Instagram LLC and INSTAMART IP LLC took an extension
of time to oppose it in 2015, and Maplebear has since pleaded it as the ground
for eight oppositions and a cancellation against INSTAMART, DISTACART,
INSTASHIP, INSTADELIVERY and others. Every one is a public record with a
number, a date and named parties, and Bird showed none of it.

It is the most decision-relevant thing the register holds about a name after
the status itself. "This mark is registered" and "this mark is registered and
its owner has attacked nine neighbours with it" are different answers to "is
this name safe to use".

- **WHICH SIDE THE MARK IS ON IS THE WHOLE FACT, AND THE TWO ARE OPPOSITES.**
  `propno` matches a serial as a property of EITHER party, so one query returns
  "this mark was attacked" and "this mark was the weapon" in one list. Reported
  as one number that reads "INSTACART has ten oppositions" — a mark in trouble,
  when nine of the ten are its owner on the attack. Two groups, never one list,
  and the split is decided on the SERIAL rather than on the owner's name:
  TTABVUE prints "Maplebear Inc." and "Maplebear, Inc. dba Instacart" in the
  same result set for the same company, so comparing owner strings would put
  one company on both sides of its own proceeding. A serial on neither list is
  `unclear` rather than assigned.
- **AN EXTENSION OF TIME TO OPPOSE IS NOT AN OPPOSITION.** It is somebody
  reserving the right to file one, and most are never followed by a complaint —
  so `contested` counts oppositions and cancellations apart from extensions.
  Folding them together reports a threat that was never made, which is exactly
  what INSTACART's own record would have said.
- **THE TYPE COMES OFF THE BOARD'S OWN LINK, AND RECONSTRUCTION WOULD HAVE BEEN
  WRONG.** `pty=OPP` / `CAN` / `EXT` is on every row. The alternative was the
  proceeding NUMBER, whose two-digit prefix carries the kind — and TSDR's own
  prosecution table prints that number TRUNCATED TO ITS LAST SIX DIGITS,
  `304933` for `91304933`, so the prefix is precisely the part it drops. The
  row's wording is worse than useless: measured on serial 97870704, USPTO
  writes the event as `OPPOSITION INSTITUTED NO. 999999` — a placeholder —
  beside the real number in the next column.
- **EVERY ROW SAYS WHICH DIRECTION IT WENT, BECAUSE THE HEADING SCROLLS AWAY.**
  The rows carried a bare party name, so "BobWeiss" and "Stupid Cancer, Inc."
  rendered identically — and one of those came at INSTAGRAM while the other was
  attacked BY it. The only thing separating them was the group heading, which
  on a mark with 24 proceedings in one group and 1 in the other is off the
  screen by the third row. `partyRole` puts the preposition on every row —
  **Filed by** against **Filed against** — which is per-row information rather
  than the heading repeated: the party changes each row and their ROLE is what
  makes the name mean anything. It needs no table per type, because on the
  defendant side the other party is whoever came at this mark and on the
  plaintiff side it is whoever this mark was pointed at. The arrow beside it is
  a SHAPE and carries no hue: green, amber, black and grey already mean
  registered, pending, dead and undetermined on the same screen.
- **A SIDE IS A LIST OF PARTIES, NOT A PARTY, AND THE FIRST VERSION INVENTED A
  COMPANY.** Slicing the cell's text at the first `Mark:` produced the single
  string "Instagram LLC INSTAMART IP LLC" — printed on a record page and handed
  to entity resolution as a search for a company that does not exist. TTABVUE
  wraps each party in its own anchor with the name in `pnam=`, so the split
  needs no heuristic. Each party links to `/?q=` separately: deciding which
  company a string means was never possible from the string.
- **AN EMPTY RESULT IS TTABVUE'S SEARCH FORM, WHICH IS THE TRAP ON THIS
  SOURCE.** A serial with no proceedings answers `200` carrying the search page
  again, with no table and no wording admitting it searched — so absence of a
  results table cannot mean "none" on its own, because a redirect or a
  maintenance page looks identical. The page is FINGERPRINTED first; only a
  page recognisably TTABVUE's may be read as an answer. Telling somebody their
  mark has never been challenged because a request went astray is § Live
  sources rule 6 broken where it does the most damage.
- **WHETHER A PROCEEDING IS STILL OPEN COSTS THE SECOND REQUEST, AND ONLY A
  CONTESTED RECORD PAYS IT.** `procstatus=Pending` returns the subset the Board
  still has open, so the set difference gives every row its status exactly. A
  failure there loses the STATUS and never the proceedings: `pending` stays
  `undefined` on every row and the caveat says the question was not checked,
  rather than every proceeding silently reading as closed.
- **READ ON ARRIVAL, AND THAT REVERSES A RULE HELD HERE.** It was fetched on the
  TAP, on `ProsecutionSection`'s bound: a landscape of thirty marks must not
  spend sixty requests on a question nobody asked. That argument is about a
  LIST and was never true of this panel — it renders on a record SURFACE, of
  which at most one is ever mounted, so it is ONE read for the record somebody
  deliberately opened, against a public docket that costs no credential. And
  the tap bought a disclosure that could not say anything: closed it read
  "Oppositions · Show" whatever the Board held, and opened on the ordinary mark
  it revealed one grey sentence saying there was nothing — a fold whose entire
  content was the news that it had no content.
- **SO THERE ARE THREE ANSWERS AND ONLY ONE OF THEM IS A DISCLOSURE.** Nothing
  on the docket is a flat statement with no chevron; an unreached docket is the
  same shape saying the opposite thing; proceedings get the fold. A chevron on
  a one-sentence answer promises something behind it, and a control that opens
  onto its own summary is this codebase's oldest failure wearing an affordance.
  Neither statement names a credential — § What a reader is never told — and
  `absent` is never printed as `unavailable`, which is § Live sources rule 6 at
  its most expensive: telling somebody nobody has ever challenged their mark
  because a request timed out.
- **THE SPACE IS HELD WHILE THE DOCKET IS BEING READ.** This panel sits
  mid-page, so a block arriving late moves the record's own facts under a
  reader's thumb — and silence would let somebody scroll past the question
  entirely. That is the opposite call to the patent thumbnails, and the
  difference is the count: a hundred rows each reserving a slot is a screen of
  white, one panel reserving one is a panel.
- **THE LEAD IS PLAIN ENGLISH, AND THE BOARD'S OWN VOCABULARY MADE IT READ
  BACKWARDS.** It said "This mark drew 1 extension of time to oppose before the
  Board. Its owner pleaded it in 9 proceedings against other marks" — every
  word the register's, and shown that sentence a reader took it to mean the
  OPPOSITE: that the mark had been opposed nine times. "Drew", "pleaded" and
  "proceedings" are Board words, and the one sentence a reader takes the
  DIRECTION from is the last place to use them. Every clause names its subject
  now: "**Nobody has challenged this mark. 1 other owner asked for extra time to
  object to it. This mark's owner used it to challenge 9 other marks.**"
- **AND IT NAMES BOTH COMPANIES, WHICH REVERSES A REFUSAL HELD HERE.** The lead
  said "1 other owner asked for extra time to object to it. This mark's owner
  used it to challenge 9 other marks" — every fact and no answer, because the
  reader still had to open the rows to learn that the owner asking for time was
  INSTAGRAM. The refusal was argued from TTABVUE printing "Maplebear Inc." and
  "Maplebear, Inc. dba Instacart" for one company in a single result set, and
  that confused two questions. **WHICH company is not in doubt on either side:**
  every row on this mark's own side IS its owner by construction — they pleaded
  this serial or they are defending it — and on a defendant-side row the other
  party by construction is not. Only the SPELLING was ever a choice, and this
  codebase settles a spelling the same way everywhere: `ownerName` takes the
  commonest one on the mark's own side, keyed on `normalizeOwnerName`, ties to
  the first recorded. § Language still holds — nothing here decides which
  company a STRING means; the Board named the party on the row.
- **THE INCOMING CLAUSES NAME PARTIES AND CARRY NO COUNT; THE OUTGOING ONE
  COUNTS AND NAMES NOBODY.** A party and a row are different numbers: two
  companies took ONE extension of time together against INSTACART, so any
  figure printed beside their names disagrees with one of them, and the group
  headings below carry the counts anyway. The other direction is the reverse —
  twenty-four names would be noise where the figure is the fact. `listNames`
  bounds a long list at two names and a count of the rest, so nothing is
  dropped silently.
- **AND THE PANEL CARRIES NO HINT.** "What the Trademark Trial and Appeal Board
  was asked about this mark" was the title restated in the Board's vocabulary,
  directly above a lead sentence that says the same thing in words anybody
  reads. The Board is still NAMED, in the caveat and in the outcome copy, so a
  reader who wants to check a row knows whose docket it came from.
- **NOTHING HERE SAYS WHO WON, OR WHO SHOULD HAVE.** Whether a mark was
  confusingly similar is a multi-factor legal test on evidence Bird does not
  hold. The caveat is never empty and leads with the one that matters: these
  are FILINGS, not outcomes — which is what keeps "opposed" from reading as
  "beaten". `ttab.test.ts` scans every reachable sentence for the vocabulary of
  advice, prediction and verdict.
- **NO CREDENTIAL, which is the only reason this channel exists.** Probed live,
  TTABVUE is server-rendered and public — the same keyless surface a mark's
  drawing and its status view come from. Nothing reads prose: it takes a
  number, a type code, a date and party names out of a three-column table, the
  same bargain § What the file says was asked strikes against the same
  authority. The page is fetched, parsed and dropped.
- **`statedTotal` IS A TRUE DENOMINATOR**, which Bird has on almost no source —
  Markbase saturates at exactly 1000. TTABVUE states how many it returned, so a
  parse returning a different number of rows is a parse that lost some, and the
  test reconciles against the register's own figure rather than a number
  written into it.
- **THE HEADER STATES THE SPLIT, WHICH IT COULD NOT DO WHILE THE CONTENT COST A
  TAP.** It deliberately asserted nothing until opened, because the landscape
  fold had been corrected for naming one bucket over two — `Dead {n}` about
  rows that were not all dead. With the docket already read the counts are
  exact, they are the same two figures the group headings inside carry, and
  they ARE the finding: "1 filed against · 9 brought using this mark" is a mark
  on the attack, and "9 filed against" alone is a mark in trouble. A fold may
  move an answer, never hide one. Every row still names its own exact kind,
  because an extension of time to oppose is not an opposition.
- **AND "THIS MARK" GOVERNS BOTH CLAUSES, SO IT IS SAID ONCE.** Spelled into
  each — "1 filed against this mark · 9 brought using it" — the line ran to 45
  characters and wrapped with "it" alone on the second line, which reads as a
  layout fault on the header a reader is scanning. A side with nothing on it is
  omitted rather than printed as a zero: "0 filed against this mark" is a
  sentence about arithmetic where the other clause is one about the register.
  It is the panel's HINT rather than its meta, because right-aligned in the
  meta rail at 390px it wraps against the chevron — the min-width trap
  `CollapsiblePanel` documents from the other side.
- **IT IS ON THE SURFACE GUARD.** The two PATENT surfaces carry the identical
  call and the panel decides for itself that it does not apply — the Board is
  USPTO's trademark tribunal — so five surfaces keep one call shape rather than
  each holding an opinion about which registers have dockets.

#### What the file says was asked

`tsdr-prosecution.ts` is pure — the parse, the event vocabulary, the reply
rules; `tsdr-prosecution.server.ts` makes the one request; `ProsecutionSection`
in `RecordDetail.tsx` renders it inside § Why this status.

**PROP TOLD A READER NOBODY REPLIED, AND SOMEBODY HAD.** The panel above
explained `602` as a period running out with nothing on file, which is what the
code means. USPTO's own file for serial 88867949 says this:

```
05 May 2020  NON-FINAL ACTION E-MAILED
26 Oct 2020  TEAS RESPONSE TO OFFICE ACTION RECEIVED
16 Feb 2021  FINAL REFUSAL E-MAILED
30 Aug 2021  ABANDONMENT - FAILURE TO RESPOND OR LATE RESPONSE
```

They answered the first action. What went unanswered was the FINAL refusal —
and a final refusal is answered by a request for reconsideration or an appeal to
the Board, not by an ordinary response, so even the route Bird offered was the
wrong one. **A status code says a period ran out; it cannot say which one**, and
Bird was filling that in.

- **IT IS THE REGISTER'S OWN RECORD, RETRIEVED BY SERIAL, AND THAT IS WHY IT IS
  NOT THE SCRAPING § Deferred integrations FORBIDS.** That rule's stated reason
  is the one that decides this: lifting claims, parties or conclusions out of
  somebody's prose. Nothing here reads prose. It reads a three-column table of
  dates and USPTO's own controlled event vocabulary out of USPTO's own status
  view, for a serial Bird already displays and already cites — the same bargain
  § What an article cites strikes, and against the authority rather than a third
  party. The page is fetched, parsed and dropped.
- **NO CREDENTIAL, WHICH IS THE ONLY REASON IT IS POSSIBLE.** Probed live:
  `tsdrapi.uspto.gov/ts/cd/casestatus/…` answers `401` without a TSDR key and so
  does every document route ON THAT HOST, while `tsdr.uspto.gov/statusview/sn{n}`
  is server-rendered and public — the same keyless surface a mark's drawing
  comes from.
- **THE DOCUMENTS WERE NAMED AND NOT READ, AND THE REASON GIVEN WAS HALF FALSE.**
  This said the office action is the examining attorney's reasoning, that
  summarising it is a legal conclusion § Out of scope forbids — true, and still
  true — and that the document sits behind a credential anyway, which was NOT
  measured and is wrong. The letter is read now, and what is quoted out of it is
  USPTO's own structure rather than anybody's argument: see § What the letter
  set out.
- **`REPLY_RULES` IS KEYED ON THE KIND OF ACTION AND CITES THE RULE.** "A final
  refusal is answered by a request for reconsideration, an appeal to the Board,
  or both, within the response period" is 37 CFR 2.63(b) and anybody can check
  it. "They should have argued the marks are dissimilar" is an opinion about a
  file Bird has not opened, and it would be wrong exactly when it mattered.
- **THREE ROWS ARE ONE EVENT.** USPTO records an office action as WRITTEN, then
  E-MAILED, then NOTIFICATION … E-MAILED, all on one date. Collapsing is on the
  PAIR of date and kind, so it needs no rule about which of the three is the
  real one — the profile header's duplicate-name defect, with a register
  supplying the repetition.
- **AND A REPLY IS NOT ANOTHER LETTER FROM THE EXAMINER.** The register writes
  one as "TEAS RESPONSE TO OFFICE ACTION RECEIVED", so a bare `OFFICE ACTION`
  rule matched first files the applicant's own reply as a second office action —
  inverting the one fact this module exists to establish. The catch-all is last
  and the test pins it.
- **AN ACTION ANYTHING MOVED PAST WAS ANSWERED, AND THE FIRST VERSION DID NOT
  KNOW THAT.** It walked back from the end of the list for the last office
  action, so serial 75975473 — examined in 1994, published in 1995, registered
  in 1996, cancelled in 2020 for a missed maintenance filing — was reported as
  having left a 1994 office action unanswered, directly above a timeline showing
  the registration. Every fact retrieved, the sentence false. A response,
  approval, publication, allowance, statement of use, registration or
  maintenance filing after an action means it was dealt with; an ENDING is not
  progress.
- **PAST TENSE ONLY WHEN THE FILE ENDED.** An outstanding action on a live
  application is a clock still running, and "nothing was recorded after that
  date" reads as a verdict on it. The same distinction the deadline lines draw
  with weight.
- **WHAT IS DROPPED IS COUNTED.** A long-lived registration carries forty rows
  and thirty are changes of attorney address. The panel shows the milestones and
  says how many housekeeping entries it left out — `matchTerm`'s excluded
  near-misses, arriving at a prosecution history.
- **FETCHED ON THE TAP, NEVER ON THE ROW.** This is the one panel whose content
  costs a round trip, and a landscape of thirty marks would otherwise spend
  thirty requests answering a question nobody asked.
  `CollapsiblePanel.onOpenChange` exists for exactly this.
- **AND AN UNREACHED FILE IS SAID OUT LOUD.** `absent` is the register answering
  with a page carrying no history; `unavailable` is the request not completing.
  § Live sources rule 6 at its most expensive — a reader looking at a panel that
  has just told them their mark was abandoned must never be shown "nothing was
  asked of you" because a request timed out.
- **The fixture is a LIVE CAPTURE of two shapes**, per § Test fixtures: the
  record this was built for, and a registration whose file is mostly
  housekeeping. Re-capture rather than hand-edit.
- **`requestText` IS `requestJson`'S OWN LOOP WITH ANOTHER DECODER.** The status
  view is a page, and it still has to time out, back off and redact exactly as
  every other live request does. A second copy of that loop is the defect this
  codebase has paid for in two logo runners and two saved-record lists.

#### What the letter set out

`office-action.ts` is pure — the file manifest, the document choice, the
outline; `pdf-text.ts` reads a PDF without a renderer; `office-action.server.ts`
makes the two requests; the block sits inside § The action the file turns on.

**THE CARD SAID THE LETTER WAS NOT READ, AND ONE OF ITS TWO REASONS WAS FALSE.**
"What it argued, and the evidence behind it, sit in the file's documents rather
than on the register's published record" shipped on five record surfaces. The
legal half is right and is kept. The reachability half was never measured:
`tsdr.uspto.gov/documentviewer?caseId=sn{n}` answers `200` carrying the whole
file manifest INLINE — no second request — and the `tsdrsec.uspto.gov`
downloadproxy it names serves the letter itself. Both keyless.

- **WHAT IS QUOTED IS USPTO'S STRUCTURE; WHAT IS NEVER READ IS THE ARGUMENT.**
  The register writes its own `SUMMARY OF ISSUES:` list, its own section
  headings and its own statutory citations, and lifting those is a CITATION —
  the bargain § What an article cites already strikes, against the authority
  rather than a third party. "The wording merely describes to the consuming
  public that applicant is providing fruit" is the examining attorney's
  reasoning about one mark, and Bird adopting it would be the legal conclusion
  § Out of scope forbids. Nothing here shortens a sentence; the test scans the
  whole outline for that very wording.
- **THE DOCUMENT IS MATCHED BY DATE, NEVER TAKEN AS THE LATEST.** A file can
  hold several office actions and the card is about one of them, so the caller
  passes the date it is already describing. "The newest letter" would print the
  wrong one under the right heading, which is a wrong answer that reads exactly
  like a right one.
- **TWO ERAS, TWO FORMATS, AND THE OLDER ONE IS THE EASIER READ.** A recent
  letter is a PDF (`source: "cms"`); an older filing's is served page by page
  as HTML (`source: "ticrs"`). Page ONE is the letter — measured on serial
  88867949, page two is the covering email. So is `Notice of Non-Final Office
Action`, which says so in its own body: "This email is NOT the Office
  action." Neither is ever mistaken for the letter.
- **`pdf-text.ts` IS NOT A PDF LIBRARY AND MUST NOT BECOME ONE**, the bargain
  `patent-drawing.ts` already strikes against a different shape. It reads a
  FlateDecode content stream whose text is shown through the ordinary operators
  with a simple encoding, and returns nothing for anything else — which the
  caller states as unread. `DecompressionStream("deflate")` is the inflate, the
  zlib-wrapped variant `image/png.ts` already documents.
- **LINE STRUCTURE IS THE WHOLE POINT, AND CONCATENATING THE OPERATORS LOSES
  IT.** A heading is only a heading because it is on a line of its own, so the
  reader tracks the position `Td`/`TD`/`Tm`/`T*` set and breaks wherever the
  baseline moves. Without that, "SUMMARY OF ISSUES:" is unfindable in a run of
  words — which is exactly how the first extraction of this letter read back.
- **AND WinAnsi's OWN RANGE HAS TO BE RE-ENCODED.** USPTO's composer writes a
  right single quote at `0x92` and an em dash at `0x97`; read as latin-1 those
  land on C1 controls and vanish, so "applicant's" comes back as "applicants"
  and a section heading silently loses its dash.
- **A CITATION WRAPS, AND THE FIRST RULE LOST EVERY STATUTE TO IT.** The letter
  is set justified, so `15` ends one line and `U.S.C.` opens the next —
  measured, that dropped BOTH statutes and kept only the TMEP sections, which
  is a citation list quietly missing the law.
- **A BULLET IS OPTIONAL, WHICH COST THE WHOLE OLDER CORPUS.** The PDF writes
  `• Disclaimer Required`; the HTML era writes a bare `Specimen Required` with
  the bullet in the markup. A rule keyed on the glyph reported every letter of
  that era as having raised nothing. What bounds the list instead is the shape
  of a LABEL — a short line — against the argument that follows it.
- **THE PERIOD THE LETTER STATES IS NOT A GUESS, and it is the better answer.**
  `replyPeriod` has to infer three months or six from the issue date and the
  §66(a) basis, and correctly omits the period entirely when the status view
  does not say. The letter states the number outright. Measured across both
  eras: three months extendable by three on the 2026 letter, six with no
  extension on the 2021 one — the Trademark Modernization Act branch, confirmed
  against the register's own words rather than against Bird's arithmetic.
- **`unreadable` IS NOT `absent` IS NOT `unavailable`.** The document exists and
  carries no text Bird can lift; the file lists no letter on that date; the
  request did not complete. § Live sources rule 6, and here the first is where
  it would do real damage — Bird has the document in hand, so "the letter
  raised no issues" about a letter that raised two is worse than saying
  nothing. An outline with empty fields is never returned.
- **The fixtures are LIVE CAPTURES of both eras**, per § Test fixtures: the PDF
  this was built for and the HTML final refusal that broke three rules written
  against it. Re-capture rather than hand-edit.

#### And what it said, in plain words

`office-action-reading.ts` is pure — the digest, the schema, the prompt, the
validator; `office-action-reading.server.ts` makes the one metered call through
`askVision`; `ActionInPlainWords` in `RecordDetail.tsx` renders it on request.

**THE QUOTATION WAS ACCURATE AND ALMOST USELESS.** § What the letter set out
lifts USPTO's own issue list, and on the letter it was built against that is a
single line — "Disclaimer Required". The letter says WHAT is required of WHICH
WORDING and ON WHAT GROUND, across four paragraphs of examining-attorney prose,
and a reader who can work through four paragraphs of that is not the reader
this product is for.

**AND THE RULE THIS BENDS IS NARROWER THAN IT LOOKED, WHICH IS THE WHOLE
ARGUMENT.** § Out of scope forbids Bird REACHING a legal conclusion — whether a
mark is registrable, enforceable, infringing or worth anything. It does not
forbid Bird REPORTING one the register already reached and published. "The
examining attorney requires FRUITZ to be disclaimed, on the ground that it
merely describes the goods — 15 U.S.C. §1052(e)(1)" is the same kind of
statement as "the register records APPLE INC. on this mark": attributed, dated
and checkable against a document. **What stays forbidden is the unattributed
form** — "FRUITZ is descriptive" — which is Bird adopting the conclusion as its
own. The same words; opposite claims about who decided.

- **THE PROMPT ASKS AND `normalizeActionReading` ENFORCES**, the discipline
  `selectCodes` applies to a design code and `selectSubject` to an article's
  names. Each of the three rules below is one a cooperative model follows
  anyway; they are enforced because the one time a model does not, what reaches
  the screen is a legal conclusion about somebody's own application.
- **ATTRIBUTION IS STRUCTURAL.** A point whose text names neither the examining
  attorney nor the letter is DROPPED, and so is a headline that does not. That
  is the one check standing between a restatement and a registrability opinion,
  so it may not be a matter of tone.
- **A CITATION IS CHECKED AGAINST THE LETTER'S OWN.** Every point carries a rule,
  and the rule has to be one `readActionOutline` extracted from that document.
  A model cannot cite a statute the letter never named, however confidently it
  produced one.
- **NO ADVICE AND NO PREDICTION, in either grammatical person.** "You should
  file a disclaimer" and "the application will likely register" are both
  dropped. `answer` carries only a route THE LETTER states — USPTO writes those
  out, "submitting a disclaimer in the following format" — and a model's own
  suggestion in that field is dropped while the point around it survives.
- **THE LETTER'S PROSE NEVER REACHES THE BROWSER.** `fetchOfficeAction` returns
  the outline; `fetchActionText` returns the lines too and is server-only by
  contract rather than by file name. The reading re-reads the document inside
  its own request, builds the prompt and drops it, so the paragraphs exist for
  one request and the client only ever holds the restatement.
- **THE BOILERPLATE IS CUT BEFORE THE MODEL SEES IT.** Everything from the first
  `RESPONSE GUIDELINES` heading on is identical on every letter USPTO sends —
  how to file, what abandonment costs, the petition fee. It is most of the token
  budget and all of it is the general account of the register that § Why this
  status already carries, authored and cited, one panel up.
- **THE ENTITY NAME IS NOT WITHHELD, WHICH REVERSES `PortfolioReading`'S FIRST
  RULE FOR A REASON.** That module hides the company so a model cannot write
  about the brand from memory. Here the mark's own wording is the SUBJECT of the
  requirement — a disclaimer is about specific letters — so stripping it leaves
  a summary that cannot say what was disclaimed. What replaces the guard is the
  citation check, which is structural where an instruction is not.
- **ASKED FOR, NEVER AUTOMATIC**, the rule § Portfolio reading already sets for
  the other reading in Bird. Every other panel on a record surface reads a
  public register and costs nothing; this one spends a metered call, so it is a
  button and the hook is a MUTATION. `retry: false`, per the metered-POST rule:
  a call that reached a vendor and came back unusable has already been paid for.
- **A FAILURE SAYS SO AND SAYS NOTHING ABOUT THE LETTER.** It names no vendor
  and no credential — § What a reader is never told — and it never implies the
  letter was empty, because a reading that did not happen is not evidence about
  what USPTO wrote. The quoted issue list is still above it.
- **`limits` IS NEVER EMPTY**, and the disclaimer says "Bird reads" rather than
  naming the machinery — § vendor anonymity, which `READING_DISCLAIMER` predates.

## Search engines

`services/seo/policy.ts` is pure — titles, descriptions, slugs, which paths are
indexable, robots and sitemap XML; `lib/seo-endpoints.server.ts` serves
`/robots.txt`, `/sitemap.xml` and `/sitemaps/*.xml` before the router;
`owner.$slug.tsx` is the portfolio page; `MarkRecordPage.tsx` is the record page
both mark routes render.

**JUSTIA RANKS BECAUSE IT HAS A PAGE PER SERIAL, AND BIRD ALREADY HAD THE PAGE.**
`/mark/$serial` loaded on the server; what it lacked was everything that lets a
crawler find it and quote it: no sitemap, a title missing the serial, a
description that was a dot-separated list, and no link from one record to the
rest of a portfolio.

- **THE TITLE IS THE TWO WAYS ANYBODY SEARCHES**: `MANIA Trademark · US Serial
Number 87392677`. The description is ONE SENTENCE carrying the goods and
  services, because Google keeps a sentence and rewrites a list, and the goods
  are the text that keeps twelve million pages from reading as duplicates. It
  says "whose recorded owner is", never "is a trademark of" — § Language.
- **THE CANONICAL ADDRESS CARRIES THE WORDS**: `/mark/87392677/mania`. The
  serial resolves it and the slug is never trusted, so `/mark/{serial}` — which
  every link and share inside Bird still uses — and a wrong slug render the same
  page, whose `rel=canonical` names the right one. No redirect, so no extra hop
  for a person.
- **A SEARCH RESULT IS NEVER A PAGE.** `/?q=` is disallowed and `noindex`;
  sessions (`/saved`, `/account`, `/watching`, `/research`, `/aaravos`) are
  disallowed; `/asset` and `/profile` are `noindex, follow` because the first
  duplicates `/mark` and the second is assembled in the browser. A record that
  was not found is `noindex` — the page is a sentence about a lookup.
- **THE SITEMAP READS THE REGISTER SPINE, NEVER THE INDEX.** One file per
  four-digit serial prefix, at most 10,000 URLs, walked by KEYSET because
  PostgREST's `max_rows` cannot be read from here. `prop_sitemap_prefixes()`
  (0019) lists the prefixes with a loose index scan; without it the range
  between the lowest and highest serial is listed, because an empty sitemap is
  valid and a missing one hides records. An unreadable spine yields the static
  pages alone and a 503 per file — never a short file that reads as complete.
- **A CRAWL MUST NOT SPEND THE INDEX'S QUOTA.** A record page resolves through
  Markbase, metered and rate-limited, so a found record's route sends
  `s-maxage=21600` and `src/server.ts` serves it from the Workers Cache API.
  Anything not found sends `no-store`, so a failed lookup is never what the next
  crawler gets. A response that sets a cookie is never cached.
- **AN OWNER PAGE IS A SPELLING, NOT A COMPANY.** `ownerSlug` folds case and
  punctuation and KEEPS the legal form, unlike `normalizeOwnerName`: "Apple
  Inc." and "Apple LLC" are two companies and invariant 8 keeps them on two
  pages. Retrieval is an anchored `ilike` superset with no ORDER BY (ordering
  would walk the primary key past an anonymous statement timeout), capped at
  1,000 with the cap stated, and the slug decides. Resolution across spellings
  is offered as a link into `/?q=`, never asserted.
- **A MARK PAGE IS SERVED FROM BIRD'S COPY WHEN ONE IS UNDER A WEEK OLD.** The
  host rewrites `cache-control` on every HTML page, so the Workers cache above
  never holds a rendered record, and every crawler fetch was a metered index
  request. `prop_mark_records` (0021) keeps each FOUND record by serial;
  `getMarkRecordPage` — the route loader's lookup — reads it first, asks the
  index on a miss, and stores the answer. `getMarkRecord`, the live lookup the
  sheet and client use, refreshes the copy as a side effect. A copy of any age
  stands in when the index cannot be reached. Whenever a copy is served the page
  prints "as retrieved {date}" — § Live sources rule 4, stated as a date rather
  than through `isDemo`, whose labels describe a demo rather than a dated copy.
  Absent and unreachable answers are never stored. With no service key or no
  table, every page asks the index exactly as before.
- **THE PRODUCT NAME IS `SITE_NAME`**, in one place, because it is not final.
  Origins already come from the request, so canonicals, sitemaps and robots
  follow whatever domain the app is served on. A domain move needs per-path 301s
  and Search Console's Change of Address; nothing in the code names a host.

## Litigation pages

`ttab-proceeding.ts` (pure) and `.server.ts` read one Trademark Board
proceeding; `court-cases.ts` (pure), `court-cases.server.ts` and
`court-store.server.ts` hold federal IP dockets from CourtListener;
`CasePages.tsx` renders both; `/cases` is the hub. Each slug route has a
`_.$slug` twin that renders the same page, the rule `/mark/$serial` follows.

- **A CAPTION IS WHAT PEOPLE SEARCH WHEN A BRAND IS IN THE NEWS**, so each case
  is a server-rendered page titled `Fizz v. Instacart — Trademark Lawsuit,
N.D. Cal. 2025` or `Maplebear Inc. v. InQuest LLC — Trademark Opposition No.
91304933 (INSTAPROMPT)`, and each party links to its own register record and
  owner page. That cross-link is the half no court site has.
- **THE DOCKET'S STRUCTURE, NEVER THE PLEADINGS.** Caption, tribunal, numbers,
  dates, status, nature of suit and parties with the roles the tribunal gave
  them; for the Board, its own controlled docket lines. No complaint is opened,
  summarised or quoted, and nothing says who is right or will win — § Out of
  scope. `ttab-proceeding.test.ts` and `court-cases.test.ts` scan the sentences.
- **CORRESPONDENCE IS NEVER READ.** TTABVUE prints each party's attorney,
  address, email and phone; none of it is about the dispute and an indexed page
  must not republish an inbox. The fixtures are redacted and say so.
- **TTABVUE answers a number it does not hold with the same page, emptied** —
  the header still reads `Number: 91999999`. `isEmptyBoardCase` is what makes
  that `absent`; a page that is not TTABVUE's is `unavailable`.
- **ONLY OPPOSITIONS (91) AND CANCELLATIONS (92) GET A PAGE.** An extension of
  time is keyed by a serial and is somebody reserving a right, not a dispute.
  The Board panel on every mark record links its proceedings here, which is how
  a crawler reaches them: TTABVUE has no "filed recently" query, so there is no
  Board list to put in a sitemap.
- **COURTLISTENER'S FREE TOKEN IS 5 REQUESTS A MINUTE, 50 AN HOUR, 125 A DAY,
  AND THAT IS THE WHOLE DESIGN.** A case page read live costs three requests, so
  one crawl would spend the day. `prop_court_cases` (0020) is a copy: recent
  filings are pulled at most every six hours, claimed by a conditional update
  on `prop_court_sync` so concurrent requests refresh once, triggered by the
  hub or the sitemap; a page reads the copy and asks only for what it lacks —
  parties on first open (one request), or a whole case Bird never held (three).
  Nothing retries: a 429's Retry-After would stall a render for an allowance
  that refills hourly.
- **`parties` IS NULL UNTIL RETRIEVED.** A search hit's bare name list has no
  roles, so it is never stored as the party list. A page whose parties could
  not be retrieved says so and is not edge-cached, so the gap is not served for
  six hours.
- **WRITES TAKE THE SERVICE-ROLE KEY.** A publishable key that could insert
  would let anybody put a lawsuit nobody filed under somebody's name. With no
  `PROP_SUPABASE_SERVICE_ROLE_KEY` the copy never fills and the hub says federal
  dockets were not reached — never "no cases this month".
- **THE QUERY IS ALL IN `q`** — `suitNature:(820 OR 830 OR 835 OR 840) AND
dateFiled:[… TO *]` — because CourtListener's v4 docs route filtering through
  query operators rather than named parameters. **Unverified against the live
  API** until a token reaches a session: re-check it, and replace the
  documentation-shaped fixtures in `court-cases.test.ts` with live captures.
- `COURTLISTENER_API_TOKEN` is read only in `credentials.server.ts`, sent as
  `Authorization: Token …`, and reported as `federalCourts` on `SourceStatus`
  and in `check-deployment.ts`. The token lives at
  courtlistener.com/profile/api-token/.

## Where a reader is never sent

**PROP NEVER OFFERS TO TAKE SOMEBODY SOMEWHERE ELSE TO SEARCH.** § The record
sheet settled this once and stated the reasoning — it carried an "Open on USPTO
TSDR" button on every outcome, on the argument that the authoritative copy
should stay one tap away, and the whole point of reading a record HERE is that
the reading happens here. **The decision never propagated**, and three other
surfaces still shipped one:

- a DESIGN-MATCH row carried an external-link glyph per result, opening TSDR's
  status search — thirty rows, thirty invitations to leave, on a screen whose
  job is comparing them against each other;
- the registration flow's SIMILAR-MARK rows opened TSDR by serial;
- the REGISTRATION-NUMBER panel said it in words: "Open TSDR and search
  `{number}` there, then bring its serial number back here" — a link out of the
  product and an errand, on the one screen whose job is to answer a question.

The first two now open `/mark/{serial}`, which did not exist when they were
written: it resolves a mark from the serial alone, needs no owner and no
portfolio, and renders the same record detail as every other surface. The third
keeps the fact a reader can act on — a registered mark still carries the serial
it was filed under, and that is what Bird opens a record by.

**AND "SEARCH THE REGISTER INSTEAD" WAS THE SAME FAULT IN A LINK THAT NEVER
LEFT.** Three failure panels — a patent whose lookup did not complete, a share
code that resolved to nothing, a mark the index does not hold — offered it, and
every one pointed at Bird's own landing page. The destination was right and the
words were wrong: "the register" is USPTO's and "instead" means elsewhere, so
the one control on a dead-end screen read as advice to go and use a different
product. It says "Start a new search".

**AND THE GUARD WAS LOOKING AT THE WRONG FILES, WHICH IS HOW TWO SHIPPED
SENTENCES SURVIVED IT FOR MONTHS.** Two coverage notes read "Each mark links to
TSDR, where it can be verified by serial number" — an advertisement to leave,
and FALSE since the record sheet landed, because a mark opens `/mark/{serial}`
here. `offsite-guards.test.ts` walked `.tsx` under the components and the
routes, and the copy a reader actually meets is not all written there:
`SOURCE_NOTES` and every coverage note's `detail` are composed in
`src/services` and rendered verbatim. A check that cannot see the thing it is
checking passes for the same reason an unsearched register returns nothing — it
never ran. It walks the services now, and the prose rule matches the SHAPE of
the claim (a register named as the DESTINATION of a link) rather than three
spellings of it.

**AND A TEST WAS HOLDING THE SENTENCE IN PLACE.** `source-status.test.ts` was
called "says trademarks are live and where to verify them" and asserted
`/TSDR/`, so the copy this rule forbids was REQUIRED by a test — the trap
§ What a reader is never told already records for `research.test.ts` and the
phrase "adapter is configured". A test may assert the fact a note has to carry.
It may not assert the words, or it becomes the reason the words cannot change.

**WHAT SURVIVES IS THE CITATION.** The register is still NAMED everywhere,
because Bird's whole promise is that a number traces back to a record and naming
the source is how a citation works. Naming it is not offering to take somebody
there. A DRAWING is not a link either — `tsdr.uspto.gov/img/{serial}` is fetched
as an IMAGE, which is why the guard checks `href` rather than every mention of
the host.

**THE ONE HAND-OFF THAT STAYS IS FILING, AND IT IS THE PRODUCT BOUNDARY RATHER
THAN AN EXCEPTION.** `/register` prepares a trademark application and a human
files it: "You or your attorney log in to the USPTO Trademark Center
yourselves, re-enter and review every value, sign the declaration under penalty
of perjury, pay the government filing fee and submit." Filing is precisely the
step § Out of scope refuses to take, so the screen has to point at the place it
happens. `scripts/offsite-guards.test.ts` allows that URL and nothing else.

## What a reader is never told

**PROP NEVER DISCUSSES ITS OWN PLUMBING IN FRONT OF A READER.** A record sheet
said "This deployment has no key for the US patent register". Every word was
true and none of it was the reader's business: they cannot set a key, the
sentence describes Bird's billing rather than their search, and a product that
talks about its own credentials in front of a customer reads as unfinished.

The reader gets the two things they can act on: the source was NOT reached, and
trying again may work. `scripts/operator-detail.test.ts` scans rendered strings
and JSX text for the vocabulary — api key, credential, "not configured", "this
deployment", a `SHOUTED_SETTING_NAME` — the same discipline § vendor anonymity
applies to vendor names.

- **IT DOES NOT RELAX § LIVE SOURCES RULE 6.** A source that was not searched is
  still reported as not-checked and never as a zero. That rule is about refusing
  to present an unchecked register as an empty result; it says nothing about
  naming the reason. "The patent register could not be reached just now" keeps
  the whole of it — "no API key is set" was never the part that made it honest.
- **THE OPERATOR'S OWN SURFACES ARE EXEMPT, and that is the point of having
  them.** `/aaravos` exists to tell one person exactly which secret is missing,
  `OperatorLock` is its door, and `check-deployment.ts` is a terminal diagnostic
  for the same person. Server logs keep the detail too. The rule is about what a
  VISITOR is shown, not about what Bird knows.
- **AND A LEXICON OF PHRASINGS ALWAYS MISSES ONE, WHICH THIS GUARD PROVED BY
  MISSING THREE AT ONCE.** The footer told every visitor "US patents are not
  [searched], because no USPTO patent key is configured", on every interior
  screen, and every rule that should have caught it was a word away: `not
configured` did not match "…key IS configured", because the negation sat
  thirty characters earlier in "no"; `no key\b` did not match "NO USPTO patent
  KEY", because two words sat between them; and `USPTO_ODP\w*` did not match
  "USPTO patent key", which names the same secret without the underscores.
  `account.ts` slipped the same way on "not FULLY configured". The rules match
  the SHAPE of the claim now — a key that is or is not set up, and a state of
  configuration in either polarity — and tightening them turned up two further
  leaks nobody had noticed: `/account` said accounts "may well be configured
  here", and a research step said "no live WIPO, EUIPO or UKIPO adapter is
  configured". Both now say what was not searched and stop.
- **THREE THINGS ARE NOT COPY, and each one cost a false positive.** A bare
  lowercase word is a STATE TOKEN — `"unconfigured"` is a union member
  `logo-quota` switches on, and prose is a sentence. An INTERPOLATION is an
  expression: `USPTO status ${key}` reads a variable called `key` and looks
  exactly like a sentence about a credential. And JSX text may not span a
  SEMICOLON — `useState<AccountRecord | undefined>(undefined);` puts a `>` and a
  `<` either side of real code, so the naive match read a variable declaration
  as prose. A guard that fails on clean files is one somebody switches off.
- **A TEST MAY NOT PIN THE WORDING EITHER.** `research.test.ts` asserted the
  phrase "adapter is configured" — so the copy this rule forbids was being held
  in place by a test. It asserts the FACT now: that the step names the registers
  and says they were not searched.
- **A STRING BEING COMPARED AGAINST IS NOT COPY.** `readableError` matches an
  upstream service's own wording in order to REPLACE it with Bird's sentence, so
  the guard strips `.includes("…")` and its siblings before scanning. Reading
  those as displayed text would fail the very function that keeps the phrase off
  the screen.
- **A lowercase `prop_` name is a TABLE, not a setting.** The settings pattern is
  case-sensitive: an environment variable is shouted and a Postgres table is not,
  which is the whole difference between `PROP_SUPABASE_URL` and
  `prop_saved_profiles`.

### Sorting by how closely a mark answers

**"EXACT MATCH FIRST" IS BIRD'S OWN ORDERING, NOT A PARAMETER THE INDEX
TAKES.** The advanced search's other three sorts — `relevance` and the two
`filing_date` orders — are the index's vocabulary and travel to it as a query
parameter. There is no exact-match sort in that vocabulary, and inventing a
value for one would be unverified query syntax; worse, a value the index does
not define is either an error or is silently IGNORED, and a silently ignored
sort is a control that does nothing while looking like it worked. So `real()`
withholds it and Bird reorders what the index returned.

- **THE GRADE ALREADY EXISTED.** `matchTerm` has always returned `exact` when a
  run of words spells the term AND spans the whole mark, `contains` when it
  sits inside a longer one, `prefix` when the mark runs on past it — and it
  already ranked them internally. `termMatchRank` exposes that ordering so a
  screen can sort by it. No second opinion about what "exact" means: INSTAGRAM
  is exact for "Instagram" and INSTAGRAM DIRECT is not, and BUC-EE'S is exact
  for `buc-ees.com` because both fold to `bucees` — invariant 5.
- **A NON-MATCH SORTS LAST; IT IS NEVER DROPPED.** An ordering that removes
  rows is a filter wearing the wrong name, and the fuzzy tail the index returns
  is exactly what a reader may want to weigh.
- **AND IT ORDERS WHAT WAS RETRIEVED, WHICH THE PANEL SAYS.** The count line
  reads "1,000+ matches · 1 exact of 10 retrieved" — measured live on "Pixate".
  Bird sorts the ten it fetched, so an exact match past the per-mark ceiling was
  never retrieved and cannot be lifted to the top. That is `poolSize` /
  `poolWithCodes` on the design search and `retrieved` / `totalAvailable` on the
  patent kind filter, arriving at a sort control.
- **"NONE" IS PRINTED, because an ordering that moves nothing looks exactly
  like one that did not run.** Zero exact matches is a real answer and the one a
  reader most needs.
- **THE ORDERING FOLLOWS THE SEARCH THAT RAN, NOT THE CONTROL AS IT STANDS.**
  The date sorts do nothing until the search is re-run, so if this one read the
  live dropdown the same control would behave two ways — one option reordering
  on the spot, two inert — and the rows on screen would stop matching the search
  that produced them. `ranSort` is captured at submit.

### The alias that never followed the rebind

**A THEME REBINDS THE TOKENS, AND EVERY HAND-WRITTEN RULE IN `styles.css` WAS
READING A COPY FROZEN AT `:root`.**

`@theme` declares `--color-primary: var(--primary)` once, at `:root`. CSS
resolves a `var()` inside a custom property AT THE POINT OF DECLARATION — so
`--color-primary` is computed against ROOT's `--primary` and never moves again.
A subtree that rebinds `--primary` changes nothing for anything reading the
alias.

Tailwind's own utilities are unaffected: `@theme inline` makes `text-primary`
emit `var(--primary)` directly, which is why the surface LOOKED right — the
panels, chips and fills all followed. It was only the rules written by hand in
this file, and every one was pinned to the light theme wherever it appeared.
Measured on a profile's metric block: `--primary` resolved to
`oklch(95.5% .003 85)` and `.link` rendered `oklch(44.32% .0153 86.9)` — the
light graphite, on the void, at about 1.2:1. "View records" had been
effectively invisible on every dark region since the surface shipped.

The whole point of a theme being a token REBIND is that everything inside it
follows; a rule that reads the frozen alias opts out silently. The dark REGION
this was found on is gone, and `.dark` rebinds the same tokens the same way, so
the rule outlived the surface: `theme-guards.test.ts` refuses `var(--color-*)`
anywhere below the `@theme` block that declares them.

**AND A TEST NAMED THE ALIAS, so fixing it broke the test.** `motion-guards`
asserted the shimmer's reduced-motion rule `toContain("--color-muted-foreground")`.
The rule it checks is real — gradient-clipped text must get a visible colour
back — but naming the variable made the test something that had to be edited to
permit a correction. It asserts that A colour returns, not which token spells
it. Third instance of this trap in the file, after `research.test.ts` and
`source-status.test.ts`.

### The canvas is the spec, and I built the findings instead

**A `/design` CANVAS IS BUILT AS DRAWN, NOT MINED FOR ITS BUG LIST.** The
screenshot review shipped as ten corrected strings, colours and counts — every
finding fixed, and none of the artboards' actual DESIGN: section headings stayed
15px sans where the canvas set them in the display serif at 24px, coverage notes
and disclosure rows kept the cards the canvas had removed, the metric figure
kept a weight and size the canvas had specified differently, and the advanced
search's submit stayed a chip in a wrapping row where the canvas drew a
full-width 52px bar. The fixes were real and the design was not built.

`/design` says the canvas IS the spec. Findings are what a review turns up
along the way; the artboard is the deliverable.

### One radius, one control height

**THE RADIUS IS 6px, AND THAT SETTLES THREE SHAPES INTO ONE.** It was 12px,
chosen when the ground was a bone page with rounded cards floating on it — and
the app shipped pills at 999px, cards at 12px and fields at 6px, three shapes
for one system. The reference sets almost everything on a near-square edge and
lets SPACE separate, which is the same argument that took the cards, the
shadows and most of the borders off a section; a 12px radius on a panel with no
border left is a rounded rectangle of nothing. So it went to 2px.

**AND 2px READ AS A CUT EDGE RATHER THAN A DRAWN ONE.** That is what a
near-square corner costs on a ground this warm: the hairline is doing the
separating and there is no shadow to soften anything, so a control's corner is
a hard point at the exact size a thumb lands on. Measured against 4, 6 and 8 on
the real field-and-submit pair: it went to 4, and then to **6 on the same
judgement one step further** — 4 reads as a corner and 6 reads as a DRAWN one,
which is what the warm ground wanted. 8 is where a panel starts floating again,
the 12px card this surface deliberately left behind, so **6 is the ceiling
rather than a waypoint**. Nothing but the curve changed at either step.

- **`rounded-full` IS RESERVED FOR CIRCLES AND TWO NAMED PILLS.** An avatar, a
  status dot, a step pip, the rounded caps of a 2px progress rail. Never a
  lozenge: thirteen chips, badges, pills and buttons carried it as a SHAPE and
  now take the token.
- **AND THE SWEEP THAT DID THAT WENT TWO CONTROLS TOO FAR.** It also took the
  pill off the LANDING SEARCH BAR and off `SegmentedControl`, and both of those
  are shapes doing a job rather than a style on a rectangle:
  - **The search bar is the object, not a field on a page.** It is the single
    thing the landing page is for, at 56px with the wordmark above it and
    nothing else on the screen; the two glyph controls inside it are circles,
    which only reads as deliberate inside a pill.
  - **A segmented control is a TRACK holding a selection that MOVES.** The ends
    say the row is a closed set, and the tile reads as sliding within it rather
    than as three buttons that happen to touch. It is also the shape that sits
    happily under the search bar's own pill, which is what
    `fill` was already matching heights to.

  The carve-out is those two and their parts — a track, its tile, a control
  INSIDE the bar. Never a chip, a badge, or a button anywhere else.

- **AND THE SCALE IS MULTIPLICATIVE, because subtraction goes negative at a
  small base.** `calc(2px - 3px)` is -1px; browsers clamp it to 0 and the value
  silently stops meaning anything. `sm` is half the base, `md` and `lg` are the
  base, `xl` and `2xl` are one and a half and two times it — 3 / 6 / 9 / 12.
- **`md` IS THE BASE RATHER THAN A STEP BELOW IT, WHICH IS WHAT FINALLY MADE
  THIS SECTION TRUE.** `Button` was on `md` while `Input`, `SelectTrigger` and
  `Panel` were on `lg`, so a submit and the field above it were a pixel apart
  for no reason anybody could state — the three-shapes defect surviving inside
  the token that names the fix. Seventy-one call sites spell it `md`; the
  correction is the token, not the call sites.
- **AND `sm` IS NO LONGER ZERO.** A true square edge was the one value in the
  scale that read as CUT rather than drawn, and it was what a select row and a
  small glyph target carried. Half the base, so the tiny interior things stay
  quieter than the controls without going sharp.

**AND A CONTROL IS 44px — WHICH THE BUTTON ALREADY OBEYED AND THE INPUT NEVER
DID.** § What a screen says twice states the rule and fixed `Button`; `Input`
and `SelectTrigger` stayed at `h-9`, 36px, and the advanced search pinned that
height again on four fields of its own. Every text field, select and date input
is 44px now, and the landing search bar is 56px because it is the one field on
that screen.

**AND `ink` IS A VARIANT, BECAUSE IT WAS BEING HAND-ROLLED TWICE.** The landing
search's submit and the advanced search's both needed the same four classes to
escape the bezel, which is a missing variant rather than two special cases.
`Button`'s `ink` is a solid block of the foreground; disabled it drops to the
band with a hairline, so it still reads as a control rather than disappearing.

**THE LANDING'S SUBMIT TAKES THE INK.** The default variant is the bezel — a
top-lit gradient between `control` and `control-edge` — which reads as a raised
control ON a surface. Inside a white search field it has nothing to rise off:
the two values are a point apart and the button vanished into the input it sits
in. It is the only thing to press on that screen, so it is a solid block of the
ink.

**AND ONE FORM CARRIES ONE LABEL WEIGHT.** The metric card's rule — a label
competing with a caption takes the ink — was applied field by field in the
advanced search, so a grid row showed STATUS muted beside NICE CLASS in ink and
the difference read as an accident. Where SOME fields carry a hint, they ALL
take the ink; the competing-caption rule is for a set where every member has
one.

**AND IT WEARS THE SAME PANEL AS EVERYTHING BELOW IT.** Every other block on
the overview — what is missing, status, the breakdowns, ownership — is a panel
with a titled header, a meta on the right and a hairline under it. The measures
were a bare grid, so the one block a reader lands on first was the one that did
not look like the rest of the page. It takes `CollapsiblePanel`'s header down
to the padding.

**It is NOT a `CollapsiblePanel`, and the difference is what folds.** A
disclosure folds its whole body; these four cards are the answer somebody
opened the profile for, and a fold may move an answer, never hide one. What the
control reveals is the SEVEN MORE — so the header carries it, in the place the
panels beside it put their chevron, and the lead grid never moves.

**A METRIC BLOCK IS ONE OBJECT WITH FOUR CELLS.** Four rounded cards with a gap
and a shadow each were four objects. The dividing hairline is the grid's own
background showing through a 1px gap, so no cell draws a border and none of
them can disagree about which edges to carry. Inside the panel the grid draws
its own outer edge on the TOP only, because the panel closes the other three: a
border there would sit a pixel inside the panel's own and read as a double
rule, which is the same reason `flush` exists.

**AND `figure-display` HARD-CODED A GROUND IT NO LONGER HAS.** It set a
near-white ink and a 70px white glow, because it was written for a dark ground
— where a hairline numeral is mostly negative space, can take the bright end
without halating, and needs the glow for presence. The caller sets its own
colour and wins, so when the metric block moved to paper the GLOW was the half
that survived silently: a white halo painted behind a near-black numeral,
spilling past the cell's hairline onto its neighbour, which reads as a smudge
rather than as light. Same shape as the `var(--color-*)` alias that never
followed the rebind: a value correct on one ground, applied on both. There is
no dark ground left, so what remains is the SHAPE of the figure — weight,
tracking, leading, tabular figures — and that was always what made it the light
source: it is the only thing on the page set at this weight.

**AND A `shrink-0` META STARVES THE TITLE IT SITS BESIDE.** `CollapsiblePanel`'s
header is a flex row, and the meta refused to shrink — so at 430px "15 inactive
· 7 pending · 1 status undetermined" left the title block about 90px and its
hint set ONE WORD PER LINE: "Normalized / register / status / across / every /
canonical / asset." That is § Design's min-width trap from the other side, and
a column of single words reads as a rendering fault on the panel whose heading
is the thing somebody is scanning for. The title takes the room first and keeps
half of it; the meta shrinks and wraps, right-aligned. Only the chevron is
immovable — squeezing a glyph is what makes a disclosure stop looking like one.

**AND A LABEL IN A FILLED LOZENGE OUTWEIGHED THE HEADING IT LABELLED.**
COVERAGE sat in a grey pill two sizes below the summary beside it, so the
quietest word on the note carried the most ink. The fill survives on `warning`
alone, where it is doing a different job: a note that affects the totals has to
be findable in a list of eight.

**AND "WHAT IS MISSING" IS NO LONGER A CARD.** It was a whole panel sitting
directly under the headline numbers, and the facts it carried are not a card's
worth of the reader's attention on the screen they opened to see a portfolio.
It could not simply GO, though, and the reason is the one thing on it nothing
else says: "the index reports 402 marks for this owner; the first 100 were
retrieved" is what stops `Trademarks 100` being read as a total, which is what
§ Quantification asks of every figure here, and the excluded-owner note is
invariant 8's "and what was excluded is reported". So the notes moved into
**Sources**, which is where they belong on the merits rather than as somewhere
to put them: that panel's whole subject is what was retrieved and from where,
it is folded, and its own footer already dates the retrieval. A gap is coverage
Bird did not reach and never a finding about the entity, so it sits beside the
registers rather than beside the counts. The "not searched" half was never at
risk — it is on the metric CARD, as `Not checked`, which is § Live sources
rule 6's actual enforcement point.

**AND ITS META COUNTS REGISTERS, NOT LIMITS.** Putting "4 limits" on the shut
header would put a number about Bird's plumbing where every other panel's meta
carries a number about the entity — § What a reader is never told, arriving on
a disclosure header.

**AND A KIND LABEL ON EVERY ROW OF A ONE-KIND LIST SAYS NOTHING.** The eyebrow
tells a coverage note from a conflict, which earns its place in a mixed list —
and under a heading that already says what the whole list is, it was the word
COVERAGE repeated down the column. `DiscrepancyList` DERIVES it rather than
taking it as a prop, so no caller can get it wrong: one kind does not name
itself, a mixed list always does. A `warning` still carries its lozenge,
because that is SEVERITY rather than kind, and it now reads "affects totals" —
which is the fact, where the kind was a category.

### What a control says about itself

**A PLACEHOLDER THAT LOOKS LIKE AN ANSWER IS WORSE THAN AN EMPTY FIELD.** The
advanced search's class and country filters read `025` and `US` — examples,
greyed, sitting in the slot where a value goes. At 11px on a warm ground a
placeholder and an entry are indistinguishable, so the panel looked filtered by
class and country while the search ran unfiltered: the reader got the whole
register back believing they had narrowed it. **The file already knew the
trap** — the terms field twenty lines up carries a comment saying a greyed-out
placeholder looks exactly like the parser failing — and then repeated it twice.
A placeholder says what the field DOES while empty (`Any class`); the example
moves to a hint UNDER the field, where nothing can mistake it for an entry.

**AND A DISABLED CONTROL NAMES WHAT IS MISSING.** The submit was
`Search ${count} entries`, so at zero the template collapsed to "Search
entries" — two words that read as a field label rather than an action, on a
button disabled at exactly that moment and silent about why. It says "Add a
name to search" while empty and counts only once there is something to count.

**AND A CARD'S OWN NAME MAY NOT BE FAINTER THAN ITS FOOTNOTE.** A metric card's
eyebrow and its hint took the same token and the card still read wrong: 11px
uppercase at 0.08em tracking is perceptibly lighter than sentence case at one
colour, because letterspacing thins the mark a glyph makes. So IDENTIFIABLE
ASSETS sat BELOW "Canonical rights after…" in the ladder. The step is taken on
the metric label rather than in `label-eyebrow`, and that is the distinction: a
STANDALONE eyebrow has nothing to lose to and stays quiet; one competing with a
caption on the same card takes the ink.

**AND A CLAUSE APPEARS ONLY WHEN IT HAS SOMETHING TO REPORT.** "Canonical
rights after collapsing **0** duplicate source records" stated a non-event on
the ordinary case — most profiles deduplicate nothing.

### What a screen says twice

**A ROW CARRIED TWO DOTS FOR ONE STATUS.** A swatch at the mark and a swatch at
the status label 300px away, the same colour, saying the same thing — with the
register's own wording underneath saying it a third time. The leading dot is
the copy that said it with no label attached, so it is the one that went: at
11px a bare dot is a tone a reader has to remember the key for, while the one
at the right edge sits against the word it encodes.

**A CONTROL IS 44px, WHICH § DESIGN ALREADY SAID AND THE BUTTON DID NOT DO.**
`default` was `h-9` and `icon` was `h-9 w-9` — 36px, on a product that commits
to a phone. The segmented controls that switch a page take `fill`, which
already existed for exactly this and was being used on none of them.

**AND THE RECORD FILTERS HAD THE SAME ORPHAN AND A MISMATCHED PAIR.** Three
controls in a two-column grid left half a row of white space under Type, so the
panel read as two filters and a mistake; Sort spans the row it is alone on,
which also says it is a different KIND of control — Type and Status narrow the
list, Sort orders it. And the two actions under one hairline were a raised
button beside plain `ghost` text, so one of the two things a reader can do to
the list looked like an afterthought. They are siblings: one takes the rows away
with you, the other puts them back. Both are outlines at the same footprint now,
and "Export these 24" drops the format — the CSV is named by the file that
arrives, and the count is the part somebody checks before pressing it.

**AND AN ODD SET OF METRICS WAS SQUARED BY STRETCHING THE ORPHAN** — the third
ran the full width and the row read as two sizes of metric rather than one set.
`partitionMetrics` completes the SET instead, promoting the first secondary
measure.

**A TYPE IS A FACT; THE TOTAL IS ARITHMETIC.** `assets` led the row and it was
the wrong card in the first slot: "Trademarks 2" says how many rights there are
AND what kind, while "Identifiable assets 2" says only how many and is the sum
of the two cards beside it. The lead is `trademarks · patents · active ·
pending`, and the total opens the expanded tier.

**AND A RULE AGED INTO THE DEFECT IT WAS WRITTEN TO PREVENT.** A component
equal to its own total was demoted, which was right while the total led the row
— "Identifiable assets 53" beside "Trademarks 53" is one number drawn twice.
With the total moved down, the rule kept firing on the COMPONENT: a portfolio
holding nothing but trademarks had its Trademarks card pulled out of the lead,
leaving three, and the odd-set promotion filled the hole with Pending. So the
one card naming what the entity actually holds was the one card missing, on the
row a reader looks at first. Measured on a real profile — 2 assets, 2
trademarks — the lead read "Identifiable assets · Patents · Active · Pending".
Nothing replaces it pointing the other way: the total is already expanded, and
the composition still travels on its own hint ("all trademarks").

**AND THE ORDER ON SCREEN IS `metricDefs`' OWN, NOT `PRIMARY_KEYS`'.**
`partitionMetrics` FILTERS the defs and a filter preserves source order, so a
key list that reads correctly is not a row that renders correctly — moving a
card means moving its def. `PRIMARY_KEYS` decides which cards lead; the defs
decide the order they lead in.

**A CANDIDATE CARD ALREADY PRINTS THE NAME, TWENTY PIXELS ABOVE ITS CAPTION.**
Both `matchReason` strings opened by quoting `displayName` — which IS the
card's heading — so a list of six candidates said six company names twice each
within thirty pixels, and a "Big Mac" search stacked that defect down a whole
screen. What the sentence is FOR is the relationship to what was typed:
"Appears on US register records matching “Big Mac”." The `Also recorded as …`
clause survives, because an alias is a fact the heading does not carry.

**AND A REGISTER'S OWN WORDING IS LONGER THAN THE ROW IT SITS IN.** The
near-miss list printed `nativeStatus` on a `shrink-0` span — right for a chip,
wrong for a sentence. "New Application — Record initialized, not assigned to
examiner" is 58 characters, so the row grew past the card and the wording was
clipped by the panel's own edge; measured on "Oasis fndr house llc", three of
the first six rows ran off the screen. § Design's min-width trap in its other
form — a flex child that refuses to shrink widens everything around it, and
truncation on the text cannot help while its box cannot narrow. The MARK keeps
its width because that is what a reader scans for; the status takes what is
left and wraps, and the dot moves to `mt-1.5` so it stays on the first line.

**AND A CHIP STRIP DOES NOT DRAW ITS OWN SCROLLBAR.** `no-scrollbar` on the
class row: on a phone the bar is an overlay nobody sees at rest, and on a
desktop set to classic scrollbars it is a grey rule under one chip that reads
as a stray underline on a row of controls. What says the row continues is the
chips clipping at its edge, and that is true on every platform. Only for a
strip whose overflow is visible from its own content — never on a region a
reader has to be told is scrollable.

**AND THE INTERNATIONAL STEP NAMED A REGISTER BIRD NOW READS.** It said "WIPO,
EUIPO and UKIPO are not searched", which was true when written and stopped
being true when § EUIPO, the EU register landed — so a reader was told Bird
cannot see a register it reports beside the US one. The research JOB genuinely
does not run it, which is exactly why the sentence must name what went
unsearched rather than every register that is not USPTO. This line was
corrected once already for describing the build; **a list of names goes stale
the same way a setting does.**

**A CHIP CARRIES THE NUMBER ITS OWN FILTER RETURNS.** `landscape.classes`
counts a mark once per class it is filed in — the right denominator for "how
crowded is this class" and the wrong one for a chip that narrows a list, which
is how a chip reading 25 came to sit above a list of 18. § Quantification
requires every headline number to equal what the corresponding filter returns,
and `mark-landscape.test.ts` now walks every class asserting it.

**EVERY RECORD SURFACE SAID ITS STATUS TWICE AND A LANDSCAPE ROW SAID IT THREE
TIMES.** A pill reading "Registered" sat beside the register's own wording,
which for most records is the word "Registered" — so the line read
`Registered  Registered`, which looks like a rendering fault rather than like
two facts. A landscape row added a dot at the mark, a dot at the label and the
wording underneath: one status, three statements, two dots.

`statusAdds` in `display.ts` decides what the register's string ADDS to the
pill. Nothing when it is the same word; the remainder when it is the pill plus
a qualifier ("Abandoned — Failure to Respond" → "Failure to Respond"); the
whole string when it shares no lead ("Renewed Post Reg."). It is
`collapseRepeatedName`'s rule arriving at a status, and it keeps the
register's own CASING — display may collapse a repetition, it may not restyle
a value Bird did not write. Only a LEADING repeat followed by a separator is
stripped, so "Abandonment notice mailed" is left whole rather than becoming
"ment notice".

**AND "LIVE RECORDS" WAS TRUE OF EVERY RECORD, SO IT DISTINGUISHED NOTHING.**
The badge sat under every profile heading in the green that means REGISTERED,
and there is no seeded dataset — it could never contrast with anything. It is
§ Live sources rule 4 read backwards: the rule is that a source which is NOT a
fresh retrieval must label itself, not that a fresh one must announce it.
`summarizeProvenance` still counts the records, `isDemo` is still the field a
cache or an offline mode would have to set, and the `demo` and `mixed` badges
still render. `SourceBadge` returns null for `live` and nothing else changes.

**A COUNT IS STATED ON THE HEADING IT BELONGS TO — AND THE SENTENCE ABOVE IT IS
GONE TOO, WHICH TOOK TWO PASSES.** The class filter said "Showing 18 in class
009 — 12 live." and the "Live 12" heading forty pixels below said it again. The
first pass took the live count off the sentence and left it stating the
DENOMINATOR, on the argument that a heading cannot say that. It can, and the
sentence had meanwhile become a second restatement of something else: the chip
was fixed to carry the count its own filter returns, so "Showing 18 of 54 in
class 009" says what the selected chip already says. The heading reads
`Live 12 of 31 in class 009` and there is one line where there were two.

**AND `statusAdds` SHIPPED ON THREE OF THE FIVE RECORD SURFACES, FAILING IN
OPPOSITE DIRECTIONS ON THE OTHER TWO.** The rule is one: the pill is the
summary, and the only part of the register's own wording worth a second line is
what it ADDS to that. `PatentRecordSheet` printed the native wording beside the
pill unconditionally, so a record whose status normalizes to the pill's own word
read "Pending Pending" — the exact defect this section exists for, surviving on
the surface a reader reaches from a hundred patent rows. `/asset/$assetId`
printed no wording at all, so the qualifier saying WHY a record is dead —
"Failure to respond", the reason the second line exists — was missing from the
page reached out of somebody's own portfolio. § One logo runner, not two, with
one rule and two failure modes, which is why the guard is on the LIST:
`record-surface-guards.test.ts` now requires every one of the five to run its
status through the one function that decides how much of it to print. Measured
against the code before the fix, it fails on two.

**AND A SHEET OPENS AT A HEIGHT, NOT UNDER A CEILING.** `max-h-[88svh]` alone
let a short record open under half the screen — the record became a letterbox
and Close was the first thing in reach. `h-[88svh]` opens every record sheet at
the same reading height and the body still scrolls for the long ones.

## Language

Use: "recorded owner", "source confidence", "potential discrepancy",
"last verified", "based on available records".

Never: "Company X owns …" as an unconditional legal conclusion, or any wording
implying a live government search ran when it did not.

## Design

A premium research terminal simplified for a normal customer. Near-black ink on
a warm near-white, white paper for documents, a black field where the figures
live, hairline borders, and ROOM — the gutters, sections and panel padding are
roughly double what they were.

**THE PALETTE IS MODELLED ON erewhon.com, AND THAT MEANS THEIR TOKENS RATHER
THAN A MEMORY OF THEIR SITE.** Every value was read out of the page's own
custom properties: `--COLOR-BG` `#fcfbf9`, `--COLOR-BG-ACCENT` `#f5f2ec`,
`--COLOR-TEXT` `#212121`, `--COLOR-ACCENT` `#ab8c52`, `--COLOR-ACCENT-LIGHT`
`#e8d4ae`, `--COLOR-ACCENT-FADE` `rgba(171,140,82,.05)`. Modelling on a
reference is worth nothing if it is done from recollection — the whole point is
that somebody else already made these decisions and shipped them.

**THE GROUND WENT BONE -> SILVER -> HERE, AND THE TRIP IS WORTH KEEPING.**
Silver gave a white card nearly twice the separation bone did — 1.22:1 against
1.125:1 — and it was the wrong trade, because the whole chrome had to go cool
to buy it. This ground is warmer AND lighter than bone, so a card separates by
LESS value still (1.03:1), which is exactly why the hairline stops being
decoration here and becomes structural — the rule the dark surface has always
followed, arriving on the light one.

**AND BODY INK IS 16.1:1, WHICH IS HIGHER THAN THIS FILE HAS EVER RUN.** The
13.6 ceiling was measured against HALATION, which is a light-on-dark problem
worst between 18:1 and 21:1; it does not govern ink on paper, where the
reference sets `#212121` and reads perfectly. `.dark` keeps its own ceiling —
see § One ground, and the dark that is gone.

**ROOM IS SET IN FOUR PLACES, NOT FIFTY.** `AppShell`'s main padding, `Panel`'s
padding, `SectionHeading`'s margin and `LongText`'s measure carry the whole
rhythm, so widening them widens every screen without touching a route. A panel
is 24px on a phone and 28px above it, against the 16/20 it had; a recitation is
15px on a 1.8 line height with a 58-character measure, which is the single
change a reader working through four thousand characters of goods and services
actually feels.

**AND THE REBRAND PUT THE BRAND IN THE INK SLOT, WHICH UNDID EXACTLY THAT
RULE ONE LEVEL UP.** `--foreground` was the forest and `--primary` a moss, so
body copy, a heading, a figure, a link and a live registration were one hue at
four lightnesses. Measured: **a LINK sat 1.44:1 from the body text around it,
in the same hue** — not an accent at all, just text a reader discovers by
hovering, which on a phone never happens. And the `--positive` green that means
REGISTERED had a screen full of green to compete with.

The rule was right and the palette had stopped obeying it at the chrome level.
A categorical colour reads as categorical only against a LOW-CHROMA FIELD, so
the chrome is warm-neutral now — `--foreground` `#2f2e29` at 13.6:1 on a card
(up from 12.9, so nothing is traded for it) and `--muted-foreground` `#6a6965`
at 5.5:1. The four status tones are the only hues on the screen.

**`--brand` IS ITS OWN TOKEN, AND THAT IS THE POINT.** Forest survives on the
things a brand is actually made of — the mark, the wordmark, the sidebar, the
share card's wordmark — and nowhere a hue has to mean something. Naming it
separately is what stops a later ink change quietly taking the brand with it,
and `INK.brand` on the share card is the same rule in the second copy.

**AND THE ACCENT IS A VALUE, WHICH IS WHERE THIS STARTED.** It was indigo,
then a greyscale graphite, then a moss, then `#00579a` — each hue chosen to
carry no register meaning, and each one still a sixth colour on a screen where
green is REGISTERED, amber is PENDING, bone is DEAD, hatched grey is
UNDETERMINED and terracotta is a failure. A reader does not learn that one
colour means nothing; they learn that colour here is unreliable, which costs
the five that do. `--primary` is `#57534a`: 7.7:1 on a card, white on it 7.7:1
so a filled control needs no separate treatment, and no hue at all. **The underline is the affordance** — `.link` draws it always,
at 32% of the text colour, never on a hover a phone does not have.

**THE ACCENT IS A VALUE, NOT A HUE, AND STATUS IS THE ONLY COLOUR LEFT.** It was
indigo — a filled blue submit button, a blue focus ring, blue links, a blue
selection wash and blue chart bars — and every one of those competed with the
green, yellow, black and red that MEAN something on the same screen. A colour
here should encode a register fact or nothing.

**AND THE RULE SURVIVED A REBRAND INTO A GREEN PALETTE, WHICH IS THE ONLY
REASON THE REBRAND WAS SAFE.** Bird's ink is a forest — `#1c3810`, 11.5:1 on
the ground — and it clears `foreground`'s old contrast bracket, so it behaves
as NEAR-BLACK and reads as ink rather than as "a green". That is what keeps the
brand out of the status range: `--positive` still means REGISTERED and has to
stay the only green on the screen that carries information. A brand colour a
reader could mistake for a status would have broken the oldest rule in this
palette on the day it arrived.

- **`--primary` is the accent AS INK**: `#34502c` — a moss, 8.7:1 on a card.
  Deliberately BETWEEN the two neutrals already in use — darker than
  `muted-foreground` (`#5e6a48`, 5.1:1) so a link outranks secondary text,
  lighter than `foreground` (11.5:1) so it does not dissolve into body copy.
  With value carrying the whole signal the three steps have to be far enough
  apart to read as three. Links, a ranked bar, a progress band, the skip link.
- **A FAILURE IS THE ONE TONE THAT MUST NOT BE GREEN.** `--destructive` is a
  terracotta (`#8f4322`), because a failure sitting in a green palette needs to
  be unmistakably not-brand, and a terracotta is what sits with sage without
  belonging to it.
- **THE PALE CHARTREUSE IS A FILL, NEVER A SWATCH.** `--highlight` (`#ddebae`)
  measures **1.04:1 against the bar track** — invisible as a graphic, which is
  the exact defect the old grey `dead` segment was fixed for once already. It
  is a badge or a primary action with forest on it (10.2:1) and nothing else.
  `--undetermined` is the sage that took the fourth bar segment instead.
- **AND THE BAR'S SEGMENTS DO NOT TOUCH.** On bone the four status swatches are
  darker and closer together than they were on white, so a 1px hairline of the
  ground runs between them: the adjacent-segment rule is satisfied by
  SEPARATION rather than by four hues a light track cannot hold apart.
- **A raised control is a BEZEL, and that is why it is not `bg-primary`.**
  `--control` / `--control-edge` are the two ends of a top-lit gradient, over a
  `border-strong` hairline and `shadow-control`. Three values; no single token
  raises a control off a surface, and the one that tried made every link on the
  page the same colour as a submit button. The pair flips which end is lighter
  between themes — `from-card to-secondary` is top-lit in one theme and
  bottom-lit in the other, whichever way round it is written.
- **A LINK IS UNDERLINED, because it can no longer be blue.** These were
  `text-primary hover:underline`, where the hue was the affordance and the
  underline was a flourish. Take the hue out and `hover:underline` carries the
  whole job — and a hover does not exist on a phone, a size this product
  commits to. "Advanced search" in graphite with nothing under it is a heading.
  The `link` utility draws the rule always, at 32% of the text colour, and
  hovering darkens both rather than conjuring one. A ROW TITLE in a table or
  list is not this: it stays `text-foreground` with `hover:underline`, because
  underlining every title is noise and the row already reads as a row.
- **A DISCLOSURE MAY DROP THE UNDERLINE; A LINK MAY NOT.** The rule above names
  "Advanced search" as the example of what goes wrong without one — but that
  control opens a panel in place rather than navigating, and a disclosure has an
  affordance a link does not: the chevron, which points down when there is
  something to open and up when there is something to close. It answers the same
  question the underline was answering, without a hover, and `aria-expanded` says
  it again to a screen reader. Take the chevron away and the underline has to come
  back; `focus-guards.test.ts` pins that. Its padding also means it clears its own
  focus ring, so the `ring-offset` that used to hold the ring off bare glyphs is
  gone — an offset on a padded control detaches the ring from the shape it hugs.

**THE TRIM IS THE ONE TOKEN WITH A RULE ATTACHED TO ITS NAME.** `--trim` is
the reference's `--COLOR-ACCENT` (`#ab8c52`) and it may be a HAIRLINE or a WASH
and nothing else — never a fill, never a swatch, never an ink. Measured, it
sits at hue 82.0 where `--warning` sits at 73.8: eight degrees apart, and
**1.68:1 against each other**, nowhere near the 3:1 two graphical objects need.
A gold chip beside an amber PENDING chip is one colour to a reader glancing.

**AND THE REFERENCE DOES NOT FILL WITH IT EITHER**, which is what settles it
rather than taste. Their own `--BTN-PRIMARY-BG` is `#e8e7e3` with a `#212121`
border; the gold is `--BTN-SECONDARY-BORDER`, `--COLOR-ACCENT-LIGHT` and a five
per cent wash. So it arrives here doing the job it does there: the rule under a
section heading, and nothing more.

**Focus is the one place the neutral must not go pale.** An indicator needs
3:1 against its surroundings and the silver a control is made of is 1.2:1 on
a white card, so `--ring` takes the accent's INK value, not its surface.

- **The charts are a grey ramp.** Only two series are drawn, and adjacent
  segments of a stacked bar need 3:1 against EACH OTHER, not just against the
  card: 12.7:1 and 3.6:1 on the card, 3.5:1 between them.
- **The brand mark USED to keep the indigo and not follow**, on the argument
  that it appears in a browser tab and a link preview and never beside a
  control — the one place a colour identifies rather than competes. That
  argument survives the rebrand with its terms reversed: the brand IS a colour
  now, so the mark takes the ink and the ground tokens themselves.
  `brand-assets.test.ts` pins both, and pins them AS PIXELS — see § Brand
  assets, where the old hex sat in a corner nobody looks at through a whole
  rename.

**TWO FACES, AND THE FALLBACK STACK IS PART OF THE CHOICE.** Hanken Grotesk for
everything, Instrument Serif for MARKS AND TITLES ONLY — the rule this product
has always had, now with a face chosen rather than whatever `ui-serif` happened
to resolve to (the same sentence set as New York on an iPhone and Times on
Windows). Both fall back to the system stacks, both are linked with
`display: swap`, and the preconnects are load-bearing: a webfont blocks first
paint on a cold cache without them, and a register answer must never wait on a
font. `fonts.gstatic.com` needs the `crossorigin` flag, because the font files
are CORS requests and a preconnect without it opens a connection the fetch
cannot use.

**THE GROUND IS A WARM BONE AND CARDS ARE WHITE, AND THE PREMISE BEHIND THAT
WAS CARRIED FOR A WHOLE REBRAND WITHOUT BEING RECHECKED.** A card is separated
by its own value, not by a heavy border or shadow — that single relationship
carries most of the surface design, and it is why panels can stay quiet.

"On a near-white ground a white card is invisible" was true, and is why the card
was an off-white `#fbfbf5`: against the OLD ground (`#f7f6f3`, L\* 97) pure white
had barely two points of lightness to work with. The rebrand moved the ground
down to bone (L\* 95.3) and nobody re-derived the card from it, so every panel
kept a value chosen for a surface that no longer existed and stood off its
ground by **1.083:1** — no separation at all on a phone in daylight, and it read
as one flat field with the panel edges lost in it.

White against bone is **1.125:1** and 4.7 points of lightness, half as much
again, and every value on a panel gains with it: body text 12.5 → 12.9, muted
5.6 → 5.8, the registered swatch 4.3 → 4.4. **The same correction runs in dark
mode**, where "lighter than the ground" is the whole separation and the card had
the identical problem — lifted from `0.235` to `0.26` against a `0.19` ground.

**THE SHARE CARD DOES NOT FOLLOW.** In the app a card is white so it stands off
the paper; the share picture is not a card on anything — it arrives alone in a
message — so its surface is Bird's paper, the bone. `INK.card` points at
`--background` and `card.test.ts` pins it there. Following `--card` would turn
the one branded artifact Bird sends into a white rectangle.

Radius is 6px (`--radius: 0.375rem`) — see § One radius, one control height. Recurring patterns: a **segmented pill control** for
switching between views of the same thing, **rounded status chips**, grouped
cards under an eyebrow label, and a left sidebar for navigation on interior
routes — the landing page deliberately has none.

Avoid: game or cartoon styling, glassmorphism, heavy gradients, oversized
rounded cards, decorative dashboard clutter, AI sparkle effects.

**DEEP GREEN, BRIGHT AMBER — AND PUSHING BOTH LIVE STATES BRIGHT WAS THE ERROR
THAT CAME BEFORE.** The first bone palette tuned all four status tones to
harmonise with forest, which put every one of them inside a **62° slice** of the
wheel — the same slice as the entire chrome — at nearly one lightness.
Registered, pending and undetermined measured **1.10:1 to 1.24:1** against each
other: three identical greys with the colour turned off, three olives under
deuteranopia. Harmony is the opposite of what categorical data needs.

Separating them means moving them apart in VALUE as well as hue, and the shape
of that is asymmetric: **registered goes deep (`#068a44`, L\*50) and pending
goes bright (`#ffab00`, L\*76)**, 26 points apart. Measured on the
registered/pending pair, the one a reader most needs:

|              | today    | before |
| ------------ | -------- | ------ |
| normal       | **2.34** | 1.12   |
| greyscale    | **2.32** | 1.12   |
| deuteranopia | **2.85** | 1.28   |
| protanopia   | **2.08** | 1.04   |

**A BRIGHT FILL IS POSSIBLE HERE ONLY BECAUSE OF ITS EDGE, AND THE OLD RULE
FORBADE IT BY ACCIDENT.** Requiring each swatch to clear 3:1 against the card
FROM ITS FILL ALONE caps the lightest usable tone near `L*54` and rules out
every vivid colour — which is exactly how this palette got timid, and it was
written down as "a bright yellow cannot exist on a near-white page". It can. A
graphical object may take that contrast from its BOUNDARY instead: `.swatch` is
a hairline of `--swatch-ring`, and `#ffab00` goes from **1.8:1 unringed to
12.5:1 with it**. That is the conformant construction rather than a workaround —
it is how every chart library puts a yellow slice on a white page. **Any swatch
that does not clear 3:1 on its own MUST carry it.**

**AND ONLY ONE BUCKET GETS A RING, WHICH TOOK TWO TRIES TO SEE.** The ring was
one ink at 55%, then one in each bucket's own hue. Both answered the wrong
question. It exists for a single reason — a fill too light to clear 3:1 takes
that contrast from its BOUNDARY instead — so the test is simply whether the
FILL already clears it.

Measured against the track: **positive 3.98, dead 14.41, undetermined 3.02,
warning 1.70.** Three of four carry themselves, and drawing an edge on them
anyway is what framed the near-black `dead` segment — the widest one on most
bars — in a hairline measuring **4.79:1 against its own fill**, three and a
half times louder than any other edge on the screen. That frame was the
complaint, and the answer is not a lighter ring; it is none.

So `--swatch-ring` defaults to TRANSPARENT and `--ring-warning` is the one
rebind. **THE AMBER IS THE EXCEPTION BECAUSE A REAL AMBER ON A NEAR-WHITE
GROUND IS THE ONE FILL THAT CANNOT BE SEEN BY ITSELF**, and its edge is already
at the floor: `#c97900` is 3.02:1, and a LIGHTER amber reaches **1.24:1**
against the track, which is no edge at all. Requiring the fill to carry its own
contrast is what made every tone an olive, which is the trap this whole section
exists to name.

**AND `undetermined` WAS NUDGED RATHER THAN RINGED.** It sat at 2.53:1, failing
by a fraction, so `#9a9a95` became `#8c8c87` — ΔL 0.046, still 4.77:1 from
`dead` — and joined the three that need nothing. In DARK the same rule leaves
no ring at all: every fill there clears on its own once `undetermined` is
lightened to `#716f6b`.

**A THIN GRAPHIC TAKES THE TEXT WEIGHT, NOT THE SWATCH.** A 3px rail or a 6px
progress pip has no room for a ring inside it, so the unfinished-research rail
and its step pips take `-foreground` — which is also what they were drawn in
before the swatch went bright, so nothing about them changed.

**Status colour is TWO tokens per tone, and they cannot be one.** `--positive`
and `--warning` are the SWATCH — the dot, the bar, the wash, the border — and
carry the hue at full strength: `#068a44` and `#ffab00`. `-foreground` is the
same hue taken down to a legible weight for text: `#046437` (7.0:1 on card) and
`#7a5200` (6.7:1).

They were one each, so the text was the only thing carrying the tone, and
"pending" therefore read BROWN — its text was `#422200`, and no amount of yellow
elsewhere survives a dark brown label sitting in the middle of it. Registered
had the matching problem in reverse: `#1b7a66` is a deep teal, not a green.

The split is forced by contrast, not by taste. A colour bright enough to read as
an amber sits near 1.8:1 against a card, where readable text needs 4.5:1 — so no
single value can be both, and the ring closes that gap for the swatch END only.

**An OUTSTANDING thing is yellow; a FAILED thing is red; the accent stays a
link.** The unfinished-research card was the app's accent — indigo at the time,
and also what a link and a primary action were drawn in — so on a panel whose
whole point is "you left something half-done" it read as decoration rather than
as a state, and a reader scanning `/saved` took it for a heading. That card
leaving the accent is the same argument the accent itself later lost by, so the
rule now holds in both directions: a hue on these screens means a status, and a
status is drawn in a hue. Worse, `needs-attention` was the yellow
one, which put the LESS urgent of the two in the louder colour. The ladder is
now the one `ResearchOutcome` already used: warning for a gap or a hold,
destructive for something that actually failed. A failed step's pip is red in
either tone, and an unfilled pip is a neutral rather than a lighter shade of the
card's own hue, which on a 20% wash of that hue was invisible.

Two consequences to keep:

- **Text uses `-foreground`; only fills and swatches use the bare token.** A
  `text-warning` anywhere is a 1.8:1 label. Dark mode inverts which end is
  readable, so `-foreground` is light there — it was dark in both modes once,
  which would have put `#422200` on a near-black panel.
- **A bright fill needs DARK ink on it.** White on `#ffab00` is 1.9:1, so the
  bar's pending segment labels itself in `--warning-foreground` where every
  other segment takes the light one. `BUCKETS.ink` carries that per bucket.
- **At 11px the DOT carries the tone, not the text.** A yellow dark enough to
  read at that size has stopped looking yellow. Status labels in dense rows pair
  the swatch dot with muted-weight text, which is what `StatusPill` and
  `asset-view` already do.

**A DEAD THING IS BLACK — AND IT IS `--dead`, NOT `--foreground`, WHICH IS A
CORRECTION.** The two were byte-identical (`#1c3810`, contrast **1.00:1**), so
the widest segment of a landscape bar was painted the colour of the verdict
above it and of the wordmark: a reader could not separate the data from the
furniture. `--dead` is a neutral near-black (`#1f1e1a`, 16.1:1 on card) that
inverts to a bone in dark mode — the strongest swatch the surface has, at either
end, which is what a settled fact should be.

Before that it was `border-strong` — **1.39:1 against the `muted` track it sits
in**, below the 3:1 a graphical object needs to be seen at all. So the "Pixate"
landscape (four marks, all dead) rendered a bar that was 100% full and looked
EMPTY, on a panel whose entire finding is that those four marks exist. Grey said
"nothing here" about the one bucket holding everything.

**UNDETERMINED IS A SOLID GREY, AND IT WAS A 45° HATCH.** The argument for the
texture was a SECOND CHANNEL: every other bucket is told apart by hue and
value, a reader can lose both, and a texture survives greyscale, colour
blindness and a bad screen alike where no pair of hues can promise it.

That is true, and it was buying protection this particular bucket does not
need. Measured: `undetermined` is **5.70:1 from `dead`** and 2.53:1 from the
track, so it is told apart by VALUE alone with the colour turned off — which is
exactly what greyscale is. What the stripe cost was legibility at the size it
is actually drawn: a 10px bar segment and an 8px legend dot, where a 3px repeat
reads as a rendering artefact rather than as a fourth status. A second channel
is worth having where the first one is weak, and here it was not.

The share card drops its hatch with it, for the reason it drew one in the first
place — the card and the screen disagreeing about what a bucket looks like is
the second-copy defect this palette already paid for once, and
`status-colour-guards.test.ts` pins the amber edge across both, and that the
other three carry none.

**AND THE PROFILE DREW NONE OF THIS, ON THE ONE PANEL WHOSE WHOLE SUBJECT IS THE
STATUS SPLIT.** Everything below was built on the mark landscape and never
reached `DistributionPanel`, which rendered four separate 6px rails — and
painted every one of them `bg-primary/70`. That is the LINK colour, the hue
moved to `#00579a` precisely so it could carry no register meaning, so
registered, pending, dead and undetermined were one colour on the profile and
four on a landscape two hundred pixels away. The "one colour, two jobs"
diagnosis the whole palette change came out of, surviving on the surface it was
least defensible on. It was also folded shut behind a summary, which is a bar
both too small to read a tone off AND hidden — "a fold may move an answer, never
hide one" broken twice in one panel.

`StatusBar.tsx` is the one definition now: the buckets, the 28px bar, the label
rule and the legend, used by the landscape and the profile alike. A screen
chooses WHICH counts to show and never gets its own opinion about what a bucket
looks like. `status-colour-guards.test.ts` pins both halves — the buckets are
defined in exactly one module, and a status distribution is rendered by the
component that owns them, never by the generic accent-coloured `Bars` that
remain correct for asset type and jurisdiction. It fails on three of its four
assertions against the code before the fix. **It also caught itself on its first
run**: the comment explaining that a bucket must never be `bg-primary` contains
the string `bg-primary`, so the guard strips comments before scanning — a guard
that fails on clean source is one somebody switches off, which
`operator-detail.test.ts` already documents one directory over.

**THE BAR IS A PROPORTION AND THE LEGEND IS THE NUMBERS, AND IT WAS BOTH IN
BOTH PLACES.** It went to 28px with each segment carrying its own count, on the
argument that a labelled segment survives greyscale, colour blindness and a bad
screen all at once. The argument is sound and the conclusion was wrong here,
because the legend directly beneath already carries every count: measured on a
real landscape, **48, 28 and 72 were each printed twice within 60px of each
other** — § What a screen says twice, on the panel that states the finding.

So the segment keeps the one thing only it can say — how much of the field this
bucket is — and the legend keeps the numbers. Nothing is lost to greyscale: the
counts are still text, still beside their own swatch, and the `aria-label`
still reads the whole split. **It is also what the share card has always
drawn** — a 22px rail on a 1200px card, about 2% of its width, no figure inside
it — and a card disagreeing with the screen it came from about what a bar looks
like is the second-copy defect this palette paid for once already.

The ladder tracks CERTAINTY rather than importance: black is a settled fact,
grey is a status Bird could not resolve. That WIDENS the gap the dashed
`StatusPill` border already asserts — "we could not tell" must not look like
"dead" — rather than narrowing it, and it survives dark mode, where `--dead`
inverts to a bone: the strongest swatch the surface has, at either end.

Dead has no hue, so it is the one tone where the TEXT is also the swatch and
takes `--dead-foreground` rather than a dimmed variant. The legend's
own labels stay uniformly muted regardless — a key is not a status, and singling
one entry out would make the key say something its dots already say better.

Support 320px through large desktop. Semantic headings, labelled form controls,
visible focus, keyboard navigation, and loading / empty / error / completion
states everywhere. Reduced motion is honoured globally in `styles.css`.

Two layout traps this codebase has already hit twice — see
`scripts/layout-guards.test.ts`:

- A grid or flex item defaults to `min-width: auto` and will not shrink below
  its content, so one long string widens the page. `min-w-0` opts out.
  **IT HAS NOW LANDED THREE TIMES**, most recently on the landing page: a search
  recorded as "AAA Internet Publishing Inc.'s US Patent No. RE47,533" made the
  recent-research column 481px wide inside a 358px grid cell, and the whole page
  scrolled sideways — 497px against a 390px screen, with the wordmark cut off
  the left edge. The rows inside already truncated, and that is not enough and
  never could be: `truncate` needs a bounded width and `min-width: auto` is
  precisely the absence of one, so the guard belongs on the ITEM rather than on
  the text.
- A flex item that _may_ shrink to zero will do that rather than force its
  sibling to wrap. Give it a `basis-*` when it must keep a usable width.

Recharts is used **only** for the filing-activity time series, where axes and
hover detail materially help. Ranked breakdowns use compact CSS bars.

### The Oura redesign: dark is the app now

**THIS REVERSES "NOTHING ELSE IS EVER DARK", ON THE OPERATOR'S ASK.** The
operator asked for the whole app in Oura's register — a misty dark ground,
bone ink, soft cards, thin numerals over a serif display — and the canvas at
`design/` (published as the "Bird — Oura-style redesign" artifact) is the spec.
`<html>` carries `className="dark"` and the `.dark` block is where the palette
lives; `:root` is kept intact because `card.test.ts` pins the share card to it
and the card is still painted on bone.

- **The mist is two radial glows over the slate, never a photograph.** Oura
  sets every screen over a picture; Bird has none that is a register fact and
  does not invent decoration that looks like one.
- **Cards stay OPAQUE.** Glass would be the closer copy, but a swipe card has
  a "Clear" panel behind it — § Motion records that a translucent card printed
  "Clear" through every row.
- **Status hues are still the only colour**, re-derived for the slate: deep
  green and amber became light ones because on a dark ground the readable end
  of a hue is the light one.
- **Radius is 16px inside `.dark`.** The 6px ceiling below was argued for a
  warm paper ground; on the mist a cut edge reads as a slab.
- **Still to build from the canvas:** the landing hero (eyebrow, serif
  headline, glass segmented control), the landscape verdict as an arc over a
  thin numeral, the record header centred over its status pill, and the
  bottom navigation pill. The tokens are done; those are component changes.

**LIGHT IS WHERE A NUMBER IS. PAPER IS WHERE A SENTENCE IS.** That rule held a
third surface up for months — `.instrument`, a dark FIELD a region opted into
because it held a figure — and it is gone. The rule survives; the ground did
not.

**THE TEST IS THE INK, NOT THE PRESENCE OF A NUMERAL, AND THAT TOOK TWO
PANELS TO LEARN.** The profile's METRIC BLOCK read as figures because it has
figures in it: counted, four lead cards carry three numerals and about forty
words, and one card — PATENTS — has no number on it at all, because § Live
sources rule 6 gives an unchecked source a state rather than a count. Measured
at 430px, the field's three tints are sized in PER CENT, so inside a block that
small they cover all of it and no dark end survives: the panel flattened to a
mid-grey, and `muted-foreground` — a value chosen against the VOID — was being
read on a cell two lifts brighter than the ground its contrast was measured on.
"No patent register was searched — this is not a count of zero", the sentence
that exists to stop a hole reading as a zero, was the least legible thing on
the page.

**AND THE 128px NUMERAL WENT WITH THE GROUND, ONE STEP LATER.** The count was
pulled out of the verdict and set as a display figure, on the argument that the
answer is a NUMBER and should be the light source for the panel around it. That
belonged to the dark: a hairline numeral is a light source when there is
something to light. On paper it is simply very large — measured, the figure
alone was 128px on a 390px screen and pushed the bar, the legend and the caveat
most of a fold down, for an answer that reads whole in one line at 17px. The
share card is the check, and it has always set this verdict as ONE SENTENCE at
a size chosen to fit; a screen that shouts where the card speaks is the
second-copy defect arriving in the type rather than in the palette.

**AND THE LANDSCAPE VERDICT WENT TOO, WHICH THE INK TEST DID NOT PREDICT.**
That panel really is one numeral and two sentences with nothing to read past
them — the case the rule was written for, and it read perfectly well. What was
wrong is the thing a contrast measurement cannot see: **a black rectangle
dropped into a warm near-white page is a different OBJECT, not an emphasis.**
It read as a widget somebody embedded, and it had to null its own border
(`border-transparent`) to stop looking like a card sitting on a card.

**WHAT MADE THE FIGURE THE LIGHT SOURCE WAS NEVER THE GROUND.** It is the TYPE
— a hairline numeral at 128px, the only thing on a Bird page set at that weight
— which is exactly how `card.ts` has always drawn this same verdict on the same
bone, and that card is the version of the panel people actually forward. The
screen and the picture now agree, which is the second-copy defect the palette
already paid for once, resolved in the other direction.

So: `:root` is paper, `.dark` is a reader's choice, and nothing else is ever
dark. `figure-display` keeps the SHAPE of a figure and names no ground;
`theme-guards.test.ts` holds that rule and the `var(--color-*)` alias rule,
which are the two that outlived the surface — deleting a live rule's only guard
along with the surface it was discovered on is how a regression gets in quietly.

**WHERE THREE.JS EARNS ITS PLACE, AND WHERE IT IS REFUSED.** The drifting field
that lit the dark surface was CSS — three blurred radials and a slow transform
— and a WebGL context, a shader and the library that draws them would have
bought nothing a 64px blur did not already do, at the cost of a GPU on every
phone that opened the page. That surface is gone and the argument is not: this
is the bar anything of the kind has to clear. The filing-activity wave is SVG: four offset strokes of one path, a real series Bird already computes,
which a canvas would make harder to label and impossible to select. Panels,
chips and the sheet keep `--ease-spring` and `--ease-spring-snappy`, already
sampled from a damped-harmonic solution. The ONE surface where the third
dimension is the data rather than the styling is the **design-code field** —
thousands of marks positioned by shared codes with a rank axis a reader can
push into, a point cloud at a scale the DOM cannot draw and a shape a bar chart
cannot hold. It is not built yet; when it is, the context mounts on a logo
search and is released on leave, and a device that declines it gets the ranked
rows, which were always the answer.

**AN INFINITE ANIMATION NEEDS ITS OWN RESTING STATE, AND THE GUARD'S LIST IS NO
LONGER HAND-HELD.** The global reduced-motion rule collapses an animation to
one 0.001ms pass, which parks it on the FINAL frame — so the drifting field has
to be given an explicit still position. `motion-guards.test.ts` used to hold two
names written by hand, so the field became a third infinite animation with
nothing requiring it to rest anywhere; it now reads every `animation:`
shorthand that says `infinite` out of `styles.css` and demands each one name a
selector inside the reduced-motion block. A lexicon always misses one.

### Design canvases

`/design` produces a canvas of `.dc.html` artboards under `design/`, published
as an Artifact the reader can edit and export.

**A CANVAS IS THE SPEC, NOT A MOCKUP. BUILD IT INTO THE APP, ALWAYS, IN THE SAME
SESSION — do not wait to be asked.** A design that stops at a picture is a
second source of truth that starts drifting from the app immediately, and the
gap between "here is what it should look like" and "here is what it does" is
work somebody has to do later with less context than you have now.

**`/design` MEANS DESIGN AND BUILD. THE CANVAS IS HALF THE DELIVERABLE, NEVER
THE WHOLE ONE.** This rule was already here, in these words, and it was still
missed twice in one session: an operator-panel canvas was published, handed
over, revised, handed over again, and the app was never touched. Both times the
handover ENDED with an offer to build it — which is the failure, not a
mitigation. So, concretely, and in the order they happen:

1. Publish the canvas and hand over the link. That part was never the problem.
2. Then, in the SAME turn, build it. Do not stop, do not ask, do not offer.
3. Take the shipped artboards off the canvas and re-save it, per the rule below.
4. If the build needs something that does not exist yet — a table, a read path,
   a credential — BUILD THAT TOO. "It needs instrumentation first" is a
   description of the work, not a reason to hand back a picture.

The only thing that stops the build is a decision that is genuinely the user's
and that no default can stand in for — what to store about people, what to
charge, what to delete. State the assumption, build everything that does not
turn on it, and ask about the rest AFTER the code is in. A question asked
instead of the work is the thing this rule exists to prevent.

**"I flagged it in the handover" IS NOT COMPLIANCE.** Naming the rule and then
not following it reads worse than missing it, because it proves the rule was
read. If the build is genuinely too large to finish, ship the part that stands
on its own and say which part is missing — never nothing.

**Which artboards are specs depends on why they exist, and the canvas has to say
so.** A request naming several SCREENS makes each one a deliverable — build them
all. A request naming one screen makes `Main` the deliverable and the rest
alternates for the DECISION: a named axis, or states that stress-test the layout
(the crowded case, the empty case). Build an alternate only when it is chosen,
and say which you would ship and why. Give every artboard a `title` in
`canvas.json` that makes its role obvious.

**A shipped artboard comes off the canvas.** The canvas is the working surface
for the brief in hand, not an archive — a spec that is already in the app is
another copy of the app that nobody updates. Git holds the history.

Two things a canvas never overrides. The domain rules still govern — a design
depicting a score, a verdict or a number that does not reconcile is wrong, not
a brief. And the app's real tokens win over anything drawn: lift resolved
values out of `styles.css` and the existing components rather than eyeballing
them, and pair `spring` / `spring-snappy` with an explicit `transition-[…]`,
because those utilities set timing and duration only and animate nothing on
their own.

The `.dc.html` artboards and `canvas.json` are tracked source. The seeded page
is gitignored — it carries the whole canvas editor inline at ~2.3 MB, is
regenerated from the artboards on every change, and goes stale as soon as
anyone edits the design in the browser.

### Motion

Two spring curves in `styles.css`, sampled from an actual damped-harmonic
solution and expressed as `linear()`. No animation library — a cubic-bezier is
monotonic between its endpoints and cannot express overshoot at all, which is
why "ease-out with a bit of bounce" always reads as a slide.

- `spring` / `--ease-spring` (600ms, 4.6% overshoot) — layout: panels opening,
  bars filling, anything that moves a box.
- `spring-snappy` / `--ease-spring-snappy` (300ms, barely overshoots) —
  controls: chips, cards, markers, press feedback.
- `useSpringNumber` integrates the same model per frame for a **value** that
  animates, which CSS cannot interpolate. Reduced motion jumps to the target.
- Duration travels with the curve. A 150ms spring is a slide with a kink in it.
- Overshoot stays under 10%. Past that it reads as a toy rather than as weight.
  `scripts/motion-guards.test.ts` pins the curves and asserts they land exactly
  on 1 — a curve ending at 0.998 parks every element it drives just short of
  its target, silently.

**An infinite animation needs its own reduced-motion resting state.** The global
rule collapses animations to one 0.001ms pass rather than removing them, which
parks them on the FINAL frame — a travelling band ends up off the edge of a
track that then looks empty, and gradient-clipped text stays transparent. Both
are given explicit static states; the guard test requires it of any new one.

**RETURNING TO A TAB IS NOT A REQUEST TO RE-RUN A SEARCH.** React Query
refetches on window focus by default and every search hook carried a
one-minute `staleTime`, so leaving Bird open for three minutes and coming back
re-ran the whole landscape — the progress band and "Resolving …" drawn over an
answer already on the screen. Nothing on a register moves that fast: USPTO
publishes daily and the index Bird reads refreshes daily, so the re-run spends
a metered call and a rate-limited page walk to redraw the same records, and a
one-minute `staleTime` was claiming a freshness the source does not have.

Bird already has both halves of the honest answer to "has this changed?" — a
profile's "Verified N ago" beside a Refresh control, which is a re-check
somebody ASKED for, and § Watching a record for a change they did not stay to
watch. `refetchOnWindowFocus` is a third mechanism that answers neither and
moves the timestamp while nobody is looking. `refetchOnReconnect` is left
alone deliberately: a request that failed because the network was gone should
retry when it returns, which is recovering from a failure rather than
re-running a success.

**AND A PROGRESS LABEL NAMES THE SEARCH THAT IS ACTUALLY RUNNING.** "Resolving
“Instagram” against both registers…" was hardcoded, so it was only ever true
under one setting of the control directly above it — and then stopped being
the default one. A sentence describing a search Bird is not running is a count
for a request that never went out, in the one place a reader is watching for
progress.

**A progress bar states what is measured, or it is indeterminate.** The research
retrieval is one server request that reports no milestones, so while it runs the
bar shows a travelling band and a live elapsed time — both true — and no
percentage. A bar creeping upward on a timer is a number nobody measured, which
is the one thing this product does not do. See `ResearchProgress.tsx`.

**Every open request shows the SAME band, from one component.** `ProgressBand`
is the bar; `PendingBar` adds the sentence for the places with no heading of
their own. Entity resolution, a serial lookup and an article ranking are each
one server round-trip with no milestones, so every one of them is indeterminate
for the same reason the research bar is — and none of them may grow a
percentage. It is one component because it was three different treatments on
one screen: a bare line of text reading "Resolving “Instagram”…", a second bare
line for a serial, and a spinner in the article panel, with a fourth copy of the
band's markup inside `ResearchProgress`.

**And a FINISHED job has no percentage either, which cost the more serious bug.**
The figure came back once the request resolved, and it read **100% on every job
Bird has ever run** — including the ones that searched six sources of eight. A
`not-checked` step is settled, correctly, because the job will never wait on it
again; `stepProgress` counts it; and `international` is ALWAYS not-checked, since
no WIPO, EUIPO or UKIPO adapter exists. So `settled / total` was 8/8 by
construction, and "Research complete · 100% · 8 of 8 settled" sat on top of steps
that each said, correctly, that a whole family of registers was never searched.
That is § Live sources rule 6 broken by a summary rather than by an adapter.

`jobCoverage` replaces it with the SPLIT — `ran`, `notChecked`, `failed`, summing
to `total` exactly — and names the reasons. Three things hold it up:

- **No single figure can be honest here.** Any one number folds "we searched it"
  and "we could not" together, and that fold is the whole problem. The split
  reconciles by counting markers in the list underneath, like every other
  headline number in Bird.
- **The gap is a DISCLOSURE, not an alarm.** Nothing failed: what ran returned
  valid records and what did not was never configured. So the summary carries a
  dash, the same glyph the not-checked step markers use — never an exclamation
  mark — and the heading is "finished with gaps", not "incomplete". Dressing a
  coverage note as an error is the opposite mistake to hiding it, and
  `stepSummaries` already refuses to count coverage notes as discrepancies.
- **It is stated loudly ONCE and quietly thereafter.** The reasons are named in
  the summary, where a reader cannot miss them; in the list the step keeps a
  dashed marker and a neutral chip, and its reason takes the place of the result
  rather than sitting under a number that does not exist.

**EVERY SEARCH LEAVES A ROW THAT SAYS WHAT IT WAS AND HOW FAR IT GOT.** Only
one kind of search used to leave anything with a state: an entity job, created
when somebody picks a company out of the candidate list, rendered as an
`OpenJobCard`. A mark landscape, a patent search, a serial lookup and a bulk
name check all landed in the history as a name and a date — so a session of
real work showed one card and six inert lines, which reads as the feature being
broken rather than as it meaning something narrower than its heading.

- **THE JOIN WAS WRITTEN FROM THE BEGINNING AND READ BY NOTHING.**
  `RecentSearch.researchId` is set by `startResearch` and no screen ever looked
  at it, so the card and the row were two views of one search and neither knew
  about the other. `RecentResearchList` takes the jobs and joins on it.
- **`RecentSearch.subject` records WHICH REGISTERS were asked about**, derived
  by `searchSubject` from the reading `start()` already has — so it costs a
  field and no new judgement, the same argument `prop_events` makes for storing
  the intent kind. `both` is the ORDINARY case rather than a fallback: an
  unqualified name runs the landscape and the owner route into the patent
  register.
- **THE TYPE IS A GLYPH AND A WORD, NOT A HUE, AND THAT IS A DELIBERATE ANSWER
  TO THE OBVIOUS DESIGN.** Colour-coding rows by IP type collides with the rule
  this palette holds hardest — a colour here encodes a register fact or nothing.
  Green, yellow, black and grey already mean registered, pending, dead and
  undetermined in every landscape on the same screen, and yellow and red already
  mean outstanding and failed on this very row. Two more hues that mean neither
  leaves six competing, and the one a reader must not miss — a failed step —
  stops being the only red thing on the page. Type takes the shape; hue stays
  with state.
- **A LABEL THAT IS REMEMBERED GOES STALE; A LABEL THAT IS READ CANNOT.**
  `RecentSearch.subject` was written once and rendered forever, so a real history
  showed `RE47533` and `RE47,533` side by side reading "MARKS + PATENTS" and "NAME
  CHECK" — two wrong labels on one patent citation, neither able to correct
  itself. `searchSubject(readIntent(query))` is the same pure function `start()`
  used to write the field, so re-deriving costs nothing, cannot disagree with what
  a new search would record, and says what the input means TODAY. The stored value
  survives as the FALLBACK for a query the reader can no longer parse; an absent
  one still claims nothing.

**AND DE-DUPLICATION KEYS ON THE READING, NOT ON THE CHARACTERS.** Those two rows
were one patent written the two ways anybody writes it. `readIntent` already
normalizes the separator away, so `recentKey` asks it what the input MEANS
rather than lower-casing the string — no second spelling rule to drift from the
first, which is invariant 5 arriving in the history list. **It drifted
immediately anyway**: `pushRecent` built the superseded-row key by hand as
`q:${query}`, so the moment `recentKey` changed, a search that reached a company
stopped clearing the term row it left on the way through, and `store.test.ts`
caught it on the first run. One definition, asked rather than reproduced.

**A ROW GOES WHERE IT CAN GO.** A patent number and a serial each address a
record page that already exists, so the row opens `/patent/{number}` or
`/mark/{serial}` rather than re-running a search to arrive at the same place
with a register walk in the middle. "Search again" is what is left for a row
that reached no single record, which is the honest destination for those.

**AND AN ADDRESS DROPS ITS SCHEME.** `https://news.bloomberglaw.com/b…` spent a
third of the row on eight characters every URL carries and truncated away the
path that would have told it from the next one. `shortenTyped` is display ONLY —
the stored query keeps its scheme, because that is what `readIntent` reads and
what `?q=` re-runs.

**THE STATE KEEPS THE HUE AND THE CONTROL TAKES THE INK.** `tone.ink` was on the
destination link, so "Resume →" was drawn in the amber that means OUTSTANDING —
the one thing on the card a reader is meant to press, wearing the colour of the
problem rather than of the way out of it. The rail and the eyebrow already say
the state twice. A FAILED search is the exception and it is the same rule rather
than a break in it: there the destination is "Review →" and reviewing IS the
failure.

**A ROW KEEPS WHAT THE NEXT WRITE DOES NOT KNOW.** Two writers reach one row
from different directions: `pushRecent` runs on SUBMIT with the subject and no
job, then again when a candidate is picked with the job and no subject. A
straight replace dropped whichever half arrived first — and losing
`researchId` put the list straight back to being inert. Only an ABSENT field
falls back; a new value always wins.

- **A TRACK APPEARS ONLY WHERE THERE ARE STEPS.** A term search is one answer,
  complete on arrival, and giving it a bar would be the "0 of 0 steps"
  measurement this card already had to remove once. A settled job has no tone at
  all — colouring history is what made six abandoned rows read as six alarms.
- **EVERY SEARCH IS ITS OWN CARD, NOT A ROW IN A DIVIDED LIST.** Grouped inside
  one bordered panel they read as a TABLE, and a table row is not a thing
  anybody swipes, dismisses or resumes. Each search has its own edges, its own
  rail and its own ✕ — the treatment the unfinished-research card already had,
  now applied to all of them.
- **A SWIPE CLEARS ONE, AND THE BUTTON IS THE REAL CONTROL.** `removeRecent`
  keys the same way `pushRecent` de-duplicates — by the entity where there is
  one and by the query where there is not — so clearing "Pixate" the company
  leaves "Pixate" the term search alone. No confirmation: a row is a POINTER,
  and the search re-runs against the register.
- **`draggable={false}` IS WHAT MAKES THE SWIPE REACHABLE WITH A POINTER, AND
  ITS ABSENCE HAD BROKEN THE JOB CARD'S SWIPE SINCE THE DAY IT SHIPPED.** The
  destination link covers the whole card through `after:inset-0`, so a
  press-and-drag lands on an ANCHOR and the browser answers by starting a
  native link drag — which swallows every `pointermove` after the first.
  Measured: 1 event delivered out of 12, and the card never translated. A thumb
  never hit it, because touch starts no such drag, which is exactly why it
  survived a rule that says the gesture is a shortcut for pointers too.
- **AN UNRECORDED SUBJECT CLAIMS NOTHING.** Defaulting an absent one to `both`
  printed "MARKS + PATENTS" over every row anybody had ever searched —
  including "iPod patents", the one row it was most obviously wrong about. That
  is § Live sources rule 6 arriving in a history list: an absent field is a
  thing Bird does not know, not a thing it may assume.
- **"Unfinished", not "Unfinished research".** The standalone card could afford
  the longer word because it was the only label on its line; beside the type it
  truncated the thing that says what the search WAS — "MARK… · UNFINISHED
  RESEARCH" at 390px. The section heading already says "research".
- **AND THE CARD NO LONGER REPEATS THE ROW.** With the state on the row, an
  `OpenJobCard` for the same job put one fact on screen twice about 200px apart.
  The region keeps what the history cannot show: a job whose row has aged out of
  the eight kept rows, and open name checks — which is where the clear-all and
  the swipe still live.
- **The register's own repetition is collapsed HERE too.** A row stored before
  `collapseRepeatedName` existed still holds "APPLE INC. APPLE INC.", so the
  collapse is applied at display where invariant 6 wants it, rather than as a
  migration of somebody's history.

**`/saved` AND THE LANDING SHOW THE SAME THREE LISTS, FROM THE SAME
COMPONENTS.** They were built twice, so every defect corrected on the landing
stayed on `/saved`: rows labelled by the typed QUERY (so "Pixate" appeared twice
and opened two unrelated companies), absolute dates in TWO formats one list
above the other (`toLocaleDateString()` for jobs, `at.slice(0, 10)` for
searches), and one white pill for a saved profile, a search and a job alike.
`research-lists.tsx` is the single copy — § One logo runner, not two, arriving
from a new direction. A screen chooses WHICH lists to show and how many rows; it
does not get its own opinion about what a row says.

- **A saved card gives the NAME the full width.** Three action buttons in a
  `flex-wrap` row beside it took the width and left the entity a ~90px column:
  "GoDaddy / Media Temple / Inc." on three lines over a five-line meta ribbon.
  The actions drop to their own row underneath. § Design names that trap twice
  and it is still the one that keeps landing.
- **One date on a saved card, not two.** "saved 8/22/2026 · last verified
  8/22/2026" printed the same day twice on almost every card, and of the two
  only staleness is a fact a reader acts on.
- **A job row says what it COVERED, not when it ran.** `jobCoverage` again —
  from a finished job a date is the one fact nobody needs. A job whose steps
  were never hydrated reports nothing rather than "0 ran".
- **AN UNFINISHED JOB IS A YELLOW MARKER ON A WHITE CARD, not a yellow card.**
  It was `bg-warning/20` across the whole panel, and six abandoned searches
  stack up in ordinary use — a column of solid yellow blocks with the entity
  names lost inside them. A state that shouts at that volume stops being a
  state and becomes the page. Worse, the wash was TRANSLUCENT, which is what
  broke the right-hand side: the "Clear" panel a swipe reveals sits behind the
  card, so at 20% it showed through at rest and every row printed "Clear"
  between its timestamp and its Resume link. An opaque `bg-card` fixes both —
  the state moves to a 3px rail and the eyebrow, and nothing behind can bleed.
- **AND A CLEARED ROW USED TO VANISH ON THE FRAME IT WAS CLEARED.** `onDismiss`
  wrote straight to the store, the list re-rendered without the row, and
  everything below jumped up — no slide, no fade, nothing saying which row went.
  The same defect as the spring-back below, at the other end of the gesture. The
  row finishes the journey the thumb started and only then is removed;
  `DISMISS_MS` is exported so the timer that unmounts it and the CSS that
  animates it cannot drift.
- **THE HEIGHT IS MEASURED, NOT DECLARED, and a `0fr` grid row proved why.**
  That is the right tool for a DISCLOSURE, whose body has no padding of its own
  — it is what `CollapsiblePanel` uses. A card has padding, and padding is not
  content: `overflow-hidden` clips what is inside the box and leaves the box's
  own 16px top and bottom standing, so the row stopped collapsing at 34px and
  snapped the rest of the way on unmount. Measured: 97px → 34px → 0. Pinning
  the read height and animating that to zero takes the padding and the border
  with it.
- **AND THE PIN NEEDS TWO FRAMES.** A transition needs a from-value that was
  RENDERED, and one `requestAnimationFrame` runs before the paint carrying the
  pin — so both heights land in one paint and nothing moves at all. Measured
  before the second frame was added: 97px held flat for 450ms, then jumped to 0.
- **AN EXIT IS THE ONE MOVEMENT THAT MUST NOT OVERSHOOT.** § Motion pairs every
  other transition with a spring, and rightly: a panel opening reads as weight
  when it settles past its target. There is nothing past "gone", so a springing
  row would collapse below zero and rebound. A monotonic `ease-out` instead —
  which is also what makes it read as unhurried, since `--ease-spring` reaches
  its target in about a third of its 600ms and spends the rest settling, so the
  fade was over in 200ms with 400ms of nothing after it.
- **THE ✕ AND THE SWIPE END THE SAME WAY.** The button called `onDismiss`
  directly, so a row cleared by the control disappeared instantly while one
  cleared by a thumb animated — two endings for one action, on the two
  affordances that exist precisely because they are meant to be equivalent.
- **A swipe needs an ENDING, and this one had none.** The card carried
  `transition-[background-color,border-color]` and nothing else, so `translateX`
  was never animated: it tracked the finger correctly and then TELEPORTED back
  to zero on release. Three more defects sat with it — `touch-action` was on
  the wrapper rather than on the element receiving the pointer, so the browser
  could steal the gesture mid-drag; `onPointerUp` read the travel distance out
  of its closure rather than a ref, so a fast flick decided on a stale value and
  sprang back when it should have cleared; and past the threshold the card ran
  on unresisted. `swipeOffset` is the curve, pulled out so it is checkable —
  the DRAWN distance resists, the REAL one decides, and tying dismissal to the
  drawn value would let a feel tweak silently move what counts as a swipe.
- **TWO UNFINISHED JOBS ON THE SAME ENTITY ARE ONE JOB.** `createResearchJob`
  minted a fresh random id every call and `putJob` de-duplicates on that id, so
  nothing ever collapsed them: researching Pixate, going back, researching
  Pixate again left two cards identical in every particular — same name, same
  timestamp, same destination — and clearing one did nothing about the other.
  It now returns the job already open on that entity. `createdAt` is
  deliberately NOT refreshed: it is what the card reports as "unfinished for 15
  hours", and re-searching does not make the task newer. A `done` job is
  history and never blocks a new one. De-duplication is on the ENTITY, never on
  the query — "Pixate" reaches about twenty companies, and collapsing on the
  typed word would merge unrelated businesses, which invariant 8 forbids.
- **A job row is labelled by who was REACHED**, like every other list here.
  `ResearchJob.displayName` is optional so stored jobs keep working, and the
  query drops underneath only when the two differ — printing "searched Pixate"
  under "Pixate" is one fact said twice.
- **Unfinished jobs STACK, and clearing is two gestures.** A job is created the
  moment a candidate is picked and only settles when its page is opened, so
  abandoned searches accumulate. `OpenJobList` shows them all with one centred
  "Clear all" above; each card takes a swipe LEFT. A swipe is never the only
  way — it is invisible, unavailable to a keyboard and a screen reader, and
  absent from a desktop pointer entirely, so every card also carries a real
  dismiss button. Clearing needs no confirmation because a job is a POINTER: the
  profile is re-retrieved on open, so nothing is lost that a search will not
  rebuild.
- **The card is a div and "Resume" is the stretched anchor.** It was a `Link`
  wrapping everything, which left nowhere valid for the dismiss button — nesting
  a button in an anchor is invalid, so it had to be positioned over the card
  from outside, where it did not travel with the swipe and sat on the "Clear"
  panel behind it. In flow it also stops overlapping the timestamp.
- **A stored job has no steps until `/research/$id` hydrates it.**
  `createResearchJob` writes `steps: []`, so the resume card rendered "0 of 0
  steps" beside an empty track for any job created and never opened. A count of
  nothing is not a measurement; the card claims one only when there is
  something to count.

**A finished step is not struck through.** It was, so the eye would land on what
was outstanding — but strikethrough reads as CANCELLED, not as done, and on a
finished job every label carries it, so the whole activity list read as deleted
and the grey descriptions looked more prominent than the step names. The marker
says done; weight says which step is live. And the RESULT leads the row: "8
trademark records retrieved" is the fact, while the description of the work drops
underneath it — kept, because which register was searched is coverage
information, and this product cares about that more than about brevity.

## Brand assets

`public/` is generated, not hand-drawn. Sources: `public/favicon.svg` (the
mark) and `scripts/og-card.html` (the 1200×630 share card). Regenerate with
`node scripts/generate-assets.mjs` after installing playwright ad-hoc; it is
not a `package.json` dependency. `scripts/brand-assets.test.ts` guards the
output and runs with `bun run test`.

- The mark is a **bird**, drawn as vector geometry rather than set in a
  typeface, so it renders identically everywhere with no font dependency. It
  replaced a geometric lowercase "p" at the rename. **The eye is what still
  reads as a bird rather than a leaf at 16px**, and it is the first thing a
  well-meaning simplification removes; the test pins it.
- Colours are the resolved sRGB values of the tokens in `styles.css`
  (`#1c3810` on `#f2f2ea`). Re-resolve rather than eyeballing if they move —
  and unlike the old indigo, the mark and the interface now have to AGREE,
  because the brand is a colour rather than a hue the interface gave up.

**THE TOUCH ICON'S BACKDROP WAS A HEX WRITTEN INTO THE SCRIPT, AND IT SURVIVED
THE WHOLE REBRAND.** iOS composites an app icon onto white, so
`generate-assets.mjs` paints an opaque square behind the rounded tile — and
that square stayed `#3755b1` while every other surface went forest, shipping a
green icon with four indigo corners. **The maskable icon failed in the same
place for the opposite reason**: its safe-zone scale was applied by matching
`<g fill="none"` out of `favicon.svg`, a string the redrawn mark does not
contain, so the inset silently stopped applying and the glyph went back to full
size inside a crop margin. Both are invisible — the files are the right size
and look plausible until they are beside the app.

- **So the script splits the mark ONCE, on its TILE, and derives both from
  it.** The tile is the one element every version of this mark has; the glyph
  is whatever follows it, with no assumption at all about how the artwork is
  drawn. A mark that stops carrying a filled tile throws rather than quietly
  producing a wrong icon.
- **AND THE GUARDS ARE PIXELS, NOT SOURCE.** `brand-assets.test.ts` decodes the
  PNGs and asserts the touch icon's four corners are opaque and the mark's own
  colour, and that the maskable icon bleeds while carrying no ink in its outer
  10%. Measured against the pre-fix output, the ring check fails on it (ink
  reached y=479 of 512) and passes on the shipped one with room (163..412), so
  it is a real test rather than one that happens to be satisfied. It has its
  own small RGBA reader because `src/services/image/png.ts` deliberately
  refuses alpha — that codec reads USPTO drawings, which never carry any.
- **The script names no colour of its own**, and a test says so. A hex there is
  a second copy of a brand value with nothing to keep it in step, which is
  exactly how the indigo corners survived.
- **`favicon.svg` is XML: a comment may never contain a double hyphen.** Naming
  a CSS custom property in a comment breaks the file for every browser while
  still rasterising fine when inlined into HTML, so the breakage is silent. A
  test covers this.
- Two `theme-color` tags live directly in `RootShell`'s `<head>`, not in
  `head.meta` — route meta is deduplicated by `name`, which would collapse the
  light and dark variants into one.
- The share card carries **no figures**. Every number in Bird is retrieved for
  one search and a card cannot show what it was retrieved FOR, so the card
  states capabilities only.
- **The card is set in the app's two webfonts, and `networkidle` does not
  promise they arrived.** It settles when requests stop, which a stylesheet
  satisfies before the woff2 files it names have been fetched and decoded — so
  a cold run screenshots the fallback stack and produces a card in the right
  colours and the wrong type, silently. `generate-assets.mjs` awaits
  `document.fonts.ready` as well.
- `og:image` no longer needs `VITE_SITE_URL`: `requestOrigin()` reads the host
  the request arrived at — see § The picture on the card. The variable is still
  honoured as an override.

## Housekeeping

- `.lovable/project.json` and the `AGENTS.md` Lovable block are synchronization
  configuration — leave them alone. `AGENTS.md` is in `.prettierignore` because
  formatting it breaks Lovable's markers.
- Don't rewrite published git history (force-push, rebase, amend, squash) — it
  desynchronizes Lovable.
- Keep Bun and the existing stack. Do not migrate frameworks.

### Pull requests

**Never open a PR as a draft, and merge it once it is green.** This overrides
any default that says otherwise.

The reason is Lovable, not preference. Lovable publishes from `main`, so a
branch sitting behind an open PR is invisible to the running app no matter how
finished it is — and the app then shows copy the branch already deleted, which
reads as a bug in code that is fixed. Four commits once sat behind a draft while
the live site told people accounts were not built.

So: open the PR ready for review, and merge it yourself once
`bun run format && bun run lint && bun run typecheck && bun run test && bun run build`
is clean. Merge commit only — see the history rule above; squash and rebase both
desynchronize Lovable.

**PUBLISHING IS PART OF FINISHING, AND THAT REVERSES A RULE HELD HERE.** This
said "Publishing is still the user's ... Never publish or deploy for them", and
it rested on an assumption that stopped being true: that somebody is at a
machine where the Lovable editor opens. Measured, it would not — this project's
editor failed to load on the device its operator had, so the last step of every
change was unreachable, and a green `main` carrying a verified fix sat while the
live app served the code that branch had already replaced.

That is the DRAFT-PR failure two paragraphs up, arriving one step further along.
The reason a branch may not sit behind a draft is that the running app then
shows copy the branch already deleted, which reads as a bug in code that is
fixed. A merge that is never published does exactly the same thing, and gains
nothing: the review already happened, the checks already ran, and the only thing
between the fix and the customer is a button nobody could reach.

So publish, as the LAST step of the change rather than as a separate errand,
with `mcp__Lovable__deploy_project`. Two bounds on it, and they are the whole of
the guard:

- **ONLY FROM A GREEN `main`.** The full chain — `format`, `lint`, `typecheck`,
  `test`, `build` — has to be clean and the PR merged first, exactly as before.
  Publishing a red `main` puts a broken app in front of a customer, which is
  worse than a fix that waited. A real failure still stops everything, and the
  merge rule above is unchanged.
- **NEVER PASS A NEW SLUG.** `deploy_project` takes an optional `name` that
  becomes the published URL. This project serves from a custom domain with
  `ipapp.lovable.app` redirecting to it, so a slug passed by accident moves a
  live address under everybody already holding a link. Deploy the project id
  alone.

Say what was published and where. And this is a default rather than a licence:
if the operator says to hold a change back, it holds.

Do not merge past a real failure. A red test, a type error or a genuine review
objection stops the merge — say what is blocking and leave the PR open.
