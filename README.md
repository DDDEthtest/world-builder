# Plot Pilot (world-builder)

Isometric prompt-builder pilot: private 50×50 plots, gallery + Gemini generation, interiors, collectible editions, visit-by-link.

**GitHub home:** [DDDEthtest/world-builder](https://github.com/DDDEthtest/world-builder)  
**Firebase (dev for now):** `world-builder-dd285` (Blaze) — Auth (Google), Firestore, Functions (`api`), Hosting.  
**Live (after cutover deploy):** https://world-builder-dd285.web.app  
**Source tip imported from:** Origin draft `tmp-944e33a492f510f6` branch `cursor/keyboard-avatar-sprites-83eb`.

## Stack

- TypeScript monorepo
- PixiJS client (`apps/web`) — Firebase Auth Google when `VITE_FIREBASE_*` is set
- **Cozy World** Three.js client (`apps/cozy-web`) — localStorage decorating MVP (parallel to Plot Pilot)
- Fastify + SQLite API (`apps/api`) — localhost demo only
- Shared grid math / pathfinding (`packages/shared`)
- Firebase (`firebase/`) — rules, indexes, Firestore-backed HTTP Functions, Hosting
- CI: `.github/workflows/deploy-firebase.yml` → rules/indexes/hosting/functions (`develop`→dev, `main`→prod when configured)

### Cozy World (Three.js)

```bash
npm install
npm run dev:cozy
```

- App: http://localhost:5174  
- Plot Pilot (`npm run dev`) is unchanged and separate.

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

Hard-refresh once (Ctrl/Cmd+Shift+R). Demo sign-in uses email as identity (no password). Optional Fastify Google OAuth: see `.env.example`. Set `GEMINI_API_KEY` for real generation; otherwise mock sprites still exercise validation.

### 2. Firebase emulators

```bash
cd firebase/functions && npm install && npm run build && cd ../..
firebase emulators:start --config firebase/firebase.json
```

Emulator UI: http://localhost:4000 (Auth 9099, Firestore 8080, Functions 5001).  
Copy `.env.example` `VITE_FIREBASE_*` into `apps/web/.env.local` for Auth against the real project (or set `VITE_USE_FIREBASE_EMULATORS=true` once emulator wiring lands).

### 3. Remote: Hosting + Auth + Functions (this cutover)

CI deploys Hosting (client + `/storage/*` gallery/ground/avatars), Firestore rules/indexes, and the public HTTP Function `api` rewritten from `/api/**`.

After a successful **dev** deploy:

- Site: https://world-builder-dd285.web.app  
- Health: https://world-builder-dd285.web.app/api/health  
- **Open my plot** → `POST /api/auth/login` (email) or Google via Firebase Auth → `POST /api/auth/firebase`  
- Pilot data in Firestore (`users`, `plots`, `credit_ledger`); placements/generate stubbed `501` until the next slice

Push to `develop` (paths under `firebase/**`, `apps/web/**`, `assets/**`, …) deploys **dev**. Push to `main` targets **prod** only when `FIREBASE_PROJECT_ID_PROD` is set; otherwise that job no-ops.

Do **not** deploy from a laptop. Use **Actions → Deploy Firebase → Run workflow** (`dev`).

## Branches

| Branch | Role |
| --- | --- |
| `main` | Stable / future prod mapping |
| `develop` | Day-to-day → `world-builder-dd285` CI |

## Firebase layout

```
firebase/
  .firebaserc              # default/dev → world-builder-dd285
  firebase.json            # firestore, functions, hosting (/api → api), emulators
  firestore.rules          # deny-all client (Admin SDK via Functions only)
  firestore.indexes.json
  functions/               # TypeScript Node 22 — export api (onRequest)
  hosting-dist/            # built by CI (gitignored / ephemeral)
```

Public web config lives in `.env.example` as `VITE_FIREBASE_*`. Never commit a service account JSON or private keys.

## CI secrets

| Secret | Purpose |
| --- | --- |
| `FIREBASE_PROJECT_ID_DEV` | Dev project id (`world-builder-dd285`) |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Service account JSON for Admin / deploy |
| `FIREBASE_PROJECT_ID_PROD` | Optional — when unset, `main`/prod dispatches no-op |

Optional repo **Variables** `VITE_FIREBASE_*` override the baked client config (defaults match `.env.example` for `world-builder-dd285`).

## Remaining human steps (IAM / Console)

Functions (2nd gen) need these **once** as project owner if CI fails on Functions deploy:

1. **Enable APIs** (project `world-builder-dd285`):
   - [Cloud Run API](https://console.cloud.google.com/apis/library/run.googleapis.com?project=world-builder-dd285)
   - [Eventarc API](https://console.cloud.google.com/apis/library/eventarc.googleapis.com?project=world-builder-dd285)
   - (Usually already on for Blaze + prior deploys: Cloud Functions, Cloud Build, Artifact Registry, Cloud Logging)

2. **IAM — Service Account User (ActAs)**  
   Grant the CI deploy service account **Service Account User** on the runtime SA:  
   `world-builder-dd285@appspot.gserviceaccount.com`  
   Console: IAM → principal = CI SA → role **Service Account User**, *or* open the appspot SA → Permissions → grant the CI SA that role.

3. **Firebase Authentication**  
   - Sign-in method → enable **Google**  
   - Settings → Authorized domains → ensure `world-builder-dd285.web.app` and `world-builder-dd285.firebaseapp.com` are listed

4. **If Functions IAM still blocks** after the above: say so in the PR — we can switch the HTTP `api` target to **Cloud Run** with the same Hosting rewrite shape. Prefer Functions while ActAs/APIs are fixable.

5. Add `FIREBASE_PROJECT_ID_PROD` when a prod Firebase project exists; rotate to a least-privilege CI SA when convenient.

## Phases (game)

1. Plot layout + walk with gallery art  
2. Prompt generation + credits  
3. Interiors + collectibles  
4. Visiting + atomic claims  
