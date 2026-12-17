import type Database from "better-sqlite3";
import { cellsCovered, isAdjacentOrSame, type Cell } from "@iso/shared";
import { id } from "../ids.js";

export function claimCopy(
  db: Database.Database,
  opts: {
    userId: string;
    designId: string;
    plotId: string;
    avatarCell: Cell;
  },
): { copyId: string; serial: number } {
  const placement = db
    .prepare(
      `SELECT p.*, d.collectible, d.w, d.d, d.h
       FROM placements p
       JOIN designs d ON d.id = p.design_id
       WHERE p.design_id = ? AND p.plot_id = ?`,
    )
    .get(opts.designId, opts.plotId) as
    | {
        id: string;
        gx: number;
        gy: number;
        w: number;
        d: number;
        collectible: number;
        space: string;
        building_placement_id: string | null;
      }
    | undefined;

  if (!placement || !placement.collectible) {
    throw Object.assign(new Error("not_collectible_or_gone"), { statusCode: 404 });
  }

  // Adjacency: avatar must be on same or adjacent cell to any footprint cell
  const covered = cellsCovered({
    gx: placement.gx,
    gy: placement.gy,
    w: placement.w,
    d: placement.d,
    blocksMovement: false,
  });
  const near = covered.some((c) => isAdjacentOrSame(opts.avatarCell, c));
  if (!near) {
    throw Object.assign(new Error("not_adjacent"), { statusCode: 400 });
  }

  // Already own one?
  const owned = db
    .prepare(
      `SELECT id FROM copies WHERE design_id = ? AND owner_id = ? AND cancelled = 0`,
    )
    .get(opts.designId, opts.userId);
  if (owned) {
    throw Object.assign(new Error("already_collected"), { statusCode: 409 });
  }

  const result = db.transaction(() => {
    const copy = db
      .prepare(
        `SELECT id, serial FROM copies
         WHERE design_id = ? AND owner_id IS NULL AND cancelled = 0
         ORDER BY serial ASC LIMIT 1`,
      )
      .get(opts.designId) as { id: string; serial: number } | undefined;

    if (!copy) {
      throw Object.assign(new Error("sold_out"), { statusCode: 409 });
    }

    // Lock row (SQLite: update immediately in transaction)
    const upd = db
      .prepare(
        `UPDATE copies SET owner_id = ?, collected_at = datetime('now')
         WHERE id = ? AND owner_id IS NULL AND cancelled = 0`,
      )
      .run(opts.userId, copy.id);
    if (upd.changes !== 1) {
      throw Object.assign(new Error("claim_race"), { statusCode: 409 });
    }

    db.prepare(
      `INSERT INTO transfers (id, copy_id, from_user_id, to_user_id, reason)
       VALUES (?, ?, NULL, ?, 'collect')`,
    ).run(id("tr"), copy.id, opts.userId);

    const remaining = db
      .prepare(
        `SELECT COUNT(*) AS n FROM copies
         WHERE design_id = ? AND owner_id IS NULL AND cancelled = 0`,
      )
      .get(opts.designId) as { n: number };

    if (remaining.n === 0) {
      db.prepare(`DELETE FROM placements WHERE id = ?`).run(placement.id);
    }

    return { copyId: copy.id, serial: copy.serial };
  })();

  return result;
}
