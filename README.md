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
- Firebase skeleton (`firebase/`) — rules, indexes, Functions stub, emulators
- CI: `.github/workflows/deploy-firebase.yml` deploys rules/indexes/functions/**hosting** (`develop`→dev, `main`→prod when configured)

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

### 3. Remote dev cloud (CI + Hosting)

Do **not** deploy from a laptop. GitHub Actions deploys rules, indexes, and the Vite web build (Hosting) to `world-builder-dd285` via **Actions → Deploy Firebase → Run workflow** with environment `dev`. Functions deploy is best-effort until Cloud Run / Eventarc APIs and Service Account User (`…@appspot.gserviceaccount.com`) are fully granted.

After a successful **dev** deploy, the static site is at:

- https://world-builder-dd285.web.app
- https://world-builder-dd285.firebaseapp.com

**Caveat:** Hosting serves the Pixi client only. API/sign-in still expect the local Fastify+SQLite server (`localhost:8787` via Vite proxy in dev). Remote play against Firebase Auth/Functions is a later cutover — use localhost for a full demo today.

Push to `develop` (paths under `firebase/**` or `apps/web/**`) also deploys to **dev**. Push to `main` targets **prod** only when `FIREBASE_PROJECT_ID_PROD` is set; otherwise that job no-ops.

## Branches

| Branch | Role |
| --- | --- |
| `main` | Stable / future prod mapping |
| `develop` | Day-to-day + future → `world-builder-dd285` CI |

## Firebase layout

```
firebase/
  .firebaserc              # default/dev → world-builder-dd285
  firebase.json            # firestore, functions, hosting (apps/web/dist), emulators
  firestore.rules          # deny-all client stub
  firestore.indexes.json
  functions/               # TypeScript Node 22 stub (ping)
```

Public web config lives in `.env.example` as `VITE_FIREBASE_*`. Never commit a service account JSON or private keys.

## CI secrets (already expected)

| Secret | Purpose |
| --- | --- |
| `FIREBASE_PROJECT_ID_DEV` | Dev project id (`world-builder-dd285`) |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Service account JSON for Admin / deploy |
| `FIREBASE_PROJECT_ID_PROD` | Optional — when unset, `main`/prod dispatches no-op |

Never commit the service account or paste it into chat.

## Remaining human steps

1. Add `FIREBASE_PROJECT_ID_PROD` when a prod Firebase project exists.
2. Optionally create a dedicated CI service account (least privilege) and rotate the key generated from the Console Admin SDK page.
3. After Hosting is live: Firebase Console → Authentication → Settings → Authorized domains → add `world-builder-dd285.web.app` (and `firebaseapp.com`) when wiring Google Auth.
4. Later slices: content seed in CI, client Auth/Functions cutover (so Hosting is fully playable without localhost API).

## Phases (game)

1. Plot layout + walk with gallery art  
2. Prompt generation + credits  
3. Interiors + collectibles  
4. Visiting + atomic claims  
