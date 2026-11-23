# The Clothing Star

**Discover Indian streetwear across brands, all in one place.**

The Clothing Star helps shoppers find clothes that match their style and budget. Search for a black hoodie in size M, explore a favourite brand, compare options and continue to the brand's store to buy.

## What you can do

- Search product names and descriptions, or filter by brand, category, audience, colour, size and budget.
- Browse brand catalogues, compare up to three choices and save favourites on your device.
- See the selected variant's price and the date it was last checked.

The project aims to support 20 Gen Z fashion brands. Catalogue collection and verification are ongoing across brands and categories.

## Project status

This is a **local prototype**. The private preview uses collected catalogue snapshots. The public catalogue has no published products yet.

- **Text search** works in the local preview. Product coverage and offer verification are in progress.
- **Photo search** has a local matching pilot. Shopper upload and real-product evaluation are still to come.
- **Weekly price insights** have calculation and snapshot tools. Live scheduled reports are planned.
- **Affiliate links** are the intended revenue model. Brand and network approval is still needed.

## Run locally

Install Node.js and npm, then run:

```bash
npm install
npm start
```

Open [http://localhost:5173](http://localhost:5173). The API runs on port **3001**. With no catalogue configuration, the app shows fictional demo products.

To connect a Supabase catalogue, copy `.env.example` to `.env` and fill in the relevant values. A private local catalogue preview can be used when a prepared snapshot is available under `data/catalogue/`. The [preview workflow](MARKETPLACE_PREVIEW_WORKFLOW.md) explains the reviewed-data setup.

```bash
npm test       # Run tests
npm run build  # Check types and build the frontend
```

## How it works

The React frontend sends search requests to an Express API. Product and variant data is stored in Supabase Postgres. Collection scripts capture merchant catalogue data for review, including section, size, colour, price and availability evidence. Shoppers open the merchant's website to complete a purchase.

| Part | Technology |
| --- | --- |
| Website | React, TypeScript, Vite and Three.js |
| API | Node.js and Express |
| Catalogue | Supabase Postgres |
| Optional cache | Upstash Redis |

## Project guides

- [Catalogue and affiliate plan](GEN_Z_CATALOGUE_AND_AFFILIATE_PLAN.md) — brands, data collection and partner research.
- [Backend completion plan](BACKEND_COMPLETION_PLAN.md) — search, photo matching and data work.
- [Collection operations](COLLECTION_OPERATIONS.md) — collection and import workflow.
- [Preview workflow](MARKETPLACE_PREVIEW_WORKFLOW.md) — local data and pilot tools.
- [Agent instructions](AGENTS.md) — project rules for contributors and coding agents.
