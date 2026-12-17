import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type Database from "better-sqlite3";
import { STORAGE_DIR } from "./db.js";

export function contentHash(buf: Buffer): string {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

export function storeImage(
  db: Database.Database,
  buf: Buffer,
  width: number,
  height: number,
  kind: "original" | "game" | "guide" | "style",
): string {
  const hash = contentHash(buf);
  const rel = `${kind}/${hash}.png`;
  const abs = path.join(STORAGE_DIR, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  if (!fs.existsSync(abs)) fs.writeFileSync(abs, buf);
  db.prepare(
    `INSERT OR IGNORE INTO images (hash, storage_path, width, height, kind)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(hash, rel, width, height, kind);
  return hash;
}

export function imagePath(rel: string): string {
  return path.join(STORAGE_DIR, rel);
}

export function readImageByHash(db: Database.Database, hash: string): Buffer | null {
  const row = db.prepare("SELECT storage_path FROM images WHERE hash = ?").get(hash) as
    | { storage_path: string }
    | undefined;
  if (!row) return null;
  const abs = imagePath(row.storage_path);
  if (!fs.existsSync(abs)) return null;
  return fs.readFileSync(abs);
}
