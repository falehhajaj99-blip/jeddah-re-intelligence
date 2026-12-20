# Jeddah Real Estate Intelligence

Institutional real estate intelligence for Jeddah, built on Ministry of Justice (MoJ) sale-deed open data.
Arabic first, with full English. All figures in SAR.

## What is live

| Screen | Phase | Data |
|---|---|---|
| Executive dashboard | P03 | MoJ deeds, quarterly aggregates |
| District map (schematic) | P02 | MoJ deeds; real boundaries pending |
| Transactions and comparables, CSV export | P03 | MoJ deeds, deed level |
| Opportunity scores (3 of 7 dimensions) | P04 | MoJ deeds |
| Development feasibility calculator | P04 | Land price from MoJ; other inputs illustrative |
| Analyst (query templates with sources) | P04 | MoJ deeds; free-text LLM pending API key |
| Workspace: sign-in, organisations, saved items, activity log | P05 | Supabase Auth + row-level security |
| Data hub: catalogue, grades, ingest log | P02 | `datasets`, `ingest_runs` |

## Stack

- Next.js (App Router, TypeScript), deployed on Vercel
- Supabase Postgres with PostGIS; open data readable by `anon`, workspace data isolated per organisation by RLS
- Ingest runs inside Postgres: `select public.ingest_moj_quarter('2026-Q2');` fetches the quarterly MoJ file,
  detects its column layout, rejects files whose dates fall outside the stated quarter, flags outliers and logs the run.
  Then `select public.refresh_stats();`

## Local development

```bash
cp .env.example .env.local   # fill in the publishable key
npm install
npm run dev
npx tsx lib/feasibility.test.ts
```

## Data rules

- Never present estimated or incomplete data as official. Every dataset carries a grade (A–D) and licence note.
- The published MoJ "2025 Q2" file repeats 2024 Q2 and is rejected by the ingest check; 2025 has three quarters.
- Medians mix land and built units until property type is available for every quarter.
- Analysis is preliminary and not a certified valuation or regulated financial advice.
