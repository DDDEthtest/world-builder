import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  consumeAuthHandoff,
  createCodeVerifier,
  createOAuthState,
  mintAuthHandoff,
  parseOAuthState,
  verifyIdToken,
} from "./googleAuth.js";

describe("googleAuth helpers", () => {
  const secret = "test-session-secret";

  it("round-trips oauth state with PKCE verifier", () => {
    const cv = createCodeVerifier();
    const state = createOAuthState(secret, JSON.stringify({ cv, plot: "abc" }));
    const parsed = parseOAuthState(state, secret);
    assert.ok(parsed);
    const nested = JSON.parse(parsed!.codeVerifier) as { cv: string; plot: string };
    assert.equal(nested.cv, cv);
    assert.equal(nested.plot, "abc");
  });

  it("rejects tampered oauth state", () => {
    const state = createOAuthState(secret, "verifier");
    assert.equal(parseOAuthState(state + "x", secret), null);
    assert.equal(parseOAuthState(state, "other-secret"), null);
  });

  it("mints and consumes auth handoff", () => {
    const token = mintAuthHandoff(secret, {
      userId: "user_a",
      plotId: "plot_a",
      shareSlug: "slug",
      credits: 30,
      created: true,
    });
    const session = consumeAuthHandoff(token, secret);
    assert.deepEqual(session, {
      userId: "user_a",
      plotId: "plot_a",
      shareSlug: "slug",
      credits: 30,
      created: true,
    });
    assert.equal(consumeAuthHandoff(token, "wrong"), null);
  });

  it("verifyIdToken rejects when jose verify fails (smoke invalid token)", async () => {
    await assert.rejects(() => verifyIdToken("not.a.jwt", "client-id"));
  });
});
