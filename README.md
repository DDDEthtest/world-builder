# Isometric prompt-builder pilot

Browser pilot: private 50×50 isometric plots, gallery + Gemini generation, interiors, collectible editions, visit-by-link.

Draft Origin repo — name TBD by the user (`publish-repo` not run yet).

## Stack

- TypeScript monorepo
- PixiJS client (`apps/web`)
- Fastify + SQLite API (`apps/api`) — Supabase-shaped schema in `supabase/migrations`
- Shared grid math / pathfinding (`packages/shared`)

## Quick start

```bash
npm install
npm run seed
npm run dev
```

- Web: http://localhost:5173
- API: http://localhost:8787

Demo sign-in uses email as identity (no password). Set `GEMINI_API_KEY` for real generation; without it the API uses mock sprites that exercise validation.

## Phases

1. Plot layout + walk with gallery art
2. Prompt generation + credits
3. Interiors + collectibles
4. Visiting + atomic claims
