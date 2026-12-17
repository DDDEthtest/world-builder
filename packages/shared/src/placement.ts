import {
  buildingDoorOutside,
  cellsCovered,
  floodReachable,
  walkableCells,
} from "./pathfinding.js";
import type { Cell, Footprint, GridSize, PlacementLike } from "./types.js";

function overlaps(a: Footprint, b: Footprint): boolean {
  return !(
    a.gx + a.w <= b.gx ||
    b.gx + b.w <= a.gx ||
    a.gy + a.d <= b.gy ||
    b.gy + b.d <= a.gy
  );
}

function inBounds(f: Footprint, grid: GridSize): boolean {
  return f.gx >= 0 && f.gy >= 0 && f.gx + f.w <= grid.width && f.gy + f.d <= grid.depth;
}

export type PlacementCheck = {
  ok: boolean;
  reason?: string;
};

/**
 * Footprint must lie in grid, overlap nothing, and keep entrance + all building
 * door-outside cells reachable via flood fill.
 */
export function placementLegal(
  candidate: PlacementLike,
  existing: PlacementLike[],
  grid: GridSize,
  entrance: Cell,
): PlacementCheck {
  if (!inBounds(candidate, grid)) {
    return { ok: false, reason: "out_of_bounds" };
  }
  for (const e of existing) {
    if (overlaps(candidate, e)) {
      return { ok: false, reason: "overlap" };
    }
  }

  const next = [...existing, candidate];

  // Candidate must not cover any existing building's door-outside cell
  if (candidate.blocksMovement) {
    const covered = cellsCovered(candidate);
    for (const e of existing) {
      if (!e.isBuilding) continue;
      const door = e.doorOutside ?? buildingDoorOutside(e);
      if (covered.some((c) => c.gx === door.gx && c.gy === door.gy)) {
        return { ok: false, reason: "door_blocked" };
      }
    }
  }

  // Ensure door-outside for new building is in-bounds and not blocked by others
  if (candidate.isBuilding) {
    const door = candidate.doorOutside ?? buildingDoorOutside(candidate);
    if (
      door.gx < 0 ||
      door.gy < 0 ||
      door.gx >= grid.width ||
      door.gy >= grid.depth
    ) {
      return { ok: false, reason: "door_out_of_bounds" };
    }
    for (const e of existing) {
      if (!e.blocksMovement) continue;
      if (cellsCovered(e).some((c) => c.gx === door.gx && c.gy === door.gy)) {
        return { ok: false, reason: "door_blocked" };
      }
    }
  }

  const walkable = walkableCells(grid, next);
  const reached = floodReachable(entrance, walkable);
  if (!reached.has(`${entrance.gx},${entrance.gy}`)) {
    return { ok: false, reason: "entrance_unreachable" };
  }

  for (const p of next) {
    if (!p.isBuilding) continue;
    const door = p.doorOutside ?? buildingDoorOutside(p);
    if (!reached.has(`${door.gx},${door.gy}`)) {
      return { ok: false, reason: "door_unreachable" };
    }
  }

  return { ok: true };
}

/** Plot entrance: middle of lower-left edge (max gy edge centre). */
export function defaultPlotEntrance(width: number, depth: number): Cell {
  return { gx: Math.floor(width / 2), gy: depth - 1 };
}

export function isAdjacentOrSame(a: Cell, b: Cell): boolean {
  const dx = Math.abs(a.gx - b.gx);
  const dy = Math.abs(a.gy - b.gy);
  return dx + dy <= 1;
}
