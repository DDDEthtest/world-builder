# Plot Pilot (world-builder)

Isometric prompt-builder pilot: private 50×50 plots, gallery + Gemini generation, interiors, collectible editions, visit-by-link.

**GitHub home:** [DDDEthtest/world-builder](https://github.com/DDDEthtest/world-builder)  
**Firebase (dev for now):** `world-builder-dd285` (Blaze) — Auth (Google), Firestore, web app `world-builder-web`.  
**Source tip imported from:** Origin draft `tmp-944e33a492f510f6` branch `cursor/keyboard-avatar-sprites-83eb`.

## Stack

- TypeScript monorepo
- PixiJS client (`apps/web`)
- Fastify + SQLite API (`apps/api`) — transitional offline demo; Supabase-shaped schema in `supabase/migrations`
- Shared grid math / pathfinding (`packages/shared`)
- Firebase skeleton (`firebase/`) — rules, indexes, Functions stub, emulators; cloud deploy waits on CI secrets

## Localhost modes

### 1. SQLite demo (works today)

Fastest playable path — no Firebase required.

```bash
npm install
npm run seed
npm run dev
```

- Web: http://localhost:5173  
- API: http://localhost:8787  

Hard-refresh once (Ctrl/Cmd+Shift+R). You should see a chibi avatar, **“Arrows or click to walk…”**, and arrow-key movement. Demo sign-in uses email as identity (no password). Optional Fastify Google OAuth: see `.env.example`. Set `GEMINI_API_KEY` for real generation; otherwise mock sprites still exercise validation.

### 2. Firebase emulators (next)

Skeleton is under `firebase/`. After installing the Firebase CLI and Functions deps:

```bash
cd firebase/functions && npm install && npm run build && cd ../..
# from repo root, with firebase-tools available:
firebase emulators:start --config firebase/firebase.json
```

Emulator UI: http://localhost:4000 (Auth 9099, Firestore 8080, Functions 5001).  
Client wiring to Auth/Firestore emulators and seed scripts land in a later slice. Until then, keep using the SQLite demo for playtests.

### 3. Remote dev cloud (blocked until secrets)

Do **not** deploy from a laptop. CI will deploy rules/indexes/functions to `world-builder-dd285` once GitHub secrets hold a service account. See **Human next steps** below.

## Branches

| Branch | Role |
| --- | --- |
| `main` | Stable / future prod mapping |
| `develop` | Day-to-day + future → `world-builder-dd285` CI |

## Firebase layout

```
firebase/
  .firebaserc              # default/dev → world-builder-dd285
  firebase.json            # firestore, functions, hosting stub, emulators
  firestore.rules          # deny-all client stub
  firestore.indexes.json
  functions/               # TypeScript Node 22 stub (ping)
```

Public web config lives in `.env.example` as `VITE_FIREBASE_*`. Never commit a service account JSON or private keys.

## Human next steps (CI deploy)

No service account is in this repo or chat. When ready:

1. Firebase Console → Project settings → **Service accounts** → Generate new private key (or create a dedicated CI SA with Firebase Admin + needed roles on `world-builder-dd285`).
2. In GitHub repo **Settings → Secrets and variables → Actions**, add:
   - `FIREBASE_PROJECT_ID_DEV` = `world-builder-dd285`
   - `FIREBASE_SERVICE_ACCOUNT_JSON` = full JSON of that key  
   (Later: `FIREBASE_PROJECT_ID_PROD` when a prod project exists.)
3. Add `.github/workflows/deploy-firebase.yml` (vestibulai pattern: `develop`→dev, `main`→prod) — not in this bootstrap PR.
4. First deploy: `workflow_dispatch` against **dev only**; confirm prod is untouched.
5. Do not paste the service account into chat or commit it.

## Phases (game)

1. Plot layout + walk with gallery art  
2. Prompt generation + credits  
3. Interiors + collectibles  
4. Visiting + atomic claims  
