import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { compareDepth, sortByDepth } from "./depth.js";

describe("depth", () => {
  it("A behind B when max gx(A) <= min gx(B)", () => {
    const a = { gx: 0, gy: 0, w: 2, d: 2 };
    const b = { gx: 2, gy: 0, w: 2, d: 2 };
    assert.ok(compareDepth(a, b) < 0);
  });

  it("sorts building then avatar beside it stably", () => {
    const building = { gx: 5, gy: 5, w: 10, d: 10 };
    const avatar = { gx: 15, gy: 10, w: 1, d: 1 };
    const sorted = sortByDepth([avatar, building]);
    assert.equal(sorted[0], building);
  });
});
