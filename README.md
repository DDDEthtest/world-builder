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

**Movement:** click a walkable cell for A* pathfinding, or use **arrow keys** for one-step grid moves (Right `+gx` / Left `−gx` / Down `+gy` / Up `−gy`). Avatar uses four watercolor facing sprites under `assets/avatars/`.

Demo sign-in uses email as identity (no password). Optionally enable **Sign in with Google** (same email = same pilot identity). Set `GEMINI_API_KEY` for real generation; without it the API uses mock sprites that exercise validation.

## Google Connect

Keeps email as the pilot identity. Google’s verified email links to (or creates) the same user, plot, and credit grant.

1. Create a Google Cloud **OAuth Web client** (consent screen + client ID/secret). See `.env.example` for origins/redirect URIs.
2. Set API env vars: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `WEB_ORIGIN` (and preferably `SESSION_SECRET`).
3. Restart the API. The sign-in panel shows **Continue with Google** when configured; email **Open my plot** still works if Google is unset.

## Phases

1. Plot layout + walk with gallery art
2. Prompt generation + credits
3. Interiors + collectibles
4. Visiting + atomic claims
