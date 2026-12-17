import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { astar, floodReachable, walkableCells, buildingDoorOutside } from "./pathfinding.js";
import { placementLegal, defaultPlotEntrance } from "./placement.js";

describe("pathfinding + placement", () => {
  const grid = { width: 20, depth: 20 };
  const entrance = defaultPlotEntrance(20, 20);

  it("A* paths around blockers", () => {
    const placements = [
      { gx: 5, gy: 0, w: 1, d: 10, blocksMovement: true },
    ];
    const walkable = walkableCells(grid, placements);
    const path = astar({ gx: 0, gy: 5 }, { gx: 10, gy: 5 }, walkable);
    assert.ok(path);
    assert.ok(path!.every((c) => !(c.gx === 5 && c.gy < 10)));
  });

  it("flood fill detects entrance cut-off", () => {
    const wall = { gx: 0, gy: 18, w: 20, d: 1, blocksMovement: true };
    const walkable = walkableCells(grid, [wall]);
    const reached = floodReachable(entrance, walkable);
    assert.equal(reached.has("0,0"), false);
  });

  it("rejects placement that blocks door reachability", () => {
    const building = {
      gx: 5,
      gy: 5,
      w: 10,
      d: 10,
      blocksMovement: true,
      isBuilding: true,
    };
    const door = buildingDoorOutside(building);
    const blocker = {
      gx: door.gx,
      gy: door.gy,
      w: 1,
      d: 1,
      blocksMovement: true,
    };
    const check = placementLegal(blocker, [building], grid, entrance);
    assert.equal(check.ok, false);
  });

  it("accepts non-overlapping in-bounds placement", () => {
    const obj = { gx: 2, gy: 2, w: 1, d: 1, blocksMovement: true };
    const check = placementLegal(obj, [], grid, entrance);
    assert.equal(check.ok, true);
  });
});
