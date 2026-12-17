import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  avatarDrawIndex,
  avatarFootprint,
  compareDepth,
  sortByDepth,
} from "./depth.js";

const building = { gx: 5, gy: 5, w: 10, d: 10 };

describe("depth", () => {
  it("A behind B when max gx(A) <= min gx(B)", () => {
    const a = { gx: 0, gy: 0, w: 2, d: 2 };
    const b = { gx: 2, gy: 0, w: 2, d: 2 };
    assert.ok(compareDepth(a, b) < 0);
  });

  it("sorts building then avatar beside it stably", () => {
    const avatar = { gx: 15, gy: 10, w: 1, d: 1 };
    const sorted = sortByDepth([avatar, building]);
    assert.equal(sorted[0], building);
  });

  it("avatar on +gy (door / in front) draws after building", () => {
    const avatar = avatarFootprint({ gx: 10, gy: 15 });
    assert.ok(compareDepth(building, avatar) < 0);
    assert.equal(avatarDrawIndex(avatar, [building]), 1);
  });

  it("avatar on +gx side outside footprint draws after building", () => {
    const avatar = avatarFootprint({ gx: 15, gy: 10 });
    assert.ok(compareDepth(building, avatar) < 0);
    assert.equal(avatarDrawIndex(avatar, [building]), 1);
  });

  it("avatar on -gy behind building draws before building", () => {
    const avatar = avatarFootprint({ gx: 10, gy: 4 });
    assert.ok(compareDepth(avatar, building) < 0);
    assert.equal(avatarDrawIndex(avatar, [building]), 0);
  });

  it("avatar on -gx behind building draws before building", () => {
    const avatar = avatarFootprint({ gx: 4, gy: 10 });
    assert.ok(compareDepth(avatar, building) < 0);
    assert.equal(avatarDrawIndex(avatar, [building]), 0);
  });

  it("avatar beside (diagonal neighbor) has stable deterministic order", () => {
    // Outside both max faces: gx=15, gy=15 — neither strictly behind by axis rule;
    // sum fallback: building 5+5+10+10=30, avatar 15+15+1+1=32 → building first.
    const avatar = avatarFootprint({ gx: 15, gy: 15 });
    const sorted = sortByDepth([avatar, building]);
    assert.equal(sorted[0], building);
    assert.equal(sorted[1], avatar);
    assert.equal(avatarDrawIndex(avatar, [building]), 1);
    // Same inputs → same result
    assert.equal(avatarDrawIndex(avatar, [building]), avatarDrawIndex(avatar, [building]));
  });
});
