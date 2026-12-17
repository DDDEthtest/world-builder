import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import { resetDbForTests } from "./db.js";
import { appendLedger, creditBalance, refund, tryCharge } from "./credits.js";
import { upsertUser } from "./services/users.js";

describe("credits ledger", () => {
  before(() => {
    process.env.ISO_DATA_DIR = `/tmp/iso-credits-test-${process.pid}`;
    resetDbForTests();
  });

  it("grant, charge, refund via append-only ledger", () => {
    process.env.ISO_DATA_DIR = `/tmp/iso-credits-test-${process.pid}`;
    const db = resetDbForTests();
    const user = upsertUser(db, "cred@test.com");
    assert.equal(creditBalance(db, user.userId), 30);

    assert.equal(tryCharge(db, user.userId, 1, "generation_fee", "g1"), true);
    assert.equal(creditBalance(db, user.userId), 29);

    refund(db, user.userId, 1, "g1");
    assert.equal(creditBalance(db, user.userId), 30);

    assert.equal(tryCharge(db, user.userId, 100, "generation_fee", "g2"), false);
    assert.equal(creditBalance(db, user.userId), 30);

    appendLedger(db, user.userId, 5, "grant", "bonus");
    assert.equal(creditBalance(db, user.userId), 35);
  });
});
