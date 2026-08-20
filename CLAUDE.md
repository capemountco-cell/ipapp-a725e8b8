# CLAUDE.md — prop

Guidance for Claude Code sessions working in this repository.

## Product

**prop** (always lowercase, never "Prop Intel" or "Lovable App") is an
intellectual-property **research and quantification** product.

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

Before finishing any change: `bun run format && bun run lint && bun run typecheck && bun run test && bun run build`.

## Architecture

```
src/domain/
  types.ts          Domain models. SourceRecord vs IpAsset is the key distinction.
  demo-data.ts      Seeded FICTIONAL source records, owners, entities, assignments.

src/services/
  ports.ts          Typed integration interfaces. Every external source enters here.
  demo-source.ts    Seeded adapter. Implements every port.
  normalize.ts      Status / owner-name / jurisdiction / identifier normalization.
  canonicalize.ts   Source records -> canonical assets. Dedup + derived conflicts.
  quantify.ts       Pure selectors. The ONLY place headline numbers are produced.
  research.ts       Research-job engine: seeded timeline + live request lifecycle.
  registration.ts   Trademark preparation helpers (class hints, packet, gaps).
  export.ts         CSV / JSON export. Origin is stamped per record.
  store.ts          localStorage persistence boundary (saved, shares, jobs).

src/services/live/          Live USPTO adapter. `.server.ts` = server-only.
  credentials.server.ts     The ONLY module that reads a secret.
  http.server.ts            Retry / timeout / redaction.
  uspto-patents.ts          PURE mappers — importable anywhere, no I/O.
  uspto-patents.server.ts   The requests. Caps live in `LIMITS`.
  live-source.server.ts     Assembles a live IpProfile through the same pipeline.
  source-status.ts          Server functions. Returns booleans, never a credential.

src/hooks/use-ip-data.ts   React Query bindings. Components use these, not the adapter.
src/components/prop/       App-specific UI (AppShell, primitives, profile, explorer).
src/components/ui/         shadcn/Radix primitives — treat as vendored.
```

Data flow: `demo-data | live adapter → canonicalize → quantify → useProfile → route`.
There is no live-only counting path; both go through the same normalization,
canonicalization and quantification, so every invariant holds for both.

## Routes

File-based (TanStack Router). `src/routeTree.gen.ts` is generated — never edit it.

| File                       | URL                     |
| -------------------------- | ----------------------- |
| `index.tsx`                | `/`                     |
| `research.$researchId.tsx` | `/research/$researchId` |
| `profile.$entityId.tsx`    | `/profile/$entityId`    |
| `asset.$assetId.tsx`       | `/asset/$assetId`       |
| `saved.tsx`                | `/saved`                |
| `share.$token.tsx`         | `/share/$token`         |
| `register.tsx`             | `/register`             |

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
7. **Ownership conflicts are derived, not authored.** If two source records for
   one asset normalize to different owner keys, `canonicalize.ts` sets
   `hasOwnershipConflict`, clears `recordedOwnerId`, and emits a discrepancy.
   Never hand-write an ownership discrepancy in the seed data.
8. **Unrelated entities are never combined.** Halcyon Labs and Halcyon Brewing
   share a name and nothing else; entity resolution offers both and the user
   picks. Only an explicit `memberEntityIds` ecosystem entity aggregates.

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

## Demo data

Everything in `src/domain/demo-data.ts` is **fictional**: Veyra OpCo, Veyra
Holdings, Veyra EMEA, Halcyon Labs, Halcyon Brewing, Fernwood Systems / Paperkite.
Every identifier carries a `DEMO-` prefix, enforced by a test.

The dataset deliberately exercises: an exact match, an ambiguous query with two
unrelated owners, a no-results query, cross-register duplicates, one
irreconcilable ownership conflict, an ecosystem roll-up, international
counterparts, and an entirely inactive portfolio.

**Never present seeded data as live official data.** Register links open the
real search pages and the UI says the demo record is not filed there. If you add
records, keep the `DEMO-` prefix and keep the entities fictional.

## Live sources and the credential boundary

The USPTO **patent** adapter is implemented and runs against the real register
when `USPTO_ODP_API_KEY` is set. With no key the app is wholly seeded and no
screen claims otherwise. Rules that must not be relaxed:

1. **Only `*.server.ts` modules read credentials.** `credentials.server.ts` is
   the single place an API key is read, and it never exports a secret value —
   only assembled headers and booleans.
2. **Never statically import a `*.server` module from client-reachable code.**
   Use a dynamic `import()` inside a server-function handler. A static import
   pulls the credential path into the client bundle; the app still builds and
   runs, so the failure is silent. `scripts/server-only.test.ts` guards this.
3. **Never prefix a secret with `VITE_`.** Vite inlines `VITE_*` into the client
   bundle. Only `VITE_SITE_URL` — a public URL — may carry the prefix.
4. **Provenance is counted, never asserted.** `summarizeProvenance` derives
   demo / live / mixed from the records themselves. An `IpAsset` is demo only if
   EVERY contributing source record is demo, so one live record can never be
   presented as illustrative. Use `SourceBadge`, not a hard-coded `DemoBadge`,
   anywhere records are shown, and stamp export origin per row.
5. **All live HTTP goes through `http.server.ts`**, which retries only transient
   failures and redacts credentials from errors. Never retry a 401 or a metered
   POST.
6. **A source that was not searched is `not-checked`, never `0`.** That job
   state and the `coverage` discrepancies exist precisely for this. Reporting an
   unchecked register as an empty result is the most misleading thing this
   product could do. `IpProfile.uncheckedAssetTypes` carries it to the metric
   card, and must be set only when the search genuinely did not run — with a
   working search, a zero is a real zero and is shown as one.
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
  by applicant name; `/{id}/assignment` returns chain of title, one application
  per call — hence `LIMITS` and the coverage notes that state what was capped.
- **Entity resolution: implemented**, from that endpoint's
  `firstApplicantName` facet grouped by owner key. Real IP holders, ranked by
  the register's own counts.
- **Trademarks: implemented through a third-party index**, because USPTO
  publishes nothing that turns an owner name into a portfolio — TSDR retrieves a
  mark BY NUMBER only. `tm-vendor.ts` maps the index; `tm-status-codes.ts`
  resolves status. Two rules there are load-bearing:
  - **Status resolves from the numeric code, never from its wording.** USPTO's
    own text sends the `normalize.ts` keyword rules wrong: "Fourth
    Extension-Granted" → _granted_, "Publication/Registration review complete" →
    _registered_. Both would promote a pending application to active.
    `tm-status-codes.test.ts` pins this and proves the traps are real.
  - **prop filters owners, the index does not.** Owner search is a substring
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
- **Entity resolution spans both registers.** `live-candidates.ts` merges patent
  applicants and trademark owners onto one owner key, so a company in both is
  ONE candidate. Trademark owners are found by owner name AND by mark text —
  that second search is what lets someone search a BRAND and reach the company
  behind it, which a patent-applicant facet cannot do.
- **DataForSEO holds no IP data at all.** It is not used. Register-derived
  resolution replaced it: same job, grounded in IP records rather than SEO
  signal, and it must never be used to populate a trademark, patent or owner
  record.

### Two live behaviours the adapter absorbs

- A search matching nothing answers **`404 "No matching records found"`**, not an
  empty set. It must not surface as an error.
- Status text is the real prosecution vocabulary, not the seeded set. Unmatched
  text buckets as inactive, which would report live applications as dead rights;
  `uspto-status-vocabulary.test.ts` pins the normalizer to the register's actual
  list. Extend `STATUS_RULES` when the live smoke test reports an unknown.

`bun run test` stays offline. `uspto-patents.live.test.ts` skips unless
`USPTO_ODP_API_KEY` is set — run it deliberately after changing the adapter.

## Live-only mode

`VITE_DEMO_DATA=off` runs the app against live registers only — nothing seeded
is searched, resolved or displayed. It exists so gaps are visible, and the rules
follow from that:

- An unsearched source is stated, never left empty. `data-mode.ts` holds the
  wording; `LIVE_ONLY_NOTES` covers trademarks, international registers and the
  limits of patent-applicant entity resolution.
- A headline metric for an unsearched source renders **Not checked**, not `0`,
  and is not clickable. `IpProfile.uncheckedAssetTypes` carries the fact from
  the adapter (`UNCHECKED_ASSET_TYPES` in `uspto-patents.ts`) to the card.
- The registration flow's similarity step says no check was performed. An empty
  result there would read as a clearance result, which is the most consequential
  thing this product could get wrong.
- The `VITE_` prefix on this one flag is deliberate — it is a public display
  toggle and the UI needs it synchronously. `scripts/server-only.test.ts` pins
  the allowed public list; never add a secret to it.

## Deferred integrations

Trademark and international adapters are **not** implemented. `ports.ts` defines
the interfaces; `README.md § Integrations` records the credentials, normalization
assumptions and data-quality limits each one needs. Do not add API keys to client
code and do not add scraping.

Also deferred: a server-side share store (tokens live in the browser that
created them), a production database, and authentication.

## Out of scope — do not build

USPTO account login · browser automation or extensions · automated form filing ·
automated signatures · payment collection or card handling · Mercury Agent Cards ·
automatic submission · an attorney marketplace · subjective portfolio-strength,
monetary-valuation, legal-risk or registrability scores.

Only data completeness, ownership clarity and source confidence are acceptable
scores, and only because their calculation is stated on screen.

## Language

Use: "recorded owner", "source confidence", "potential discrepancy",
"last verified", "based on available records".

Never: "Company X owns …" as an unconditional legal conclusion, or any wording
implying a live government search ran when it did not.

## Design

A premium financial-research terminal simplified for a normal customer. Neutral
light surfaces, near-black text, one restrained indigo accent, hairline borders,
tight radii, generous spacing, tabular numerals for figures.

Avoid: game or cartoon styling, neon, glassmorphism, heavy gradients, excessive
green, oversized rounded cards, decorative dashboard clutter, AI sparkle effects.

Support 320px through large desktop. Semantic headings, labelled form controls,
visible focus, keyboard navigation, and loading / empty / error / completion
states everywhere. Reduced motion is honoured globally in `styles.css`.

Recharts is used **only** for the filing-activity time series, where axes and
hover detail materially help. Ranked breakdowns use compact CSS bars.

## Brand assets

`public/` is generated, not hand-drawn. Sources: `public/favicon.svg` (the
mark) and `scripts/og-card.html` (the 1200×630 share card). Regenerate with
`node scripts/generate-assets.mjs` after installing playwright ad-hoc; it is
not a `package.json` dependency. `scripts/brand-assets.test.ts` guards the
output and runs with `bun run test`.

- The mark is a geometric lowercase **p** — vector geometry, no font
  dependency. Its bowl is 75% of the stem height; that ratio is what reads as
  lowercase rather than a capital. Keep it.
- Colours are the resolved sRGB values of the tokens in `styles.css`
  (`#3755b1`, `#fdfdfe`). Re-resolve rather than eyeballing if the tokens move.
- **`favicon.svg` is XML: a comment may never contain a double hyphen.** Naming
  a CSS custom property in a comment breaks the file for every browser while
  still rasterising fine when inlined into HTML, so the breakage is silent. A
  test covers this.
- Two `theme-color` tags live directly in `RootShell`'s `<head>`, not in
  `head.meta` — route meta is deduplicated by `name`, which would collapse the
  light and dark variants into one.
- The share card carries **no figures**. Every number here is demo data and a
  card cannot show its own demo context, so it states capabilities only.
- Set `VITE_SITE_URL` in the deploy environment for absolute `og:image` URLs.

## Housekeeping

- `.lovable/project.json` and the `AGENTS.md` Lovable block are synchronization
  configuration — leave them alone. `AGENTS.md` is in `.prettierignore` because
  formatting it breaks Lovable's markers.
- Don't rewrite published git history (force-push, rebase, amend, squash) — it
  desynchronizes Lovable.
- Keep Bun and the existing stack. Do not migrate frameworks.
