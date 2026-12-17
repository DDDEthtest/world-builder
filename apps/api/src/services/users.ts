import type Database from "better-sqlite3";
import { PLOT_SIZE, STARTING_CREDITS, defaultPlotEntrance } from "@iso/shared";
import { appendLedger, creditBalance } from "../credits.js";
import { id, shareSlug } from "../ids.js";

export function upsertUser(
  db: Database.Database,
  email: string,
  displayName?: string,
): { userId: string; plotId: string; shareSlug: string; credits: number; created: boolean } {
  const userId = `user_${email.toLowerCase().replace(/[^a-z0-9]/g, "_")}`;
  const existing = db.prepare("SELECT id FROM users WHERE id = ?").get(userId) as
    | { id: string }
    | undefined;

  if (existing) {
    const plot = db.prepare("SELECT id, share_slug FROM plots WHERE owner_id = ?").get(userId) as {
      id: string;
      share_slug: string;
    };
    return {
      userId,
      plotId: plot.id,
      shareSlug: plot.share_slug,
      credits: creditBalance(db, userId),
      created: false,
    };
  }

  const plotId = id("plot");
  const slug = shareSlug();
  const entrance = defaultPlotEntrance(PLOT_SIZE, PLOT_SIZE);
  const name = displayName || email.split("@")[0] || "Player";

  const tx = db.transaction(() => {
    db.prepare(
      `INSERT INTO users (id, display_name, avatar_preset) VALUES (?, ?, 'villager')`,
    ).run(userId, name);
    db.prepare(
      `INSERT INTO plots (id, owner_id, width, depth, entrance_gx, entrance_gy, share_slug)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(plotId, userId, PLOT_SIZE, PLOT_SIZE, entrance.gx, entrance.gy, slug);
    appendLedger(db, userId, STARTING_CREDITS, "grant", "signup");
  });
  tx();

  return {
    userId,
    plotId,
    shareSlug: slug,
    credits: STARTING_CREDITS,
    created: true,
  };
}
