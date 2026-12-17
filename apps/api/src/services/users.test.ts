import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import { resetDbForTests } from "../db.js";
import { creditBalance } from "../credits.js";
import { ensurePilotUser, normalizeEmail } from "./users.js";

describe("ensurePilotUser / Google linking", () => {
  before(() => {
    process.env.ISO_DATA_DIR = `/tmp/iso-users-test-${process.pid}`;
    resetDbForTests();
  });

  it("normalizes email", () => {
    assert.equal(normalizeEmail("  Foo@Bar.COM "), "foo@bar.com");
  });

  it("creates once with plot and 30 credits", () => {
    const db = resetDbForTests();
    const a = ensurePilotUser(db, { email: "new@test.com", displayName: "New" });
    assert.equal(a.created, true);
    assert.equal(a.credits, 30);
    assert.ok(a.plotId);
    assert.equal(creditBalance(db, a.userId), 30);

    const b = ensurePilotUser(db, { email: "NEW@test.com" });
    assert.equal(b.created, false);
    assert.equal(b.userId, a.userId);
    assert.equal(b.plotId, a.plotId);
    assert.equal(creditBalance(db, b.userId), 30);
  });

  it("links google_sub to existing email without second grant", () => {
    const db = resetDbForTests();
    const emailUser = ensurePilotUser(db, { email: "link@test.com", displayName: "Linker" });
    assert.equal(emailUser.created, true);

    const linked = ensurePilotUser(db, {
      email: "link@test.com",
      googleSub: "google-sub-1",
      displayName: "Should Not Overwrite",
    });
    assert.equal(linked.created, false);
    assert.equal(linked.userId, emailUser.userId);
    assert.equal(creditBalance(db, linked.userId), 30);

    const row = db
      .prepare("SELECT google_sub, display_name, email FROM users WHERE id = ?")
      .get(linked.userId) as { google_sub: string; display_name: string; email: string };
    assert.equal(row.google_sub, "google-sub-1");
    assert.equal(row.display_name, "Linker");
    assert.equal(row.email, "link@test.com");

    const again = ensurePilotUser(db, {
      email: "link@test.com",
      googleSub: "google-sub-1",
    });
    assert.equal(again.userId, emailUser.userId);
    assert.equal(creditBalance(db, again.userId), 30);
  });

  it("creates new google user with grant", () => {
    const db = resetDbForTests();
    const g = ensurePilotUser(db, {
      email: "google-only@test.com",
      googleSub: "google-sub-new",
      displayName: "Gamer",
    });
    assert.equal(g.created, true);
    assert.equal(g.credits, 30);
    const row = db
      .prepare("SELECT google_sub FROM users WHERE id = ?")
      .get(g.userId) as { google_sub: string };
    assert.equal(row.google_sub, "google-sub-new");
  });

  it("rejects conflicting google_sub on same email", () => {
    const db = resetDbForTests();
    ensurePilotUser(db, { email: "conflict@test.com", googleSub: "sub-a" });
    assert.throws(
      () => ensurePilotUser(db, { email: "conflict@test.com", googleSub: "sub-b" }),
      (e: Error & { statusCode?: number }) => e.statusCode === 409,
    );
  });
});
