import type Database from "better-sqlite3";
import { id } from "./ids.js";

export function creditBalance(db: Database.Database, userId: string): number {
  const row = db
    .prepare("SELECT COALESCE(SUM(amount), 0) AS bal FROM credit_ledger WHERE user_id = ?")
    .get(userId) as { bal: number };
  return row.bal;
}

export function appendLedger(
  db: Database.Database,
  userId: string,
  amount: number,
  reason: "grant" | "generation_fee" | "edition_fee" | "refund",
  referenceId?: string,
): string {
  const ledgerId = id("led");
  db.prepare(
    `INSERT INTO credit_ledger (id, user_id, amount, reason, reference_id)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(ledgerId, userId, amount, reason, referenceId ?? null);
  return ledgerId;
}

/** Charge fee if balance allows. Returns false if insufficient. */
export function tryCharge(
  db: Database.Database,
  userId: string,
  fee: number,
  reason: "generation_fee" | "edition_fee",
  referenceId: string,
): boolean {
  if (fee <= 0) return true;
  const bal = creditBalance(db, userId);
  if (bal < fee) return false;
  appendLedger(db, userId, -fee, reason, referenceId);
  return true;
}

export function refund(
  db: Database.Database,
  userId: string,
  amount: number,
  referenceId: string,
): void {
  if (amount <= 0) return;
  appendLedger(db, userId, amount, "refund", referenceId);
}
