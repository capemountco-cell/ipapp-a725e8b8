# prop

Research and quantify intellectual property.

Search a company, person, brand, product, trademark or patent. prop resolves the
legal entity, retrieves register records, normalizes them, and returns a
quantified IP profile where every number is traceable to the records behind it.

> **Every record comes from a live register.** There is no seeded dataset, no
> sample mode and no illustrative record — prop shows what the registers return
> and nothing else.
>
> US trademarks work with no configuration at all, through a third-party index
> of the USPTO register; each mark links to TSDR so any row can be verified. Set
> `USPTO_ODP_API_KEY` and US patents and their recorded assignments go live too.
> Non-US registers are not implemented, and every screen that would otherwise
> imply coverage says so instead.
>
> A source prop cannot reach is reported as **not checked**, never as zero.
> Nothing here is legal advice.

## Getting started

Requires [Bun](https://bun.sh).

```sh
bun install
bun run dev
```

The dev server listens on port 8080. On hosts without IPv6, bind explicitly:

```sh
bunx vite dev --host 127.0.0.1 --port 8080
```

| Command              | What it does                    |
| -------------------- | ------------------------------- |
| `bun run dev`        | Dev server with HMR             |
| `bun run build`      | Production build (vite + nitro) |
| `bun run preview`    | Serve the production build      |
| `bun run test`       | Vitest suite                    |
| `bun run test:watch` | Vitest in watch mode            |
| `bun run typecheck`  | `tsc --noEmit`                  |
| `bun run lint`       | ESLint                          |
| `bun run format`     | Prettier                        |

## What you can do

| Route                   | Screen                                                                                                            |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `/`                     | Universal search, entity-resolution candidates, recent and saved                                                  |
| `/research/$researchId` | Research activity stream — a deterministic timeline for seeded entities, the real request lifecycle for live ones |
| `/profile/$entityId`    | Quantified IP profile and the asset explorer                                                                      |
| `/asset/$assetId`       | One record: numbers, dates, ownership, chain of title, provenance                                                 |
| `/saved`                | Saved profiles, research jobs, recent searches                                                                    |
| `/share/$token`         | Read-only shared profile view                                                                                     |
| `/register`             | Trademark application preparation flow                                                                            |

Try **Instagram** (a brand, resolving to the company that owns the mark),
**Halcyon Tech** (one company in both registers), or **Halcyon** (several
unrelated companies sharing a name). All three hit the live registers.

### The input reads what you give it

One box, and prop works out what you meant before it searches:

| You enter                       | prop does                                                       |
| ------------------------------- | --------------------------------------------------------------- |
| `Halcyon Technologies`          | Resolves the entity from both US registers                      |
| `https://buc-ees.com/locations` | Searches the company the domain names — `buc ees`               |
| `98029846`                      | Opens that US trademark record directly                         |
| `Nike, Patagonia, Halcyon Tech` | Three separate searches, each keeping its own result            |
| a logo image                    | Finds registered marks under the same USPTO design elements     |
| several images, or a ZIP        | One search per image, each result tied to the file it came from |

It says how it read the input _before_ it runs, and always offers to search the
text exactly as typed instead. Where it cannot answer honestly it says so rather
than guessing: a social-media link names the platform, not the business behind
the page, and a registration number is a different series from the serial number
the index can look up.

## How the numbers are produced

A **source record** is a raw row from one register. An **IP asset** is the
canonical right that one or more source records describe. Duplicates collapse on
asset type + normalized jurisdiction + authoritative identifier; every
contributing row is kept as provenance.

- Type and status totals split back to the asset total exactly.
- Jurisdictions and recorded owners are counted after normalization.
- **Ownership clarity** is the share of assets with exactly one resolved current
  recorded owner and no unresolved ownership conflict.
- **Field completeness** is the share of six checked fields present across all
  assets.
- **Source confidence** is derived from how many registers corroborate a record
  and whether they agree on the owner.

prop does not produce portfolio-strength, valuation, legal-risk or
registrability scores. Ownership conflicts are derived from disagreeing source
records, never hand-authored — so a stated conflict always has records behind it.

Totals, charts, filters and CSV exports reconcile exactly; `bun run test`
asserts this for every entity in the dataset.

## Brand assets

Everything in `public/` is generated from two checked-in sources, so the mark
and the link-preview card can never drift from the product's design tokens:

| Source                 | Produces                                                                                                                    |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `public/favicon.svg`   | `favicon.ico` (16/32/48), `favicon-96.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` |
| `scripts/og-card.html` | `og.png` — the 1200×630 Open Graph / X card                                                                                 |

The mark is a geometric lowercase **p**, drawn as vector geometry rather than
set in a typeface so it needs no font at any size. It is `#3755b1` on `#f7f6f3`
— and that indigo is now the ONLY one left in the product: the interface accent
went greyscale, and the mark deliberately did not follow it. A brand mark is not
interface chrome. It appears in a browser tab and a link preview, never on a
screen beside the controls, so it is the one place a colour costs nothing and
identifies something.

Regenerate after editing either source:

```sh
bun add -d playwright && bunx playwright install chromium
node scripts/generate-assets.mjs
```

Playwright is deliberately not a `package.json` dependency — it is only needed
to regenerate assets, never to build or run the app. The outputs are committed,
so a normal checkout needs nothing extra. `scripts/brand-assets.test.ts` guards
the results and runs as part of `bun run test`.

### Absolute URLs for link previews

**Nothing needs configuring.** `og:image`, `twitter:image` and `og:url` are
absolute because the origin is read off the request that is rendering the page.

It used to depend on `VITE_SITE_URL`, and that was a setting nobody could set:
`VITE_` values are substituted into the bundle at BUILD time and this project's
host supplies configuration as RUNTIME secrets, so it resolved to an empty
string on a deployment that looked correct and every shared link previewed with
no image at all. `VITE_SITE_URL` is still honoured as an override where a build
really does carry one; it is no longer needed.

The card carries no figures. A profile can be live, seeded, or a mix, and a
share card cannot state its own provenance the way a screen can, so it states
capabilities only.

## Integrations

### Current adapter

| Adapter                                                     | Status        | Notes                                                                                                                                                                                                                         |
| ----------------------------------------------------------- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `demoSource` (`src/services/demo-source.ts`)                | Always on     | In-memory seeded dataset. Implements every port in `src/services/ports.ts`. Every record is `isDemo: true`. Disable with `VITE_DEMO_DATA=off`.                                                                                |
| USPTO trademarks (`src/services/live/markbase.server.ts`)   | Always on     | Real US trademarks via the Markbase index of the USPTO register — 14.2M records, refreshed daily. Answers with no credential on an open tier; `MARKBASE_API_KEY` raises the limits. Each mark links to TSDR for verification. |
| USPTO patents (`src/services/live/uspto-patents.server.ts`) | On with a key | Real US patent applications and recorded assignments from the Open Data Portal.                                                                                                                                               |

Entity ids are namespaced `usp:` so a route always knows which adapter owns one.
Provenance is **counted, not flagged**: `summarizeProvenance` derives the origin
label from the records themselves, so a screen can never inherit a stale one.

Every external source enters through the typed interfaces in
`src/services/ports.ts`: `TrademarkSearchPort`, `PatentSearchPort`,
`AssignmentSearchPort`, `InternationalEnrichmentPort`, `EntityResolutionPort`,
`OwnerNormalizationPort`, `ConfidenceAnalysisPort` and `QuantificationPort`.
Components never import an adapter directly — they go through
`src/hooks/use-ip-data.ts`, so swapping in a live adapter is a one-line change
there.

### Live sources

Credentials are read only by `src/services/live/credentials.server.ts`, requests
go through `http.server.ts`, and the client learns nothing but booleans via the
`getSourceStatus` server function. With no key set the app runs entirely on
seeded data — nothing breaks, and no screen claims a live source.

The USPTO patent adapter is implemented and verified against the live API. The
remaining adapters are not; the table below says which is which.

Configure with `.env` (copy `.env.example`). Every live variable is
**server-only** — none may be prefixed `VITE_`, because Vite inlines `VITE_*`
into the client bundle.

| Variable                                   | Source                 | Notes                                                                                     |
| ------------------------------------------ | ---------------------- | ----------------------------------------------------------------------------------------- |
| `USPTO_ODP_API_KEY`                        | USPTO Open Data Portal | Free. `X-API-KEY` header to `api.uspto.gov`. Covers patent search and patent assignments. |
| `USPTO_TSDR_API_KEY`                       | USPTO TSDR             | Free. `USPTO-API-KEY` header to `tsdrapi.uspto.gov`. Trademark status **by number only**. |
| `DATAFORSEO_LOGIN` / `DATAFORSEO_PASSWORD` | DataForSEO             | Paid. Entity resolution only — see below.                                                 |
| `ANTHROPIC_API_KEY`                        | Anthropic              | Paid. Reads an uploaded logo and compares drawings. The only key the logo search needs.   |
| `MARKBASE_API_KEY`                         | Markbase               | Optional. Raises the trademark index's limits from the open tier's 10 rows a page to 100. |
| `SUPABASE_SERVICE_ROLE_KEY`                | Supabase               | Ingestion only. NEVER in the app — it bypasses row level security.                        |

Free USPTO keys come from [account.uspto.gov/api-manager](https://account.uspto.gov/api-manager/),
which needs a USPTO.gov account with MFA. The legacy Developer Hub was
**decommissioned in June 2026**; older tutorials point at dead endpoints.

### What each source can actually do

Verified by probing the live endpoints — a `401` means the route exists and
needs a key, a `403 Missing Authentication Token` means there is no such route.

| Port                          | Status             | Endpoint                                                                                  |
| ----------------------------- | ------------------ | ----------------------------------------------------------------------------------------- |
| `PatentSearchPort`            | ✅ **implemented** | `POST api.uspto.gov/api/v1/patent/applications/search`, queried by applicant name         |
| `AssignmentSearchPort`        | ✅ **implemented** | `GET api.uspto.gov/api/v1/patent/applications/{id}/assignment` — one call per application |
| `EntityResolutionPort`        | ✅ **implemented** | The same search endpoint's `firstApplicantName` facet, grouped by owner key               |
| `TrademarkSearchPort`         | ✅ **implemented** | Third-party index of the USPTO trademark register, searched by owner name                 |
| Design-code similarity        | ✅ **implemented** | The index's own `design_search_codes`, ranked in `design-codes.ts` — see below            |
| `InternationalEnrichmentPort` | ❌ not started     | EUIPO needs registered credentials; WIPO's bulk interface is licence-gated                |

Entity resolution uses the register's own facet counts rather than a third-party
business directory, so candidates are ranked by who actually holds patents. It
also demonstrates the product's premise directly: the register really does carry
one company under several spellings, and the owner key is what collapses them.

**Visual similarity, without an image model.** Every trademark with a figurative
element is classified by a USPTO examiner into a hierarchy of design elements,
and that classification travels on the record. prop compares those codes, so a
match is something a reader can check against the drawing rather than a number
prop invented. Three limits are stated on the screen itself:

- **It ranks within a pool, not within the register.** No public index accepts a
  design code as a search parameter, so prop retrieves marks from the subject's
  own Nice class and ranks among those. The panel prints the denominator.
- **It can now start from an uploaded image**, and this was previously recorded
  here as impossible. USPTO's Design Search Code Manual is queryable with no
  credential, so a vision model describes the picture in plain words —
  "a beaver", "a baseball cap" — and USPTO's own manual turns those words into
  codes. The model never emits a code. There is still no image model and no
  corpus for one: USPTO's bulk catalogue labels all eight trademark products
  "(No Images)".
- **Common codes are discounted, using a measured sample.** Category 26 — the
  geometric borders drawn around artwork — sits on 65% of design-classified
  marks, so counting it equally ranks any two framed logos as similar. The
  frequency table in `design-code-frequency.ts` is generated from 11,407 marks
  across all 45 classes by `scripts/capture-design-frequency.ts`.

Drawings come from `tsdr.uspto.gov/img/{serial}/large`, which serves them with no
credential — the documented `tsdrapi.uspto.gov` route requires a TSDR key.

Two API behaviours the adapter has to absorb, both verified live:

- A search matching nothing answers **`404 "No matching records found"`**, not an
  empty result set. That is a legitimate empty answer and must not surface as an
  error, or searching for a company with no US patents would break the screen.
- Status text is the real prosecution vocabulary (`Docketed New Case`,
  `Non Final Action Mailed`, `RO PROCESSING COMPLETED`, …), not the tidy set the
  seeded data uses. Unmatched text buckets as inactive, which would report live
  applications as dead rights — so `uspto-status-vocabulary.test.ts` pins the
  normalizer against the register's actual status list.

**The trademark gap.** USPTO publishes no API that turns an owner name into that
company's list of marks. TSDR retrieves a mark you can already identify by
serial or registration number; it cannot enumerate a portfolio. Every candidate
trademark-search path on `api.uspto.gov` returns "no such route". Closing this
needs one of:

1. **Trademark bulk data** — the full register as daily XML, loaded into an index
   you run. Real data engineering, and prop currently has no database.
2. **Trademark Assignment Search** — only covers marks with a recorded
   assignment, so it is a biased subset, not a portfolio.
3. **A third-party wrapper** — paid, with licensing and quality to assess.

prop takes route 3, with a verification story that makes it defensible. The
index returns candidate marks by owner name; every one carries its USPTO serial
number and links to TSDR, where anyone can check it against the official
register. What that buys and what it costs:

- **Owner filtering is prop's, not the vendor's.** The index matches owner names
  as substrings, so searching `halcyon tech` returns _Halcyon Technologies, LLC_
  too. Rows are kept only when their own owner string normalizes to the same key
  as the entity being researched, and the profile states how many were excluded
  and who they belonged to.
- **Status comes from the numeric code, never the wording.** See
  `tm-status-codes.ts` — running USPTO's own descriptions through keyword rules
  would file "Fourth Extension-Granted" as _granted_ and
  "Publication/Registration review complete" as _registered_, promoting two
  pending applications to active. An unrecognised code becomes _status
  undetermined_, never inactive.
- **Completeness is a floor, not a total**, because it depends on the index's
  ingest. Stated on the profile as a coverage note.
- **No filing dates.** This index publishes a status date only, so marks are
  absent from the filing-activity timeline and reduce field completeness — which
  is precisely what that metric is for. A filing date is never derived from a
  serial number.

If the index cannot be reached, the profile reports trademarks as **Not
checked** rather than `0`, and the metric card renders that state instead of a
number. The international step says the same for EUIPO, UKIPO and WIPO, which
remain unimplemented.

**DataForSEO is not used.** Its catalogue is SERP, keywords, backlinks, on-page,
merchant, app and business data — no trademark, patent, USPTO, EUIPO or WIPO
dataset anywhere in it. It was considered for entity resolution only, and
register-derived resolution turned out to do that job better: it ranks by IP
actually held rather than by web presence, costs nothing, and keeps every
candidate traceable to a record. The credential slots remain in `.env.example`
but nothing reads them.

Keys must live server-side. Do not expose credentials in the client, and do not
add scraping as a substitute for a documented API.

### Normalization assumptions

These hold for the demo adapter and would need revisiting against live data:

- **Status.** Register status text is matched against keyword rules
  (`src/services/normalize.ts`) and mapped to one of: registered, granted,
  pending, allowed, abandoned, expired, cancelled, unknown — then bucketed to
  active / pending / inactive. Unmatched text becomes `unknown` rather than a
  guess. A terminal status from any register wins over an active one.
- **Owner names.** Lowercased, punctuation stripped, trailing legal-form
  suffixes removed (`Inc`, `LLC`, `Ltd`, `GmbH`, …). This collapses formatting
  variants of one owner but deliberately keeps distinct legal persons apart — it
  will **not** merge a parent and its subsidiary, and it will not catch
  misspellings or transliterations.
- **Jurisdictions.** A small alias table maps register codes (`US`, `EU`, `GB`,
  `PCT`) to canonical labels. Unknown codes pass through unchanged.
- **Identifiers.** Compared as uppercase alphanumerics, so `17/902,441` and
  `17902441` match. Registration and publication numbers are preferred over
  application numbers because they are assigned once and not reused.

### Data-quality limitations

- Register status text varies far more in the wild than the seeded set; expect a
  long tail landing in `unknown` until the rules are extended.
- Owner normalization cannot detect corporate-family relationships. Relationship
  hints in this build are asserted by the dataset, not inferred.
- Assignment records reference serial and registration numbers, not canonical
  rights; an assignment naming an identifier prop has not retrieved is dropped.
- Recorded ownership is a register entry, not a determination of title. Chain of
  title can be incomplete, out of date, or contradicted by unrecorded agreements.
- Coverage is limited to what the retrieved registers return. Absence of a record
  is not evidence that no right exists.
- Live retrieval is capped (`LIMITS` in `uspto-patents.server.ts`): 100
  applications per profile, and recorded assignments checked for the first 20 of
  them, because assignments are only retrievable one application at a time. Both
  caps surface in the product as coverage notes with the exact numbers — the
  assignment count is a floor, not a total.
- A live row missing an application number, title, applicant or filing date is
  dropped rather than padded with a guess, and the number dropped is reported.
  A fabricated identifier or date would flow straight into the headline figures.

## Seeing the real coverage

Demo data is on by default, which is right for a first run but hides gaps: a
seeded record sits exactly where nothing real exists, so a missing source looks
like a present one.

```sh
VITE_DEMO_DATA=off bun run dev
```

Nothing seeded is searched, resolved or displayed. What remains is only what a
live register returns, and every screen names what it could not reach — the
home disclosure, the research activity, the profile's coverage notes and the
footer. A headline metric for an unsearched source reads **Not checked**, never
`0`, and it is not clickable, because there is nothing to reconcile against.

Needs `USPTO_ODP_API_KEY`, or there is nothing left to search at all.

## Current limitations

- **Persistence** is `localStorage` (`src/services/store.ts`) — research jobs and
  share tokens live in one browser and do not sync. Saved profiles follow an
  account when one is configured; see § Accounts.
- **Share links** resolve only in the browser that created them, because the
  token is stored client-side. Production sharing needs a server-side share
  record; the route and read-only view are already built for it.
- **A record page needs its owning entity.** No register offers "fetch one
  record by id", so an asset is resolved inside its owner's portfolio. Links
  carry the entity as a `from` param; a bare deep link cannot resolve.
- **Every search is a live request.** There is no cache, so a profile is
  re-retrieved on each visit and the app is only as available as the registers
  are. Retrieval is capped per profile — see the coverage notes on screen.
- **Accounts are optional and cover saved profiles only.** Nothing else is
  stored server-side, and prop runs fully without them.

## Accounts

Optional. With no Supabase project attached, prop works exactly as before and
saved research stays in the browser — the account menu says so rather than
offering a sign-in that cannot succeed.

The surface is **username + password**, with an optional 6-digit PIN for
re-unlocking on the same device. No email is collected, shown or sent.

- Supabase Auth has no username-only provider, so the address it registers is
  **derived** from the username (`name@prop.internal`). No lookup table means no
  anonymously-readable list of every username in the system. `.internal` is
  ICANN-reserved and can never resolve; `.invalid` was tried first and Supabase
  rejects it as `email_address_invalid`.
- The **PIN never leaves the device.** It seals the refresh token in local
  storage under PBKDF2 (600,000 iterations) plus AES-GCM, so there is no
  server-side hash to disclose and no endpoint to attack.

### Setting it up

1. Set the project URL and publishable key. Both are public by design — see the
   note in `.env.example` for why they alone may carry a `VITE_` prefix, and why
   the service-role key never may.
   - **On a host that supplies configuration as runtime secrets** — Lovable,
     and most platforms with a Secrets panel — set **`PROP_SUPABASE_URL`** and
     **`PROP_SUPABASE_PUBLISHABLE_KEY`**. `VITE_` values are substituted into
     the bundle at **build** time, so a runtime secret can never reach one: the
     build sees nothing, substitutes empty strings, and the app concludes it has
     no database. The server hands this pair to the browser instead.
     The `PROP_` prefix is not decoration — Lovable reserves `SUPABASE_` and
     refuses a secret under it.
   - **Building locally or on a host with build-time env**, `VITE_SUPABASE_URL`
     and `VITE_SUPABASE_PUBLISHABLE_KEY` still work and take precedence.
2. Run `supabase/migrations/0001_prop_saved_profiles.sql` against the project.
3. **Turn off Authentication → Email → "Confirm email".** Required, not
   optional: with it on, Supabase mails a confirmation link to an address that
   can never receive one, so no account can ever be completed. `signUp` detects
   the state and says so rather than appearing to succeed.

To check what a **deployed** instance actually received, run
`bun run build && bun run scripts/check-deployment.ts https://your-host`. It
asks the live server which sources it can reach and prints one line each. A
missing server secret is otherwise invisible from outside: the build succeeds,
every page serves, and the feature that needed it reports itself unavailable —
which reads as a bug in the feature rather than a gap in the deployment. On
Lovable, note that a secret added after the last publish reaches the preview
immediately and the published app only on the next publish.

The migration grants table privileges as well as defining RLS policies, and both
are load-bearing. RLS decides which rows a role may touch; it does not grant the
role access to the table at all. Policies without grants look correct in the
dashboard and fail every signed-in request with `42501 permission denied` before
RLS is consulted — sign-in works, saving does not, and nothing points at why.

## Not implemented, by design

USPTO account login · browser automation or extensions · automated form filing ·
automated signatures · payment collection · automatic submission · an attorney
marketplace.

The `/register` flow prepares a packet. You or your attorney log in to USPTO,
review every value, sign the declaration, pay the government fee and submit.

## Stack

React 19 · TypeScript · TanStack Start & Router · TanStack Query · Tailwind CSS
v4 · shadcn/Radix · Recharts · Lucide · Zod · React Hook Form · Vitest · Bun.

Architecture, domain invariants and quantification rules are documented in
[CLAUDE.md](./CLAUDE.md).

## Build with Lovable

Continue developing this project in the
[Lovable editor](https://lovable.dev/projects/685d6b01-307d-468a-a54d-027bdb376983).
Commits pushed to the connected branch sync back into Lovable, so keep the
branch in a working state and avoid rewriting published history.
