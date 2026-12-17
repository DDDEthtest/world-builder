# Phase 4 playtest notes

Closed pilot test support for 5–10 people.

## How to run a human playtest

1. `npm install && npm run seed && npm run dev`
2. Each tester signs in with a unique email (or Continue with Google, if configured) at http://localhost:5173
3. Share plot links from the sidebar (`?plot=<shareSlug>`)
4. Collect metrics: `curl -s http://localhost:8787/metrics/playtest`

## Synthetic stand-in (this repo)

```bash
npx tsx apps/api/src/scripts/simulate-playtest.ts
curl -s http://localhost:8787/metrics/playtest
```

Latest simulated run (8 testers) recorded:

| Metric | Value |
| --- | --- |
| Testers (cumulative DB) | 13 |
| Elements created | 16 |
| Builders more than once | 5 |
| Attempts per accepted | 1.0 |
| Collectors | 7 |
| Editions with ≥1 collect | 6 / 7 |

Time-to-first-building is measured in the simulator (client telemetry not shipped). Human playtest should stopwatch that metric manually.
