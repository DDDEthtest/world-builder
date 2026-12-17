/**
 * Phase 4 metrics helper — summarizes pilot DB for a closed test.
 * Metrics from the brief (not hard gates).
 */
import { getDb } from "../db.js";

function main() {
  const db = getDb();
  const users = db.prepare(`SELECT COUNT(*) AS n FROM users`).get() as { n: number };
  const designs = db.prepare(`SELECT COUNT(*) AS n FROM designs`).get() as { n: number };
  const generations = db.prepare(`SELECT COUNT(*) AS n FROM generations`).get() as { n: number };
  const accepted = db.prepare(`SELECT COUNT(*) AS n FROM generations WHERE accepted = 1`).get() as {
    n: number;
  };
  const builders = db
    .prepare(`SELECT COUNT(DISTINCT creator_id) AS n FROM designs`)
    .get() as { n: number };
  const multiBuilders = db
    .prepare(
      `SELECT COUNT(*) AS n FROM (
         SELECT creator_id FROM designs GROUP BY creator_id HAVING COUNT(*) > 1
       )`,
    )
    .get() as { n: number };
  const collected = db
    .prepare(`SELECT COUNT(*) AS n FROM copies WHERE owner_id IS NOT NULL AND cancelled = 0`)
    .get() as { n: number };
  const editions = db
    .prepare(`SELECT COUNT(*) AS n FROM designs WHERE collectible = 1`)
    .get() as { n: number };
  const editionsWithCollect = db
    .prepare(
      `SELECT COUNT(DISTINCT design_id) AS n FROM copies WHERE owner_id IS NOT NULL AND cancelled = 0`,
    )
    .get() as { n: number };
  const visitors = db
    .prepare(
      `SELECT COUNT(DISTINCT to_user_id) AS n FROM transfers WHERE reason = 'collect'`,
    )
    .get() as { n: number };

  const attemptsPerAccepted = accepted.n ? generations.n / accepted.n : null;

  console.log(
    JSON.stringify(
      {
        testers: users.n,
        elementsCreated: designs.n,
        builders,
        buildersMoreThanOnce: multiBuilders.n,
        generationAttempts: generations.n,
        acceptedElements: accepted.n,
        attemptsPerAccepted,
        collectors: visitors.n,
        editions,
        editionsWithAtLeastOneCollect: editionsWithCollect.n,
        copiesCollected: collected.n,
        note: "time-to-first-building requires client telemetry; not stored server-side in pilot",
      },
      null,
      2,
    ),
  );
}

main();
