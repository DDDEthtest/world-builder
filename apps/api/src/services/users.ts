import type Database from "better-sqlite3";
import { PLOT_SIZE, STARTING_CREDITS, defaultPlotEntrance } from "@iso/shared";
import { appendLedger, creditBalance } from "../credits.js";
import { id, shareSlug } from "../ids.js";

export type PilotSession = {
  userId: string;
  plotId: string;
  shareSlug: string;
  credits: number;
  created: boolean;
};

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function userIdFromEmail(email: string): string {
  return `user_${normalizeEmail(email).replace(/[^a-z0-9]/g, "_")}`;
}

type UserRow = {
  id: string;
  display_name: string;
  email: string | null;
  google_sub: string | null;
};

function findByGoogleSub(db: Database.Database, googleSub: string): UserRow | undefined {
  return db
    .prepare("SELECT id, display_name, email, google_sub FROM users WHERE google_sub = ?")
    .get(googleSub) as UserRow | undefined;
}

function findByEmail(db: Database.Database, email: string): UserRow | undefined {
  const normalized = normalizeEmail(email);
  const byCol = db
    .prepare("SELECT id, display_name, email, google_sub FROM users WHERE email = ?")
    .get(normalized) as UserRow | undefined;
  if (byCol) return byCol;

  // Legacy rows (pre-google migration) keyed only by derived id.
  const legacyId = userIdFromEmail(normalized);
  const byId = db
    .prepare("SELECT id, display_name, email, google_sub FROM users WHERE id = ?")
    .get(legacyId) as UserRow | undefined;
  return byId;
}

function sessionFor(db: Database.Database, userId: string, created: boolean): PilotSession {
  const plot = db.prepare("SELECT id, share_slug FROM plots WHERE owner_id = ?").get(userId) as {
    id: string;
    share_slug: string;
  };
  return {
    userId,
    plotId: plot.id,
    shareSlug: plot.share_slug,
    credits: creditBalance(db, userId),
    created,
  };
}

function createPilotUser(
  db: Database.Database,
  email: string,
  displayName?: string | null,
  googleSub?: string | null,
): PilotSession {
  const normalized = normalizeEmail(email);
  const userId = userIdFromEmail(normalized);
  const plotId = id("plot");
  const slug = shareSlug();
  const entrance = defaultPlotEntrance(PLOT_SIZE, PLOT_SIZE);
  const name = (displayName && displayName.trim()) || normalized.split("@")[0] || "Player";

  const tx = db.transaction(() => {
    db.prepare(
      `INSERT INTO users (id, display_name, avatar_preset, email, google_sub)
       VALUES (?, ?, 'villager', ?, ?)`,
    ).run(userId, name, normalized, googleSub || null);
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

/**
 * Shared signup/login bootstrap for email and Google.
 * One plot + 30-credit grant per email forever; Google links by verified email.
 */
export function ensurePilotUser(
  db: Database.Database,
  input: {
    email: string;
    displayName?: string | null;
    googleSub?: string | null;
  },
): PilotSession {
  const email = normalizeEmail(input.email);
  if (!email.includes("@")) {
    const err = new Error("email required") as Error & { statusCode?: number };
    err.statusCode = 400;
    throw err;
  }

  const googleSub = input.googleSub?.trim() || null;

  if (googleSub) {
    const bySub = findByGoogleSub(db, googleSub);
    const byEmail = findByEmail(db, email);

    if (bySub && byEmail && bySub.id !== byEmail.id) {
      const err = new Error("Email already used") as Error & { statusCode?: number };
      err.statusCode = 409;
      throw err;
    }

    if (bySub) {
      // Keep email filled if missing; never overwrite display name.
      if (!bySub.email) {
        db.prepare("UPDATE users SET email = ? WHERE id = ?").run(email, bySub.id);
      }
      return sessionFor(db, bySub.id, false);
    }

    if (byEmail) {
      if (byEmail.google_sub && byEmail.google_sub !== googleSub) {
        const err = new Error("Email already used") as Error & { statusCode?: number };
        err.statusCode = 409;
        throw err;
      }
      db.prepare(
        `UPDATE users SET
           google_sub = ?,
           email = COALESCE(email, ?),
           display_name = CASE
             WHEN display_name IS NULL OR display_name = '' THEN COALESCE(?, display_name)
             ELSE display_name
           END
         WHERE id = ?`,
      ).run(googleSub, email, input.displayName?.trim() || null, byEmail.id);
      return sessionFor(db, byEmail.id, false);
    }

    return createPilotUser(db, email, input.displayName, googleSub);
  }

  // Email-only path
  const existing = findByEmail(db, email);
  if (existing) {
    if (!existing.email) {
      db.prepare("UPDATE users SET email = ? WHERE id = ?").run(email, existing.id);
    }
    if (input.displayName?.trim() && (!existing.display_name || existing.display_name === email.split("@")[0])) {
      // Only fill empty-ish names from email form if caller provided one and name looks default — skip overwrite of real names.
    }
    return sessionFor(db, existing.id, false);
  }

  return createPilotUser(db, email, input.displayName, null);
}

/** @deprecated Prefer ensurePilotUser — kept for existing call sites/tests. */
export function upsertUser(
  db: Database.Database,
  email: string,
  displayName?: string,
): PilotSession {
  return ensurePilotUser(db, { email, displayName });
}
