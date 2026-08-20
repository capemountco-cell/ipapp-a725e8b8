# prop

Research and quantify intellectual property.

Search a company, person, brand, product, trademark or patent. prop resolves the
legal entity, retrieves register records, normalizes them, and returns a
quantified IP profile where every number is traceable to the records behind it.

> **This build runs on seeded demo data.** Every entity, mark, invention, owner
> and identifier is fictional and exists only to exercise the interface.
> Identifiers carry a `DEMO-` prefix. No live USPTO, EUIPO, UKIPO or WIPO search
> is performed, and nothing in the product is legal advice.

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

| Route                   | Screen                                                               |
| ----------------------- | -------------------------------------------------------------------- |
| `/`                     | Universal search, entity-resolution candidates, recent and saved     |
| `/research/$researchId` | Deterministic research activity stream with a retryable failure step |
| `/profile/$entityId`    | Quantified IP profile and the asset explorer                         |
| `/asset/$assetId`       | One record: numbers, dates, ownership, chain of title, provenance    |
| `/saved`                | Saved profiles, research jobs, recent searches                       |
| `/share/$token`         | Read-only shared profile view                                        |
| `/register`             | Trademark application preparation flow                               |

Try **Veyra** (one brand, several recorded owners), **Halcyon** (two unrelated
companies sharing a name), **Lumenflow** (a record with an ownership conflict),
or **Paperkite** (a discontinued line, entirely inactive).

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
set in a typeface so it needs no font at any size. Colours are the resolved
sRGB values of the design tokens in `src/styles.css` (`#3755b1` indigo primary,
`#fdfdfe` background).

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

X/Twitter and LinkedIn want an **absolute** `og:image`, and the deploy origin
is not known at build time. Set `VITE_SITE_URL` (no trailing slash) in the
deployment environment:

```sh
VITE_SITE_URL=https://your-domain.example
```

Without it, `og:image`, `twitter:image` and `og:url` fall back to root-relative
paths, which most — but not all — crawlers resolve. Everything else (favicons,
touch icon, manifest, theme colours) works either way.

The card carries no figures. Every number in prop is demo data, and a share
card cannot show its own "demo data" context the way a screen can, so it states
capabilities only.

## Integrations

### Current adapter

| Adapter                                      | Status             | Notes                                                                                                                                   |
| -------------------------------------------- | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| `demoSource` (`src/services/demo-source.ts`) | Live in this build | In-memory seeded dataset. Implements every port in `src/services/ports.ts`. `meta.isDemo === true`, and every record is `isDemo: true`. |

Every external source enters through the typed interfaces in
`src/services/ports.ts`: `TrademarkSearchPort`, `PatentSearchPort`,
`AssignmentSearchPort`, `InternationalEnrichmentPort`, `EntityResolutionPort`,
`OwnerNormalizationPort`, `ConfidenceAnalysisPort` and `QuantificationPort`.
Components never import an adapter directly — they go through
`src/hooks/use-ip-data.ts`, so swapping in a live adapter is a one-line change
there.

### Live sources

Adapters are **not implemented yet**. The server-side foundation they plug into
is: credentials are read only by `src/services/live/credentials.server.ts`,
requests go through `http.server.ts`, and the client learns nothing but booleans
via the `getSourceStatus` server function.

Configure with `.env` (copy `.env.example`). Every live variable is
**server-only** — none may be prefixed `VITE_`, because Vite inlines `VITE_*`
into the client bundle.

| Variable                                   | Source                 | Notes                                                                                     |
| ------------------------------------------ | ---------------------- | ----------------------------------------------------------------------------------------- |
| `USPTO_ODP_API_KEY`                        | USPTO Open Data Portal | Free. `X-API-KEY` header to `api.uspto.gov`. Covers patent search and patent assignments. |
| `USPTO_TSDR_API_KEY`                       | USPTO TSDR             | Free. `USPTO-API-KEY` header to `tsdrapi.uspto.gov`. Trademark status **by number only**. |
| `DATAFORSEO_LOGIN` / `DATAFORSEO_PASSWORD` | DataForSEO             | Paid. Entity resolution only — see below.                                                 |

Free USPTO keys come from [account.uspto.gov/api-manager](https://account.uspto.gov/api-manager/),
which needs a USPTO.gov account with MFA. The legacy Developer Hub was
**decommissioned in June 2026**; older tutorials point at dead endpoints.

### What each source can actually do

Verified by probing the live endpoints — a `401` means the route exists and
needs a key, a `403 Missing Authentication Token` means there is no such route.

| Port                          | Status                 | Endpoint                                                                          |
| ----------------------------- | ---------------------- | --------------------------------------------------------------------------------- |
| `PatentSearchPort`            | ✅ available           | `POST api.uspto.gov/api/v1/patent/applications/search` — supports assignee search |
| `AssignmentSearchPort`        | ✅ available (patents) | `GET api.uspto.gov/api/v1/patent/applications/{id}/assignment`                    |
| `TrademarkSearchPort`         | ⚠️ **no official API** | See below                                                                         |
| `InternationalEnrichmentPort` | ❌ not started         | EUIPO needs registered credentials; WIPO's bulk interface is licence-gated        |
| `EntityResolutionPort`        | 🟡 vendor selected     | DataForSEO Business Data + WHOIS                                                  |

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

Until one is chosen, trademark records stay seeded, and the app says so on
screen rather than only in this file.

**DataForSEO carries no IP data.** Its catalogue is SERP, keywords, backlinks,
on-page, merchant, app and business data. There is no trademark, patent, USPTO,
EUIPO or WIPO dataset in it. It is wired to `EntityResolutionPort` only — to
identify and disambiguate a real company — and can never supply a right.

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

## Demo limitations

- **Persistence** is `localStorage` (`src/services/store.ts`) — saved profiles,
  research jobs and share tokens live in one browser and do not sync.
- **Share links** resolve only in the browser that created them, because the
  token is stored client-side. Production sharing needs a server-side share
  record; the route and read-only view are already built for it.
- **Refresh** re-runs the demo pipeline and stamps a new "last verified" time;
  the seeded adapter returns the same records.
- **Research jobs** are timed against a fixed script and derived from
  `startedAt`, so they survive a reload — but the international step fails once
  by design to exercise the retryable path. Retry or skip it to continue.
- **No database, no authentication, no server-side persistence of user data.**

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
