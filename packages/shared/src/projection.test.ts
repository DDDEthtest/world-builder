import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  gridToScreen,
  spriteAnchor,
  spriteGroundCenter,
  spriteCanvasSize,
  interiorCanvasSize,
} from "./projection.js";

describe("projection", () => {
  it("maps object 1x1x1 to 64x64 with expected anchor", () => {
    const size = spriteCanvasSize(1, 1, 1);
    assert.deepEqual(size, { width: 64, height: 64 });
    assert.deepEqual(spriteAnchor(1, 1, 1), { ax: 32, ay: 64 });
    assert.deepEqual(spriteGroundCenter(1, 1, 1), { ax: 32, ay: 48 });
  });

  it("maps building 10x10x10 to 640x640", () => {
    const size = spriteCanvasSize(10, 10, 10);
    assert.deepEqual(size, { width: 640, height: 640 });
    assert.deepEqual(spriteAnchor(10, 10, 10), { ax: 320, ay: 640 });
    assert.deepEqual(spriteGroundCenter(10, 10, 10), { ax: 320, ay: 480 });
  });

  it("uses 2:1 dimetric screen mapping", () => {
    assert.deepEqual(gridToScreen(0, 0, 0), { sx: 0, sy: 0 });
    assert.deepEqual(gridToScreen(1, 0, 0), { sx: 32, sy: 16 });
    assert.deepEqual(gridToScreen(0, 1, 0), { sx: -32, sy: 16 });
    assert.deepEqual(gridToScreen(0, 0, 1), { sx: 0, sy: -32 });
  });

  it("interior 8x8 walls 4 → 512x384", () => {
    assert.deepEqual(interiorCanvasSize(8, 8, 4), { width: 512, height: 384 });
  });
});
