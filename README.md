# Prop Intel

Create a new full-stack Lovable app named "prop" (display name must be exactly prop) in this workspace.

PRODUCT PURPOSE
prop is a mobile-first intellectual-property research and quantification product. Its primary promise is: search a company, person, brand, product, trademark, or patent and receive a researched, normalized, quantified IP profile with clickable supporting evidence.

This is a focused v0.5 MVP. Do not build AI payment, Mercury card handling, a browser extension, automatic USPTO filing, automated signatures, or automated checkout. The existing "Register a Trademark" concept should be a lightweight secondary manual handoff only.

CORE EXPERIENCE
1. Home/search
- Lowercase "prop" wordmark.
- One prominent universal search input with placeholder: "Search a company, person, trademark, patent, or product".
- Example searches such as OpenAI, Nike, Zune.
- A compact explanation of what the product researches: trademarks, patents, ownership, assignments, jurisdictions, status.
- Recent/saved research section.

2. Entity resolution
- If a query is ambiguous, present candidate owner/entity cards and let the user choose a specific legal entity or "research the broader brand ecosystem".
- Show aliases and relationship hints without claiming certainty.

3. Research activity
- Create a genuine-looking asynchronous research screen driven by structured local job events, not a fake looping loader.
- Events include searching USPTO trademark records, searching patent records, resolving owner aliases, reviewing assignments, checking international records, normalizing statuses, and calculating totals.
- Include completed, running, partial, retryable failure, and done states.
- The user can leave and resume a research job.

4. IP profile results
- Header with entity name, canonical/legal name, aliases, last checked, save, refresh, share/export actions.
- Quantified overview cards: identifiable assets, trademarks, patents, active, pending, inactive, jurisdictions, recorded owner entities, assignment events, ownership clarity.
- Counts must visually drill into a corresponding filtered record list.
- Include ownership structure, filing trend, asset distribution, geographic footprint, recent activity, and unresolved ownership conflicts.
- Do not invent subjective "portfolio strength", valuation, or legal-risk scores. Clearly label demo/sample data.

5. Asset explorer
- Searchable/filterable table/list with asset type, title/mark, status, owner, jurisdiction, filing/registration numbers, filing date, class/family, and confidence.
- Filters for type, status, owner, jurisdiction, filing year, class, assignment history, and confidence.
- Excellent responsive mobile cards and a useful desktop table.

6. Asset detail
- Record page or drawer containing official title/mark, numbers, dates, recorded status, current and original owners, assignment chain, classes or patent family, jurisdiction, source links, last verified timestamp, confidence, and unresolved discrepancies.
- Clearly use wording such as "Recorded owner", not an unconditional legal conclusion.

7. Save/share
- Save a profile, manually refresh it, produce a shareable read-only view, and include export UI. These can use local demo persistence initially but should have clean service boundaries for a database later.

8. Register a Trademark
- Keep this as a secondary CTA, not the home page’s dominant action.
- Route to a concise assisted flow: proposed mark, owner, goods/services, current use vs intent to use, specimen details, AI-prepared preliminary research summary, and an application-preparation packet.
- End with "Continue to USPTO" and "Continue with an attorney".
- State clearly that the customer or attorney manually logs in, signs, pays, and submits. No payment integration or official-form automation.

ROUTES
Use clean routes such as:
- /
- /research/:researchId
- /profile/:entityId
- /asset/:assetId
- /saved
- /share/:token
- /register

DATA AND ARCHITECTURE
- Build typed domain models for research jobs, entities, aliases, relationships, IP assets, owners, assignments, patent families, sources, status events, findings, and saved profiles.
- Create service interfaces/adapters for USPTO trademarks, USPTO patents, assignments, WIPO enrichment, entity resolution, record normalization, quantification, and source confidence.
- For this first generated build, use a coherent seeded demo dataset for OpenAI and clearly mark it as demo data. Never present invented records as live official data.
- All metrics must be calculated from the same underlying demo asset collection so filter totals reconcile.
- Structure the code so live APIs and a real database can replace demo adapters without rebuilding the UI.

DESIGN
- Premium, contemporary, restrained, and highly legible—closer to a modern financial research terminal simplified for consumers than a legal-services website.
- Mobile-first, excellent on iPhone, tablet, and desktop.
- Neutral light surfaces, near-black typography, restrained cool blue/indigo accent, subtle borders, generous whitespace, strong hierarchy.
- Avoid heavy gradients, neon, glassmorphism, cartoon imagery, game imagery, excessive green, and oversized rounded cards.
- Use a compact navigation system, polished empty/loading/error states, accessible contrast, and consistent spacing.
- Do not add unrelated marketing sections, pricing, testimonials, or bloated landing-page content.
- Make all visible controls functional in the demo: search, candidate selection, filters, drill-down, save, refresh simulation, share page, export trigger, and the manual registration flow.

Deliver a polished working MVP scaffold, not merely a static landing page.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/685d6b01-307d-468a-a54d-027bdb376983).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
