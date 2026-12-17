import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "../../..");

export const DATA_DIR = process.env.ISO_DATA_DIR
  ? path.resolve(process.env.ISO_DATA_DIR)
  : path.join(root, "apps/api/data");

export const STORAGE_DIR = path.join(DATA_DIR, "storage");
export const DB_PATH = path.join(DATA_DIR, "pilot.db");

let db: Database.Database | null = null;

function applyGoogleAuthMigration(db: Database.Database) {
  const cols = db.prepare("PRAGMA table_info(users)").all() as Array<{ name: string }>;
  const names = new Set(cols.map((c) => c.name));
  if (!names.has("email")) {
    db.exec("ALTER TABLE users ADD COLUMN email TEXT");
  }
  if (!names.has("google_sub")) {
    db.exec("ALTER TABLE users ADD COLUMN google_sub TEXT");
  }
  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique
      ON users(email) WHERE email IS NOT NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS users_google_sub_unique
      ON users(google_sub) WHERE google_sub IS NOT NULL;
  `);
}

export function getDb(): Database.Database {
  if (db) return db;
  fs.mkdirSync(STORAGE_DIR, { recursive: true });
  db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  const migration = fs.readFileSync(
    path.join(root, "supabase/migrations/001_initial.sql"),
    "utf8",
  );
  db.exec(migration);
  applyGoogleAuthMigration(db);
  return db;
}

export function resetDbForTests(): Database.Database {
  if (db) {
    try {
      db.close();
    } catch {
      /* ignore */
    }
    db = null;
  }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  for (const f of ["pilot.db", "pilot.db-wal", "pilot.db-shm"]) {
    const p = path.join(DATA_DIR, f);
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }
  return getDb();
}
