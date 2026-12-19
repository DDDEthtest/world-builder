# Cozy World

Cute Three.js island decorator — walk a chibi rabbit, paint terrain, place buildings / furniture / plants. Autosaves to `localStorage`.

## Run

From the monorepo root:

```bash
npm install
npm run dev:cozy
```

Open http://localhost:5174

## Notes

- Plot size 32; persistence is localStorage-only in this MVP.
- Workshop, Firebase bridge, and visit-by-link are deferred.
- Plot Pilot (`apps/web`) is intentionally untouched.
- The island uses painted ground, built catalog meshes, leafy trees, grass tufts, and a light day/night grade. The tile grid appears while editing and hides in Walk.
