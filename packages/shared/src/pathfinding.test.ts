import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  astar,
  floodReachable,
  walkableCells,
  buildingDoorOutside,
  buildingAtDoorOutside,
  buildingCoveringCell,
  cellInFootprint,
  exitStandCell,
  inContactWithBuilding,
} from "./pathfinding.js";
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

  it("building door-outside stays walkable and is findable", () => {
    const building = {
      gx: 5,
      gy: 5,
      w: 10,
      d: 10,
      blocksMovement: true,
      isBuilding: true,
    };
    const door = buildingDoorOutside(building);
    const walkable = walkableCells(grid, [building]);
    assert.equal(walkable.has(`${door.gx},${door.gy}`), true);
    assert.equal(walkable.has(`${building.gx},${building.gy}`), false);
    assert.equal(buildingAtDoorOutside([building], door), building);
    assert.equal(buildingAtDoorOutside([building], { gx: door.gx + 1, gy: door.gy }), undefined);
  });

  it("buildingCoveringCell and inContactWithBuilding", () => {
    const building = {
      gx: 5,
      gy: 5,
      w: 10,
      d: 10,
      blocksMovement: true,
      isBuilding: true,
    };
    const door = buildingDoorOutside(building);
    assert.equal(buildingCoveringCell([building], { gx: 7, gy: 7 }), building);
    assert.equal(buildingCoveringCell([building], door), undefined);
    assert.equal(inContactWithBuilding(door, building), true);
    assert.equal(inContactWithBuilding({ gx: building.gx - 1, gy: building.gy }, building), true);
    // One step past door (exit stand) is not footprint-adjacent.
    assert.equal(inContactWithBuilding({ gx: door.gx, gy: door.gy + 1 }, building), false);
    assert.equal(inContactWithBuilding({ gx: 0, gy: 0 }, building), false);
  });

  it("exitStandCell prefers one step past the door", () => {
    const building = {
      gx: 5,
      gy: 5,
      w: 10,
      d: 10,
      blocksMovement: true,
      isBuilding: true,
    };
    const door = buildingDoorOutside(building);
    const stand = exitStandCell(building, grid);
    assert.deepEqual(stand, { gx: door.gx, gy: door.gy + 1 });
    assert.equal(cellInFootprint(door, building), false);
    assert.equal(cellInFootprint({ gx: building.gx + 1, gy: building.gy + 1 }, building), true);

    const edgeBuilding = {
      gx: 5,
      gy: 9,
      w: 10,
      d: 10,
      blocksMovement: true,
      isBuilding: true,
    };
    // door at gy = 19 (last row); further gy = 20 is out of a depth-20 grid
    const edgeDoor = buildingDoorOutside(edgeBuilding);
    assert.equal(edgeDoor.gy, 19);
    const edgeStand = exitStandCell(edgeBuilding, grid);
    assert.deepEqual(edgeStand, edgeDoor);
  });
});
