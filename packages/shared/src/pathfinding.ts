import type { Cell, GridSize, PlacementLike } from "./types.js";

function key(c: Cell): string {
  return `${c.gx},${c.gy}`;
}

export function cellsCovered(p: PlacementLike): Cell[] {
  const out: Cell[] = [];
  for (let x = p.gx; x < p.gx + p.w; x++) {
    for (let y = p.gy; y < p.gy + p.d; y++) {
      out.push({ gx: x, gy: y });
    }
  }
  return out;
}

/** Building door is on the lower-left face (max gy). Outside cell is at (gx + floor(w/2), gy + d). */
export function buildingDoorOutside(p: PlacementLike): Cell {
  return {
    gx: p.gx + Math.floor(p.w / 2),
    gy: p.gy + p.d,
  };
}

export function buildingDoorInsideFootprint(p: PlacementLike): Cell {
  return {
    gx: p.gx + Math.floor(p.w / 2),
    gy: p.gy + p.d - 1,
  };
}

/** Interior entry on lower-left edge of room, centred. */
export function interiorEntryCell(interiorW: number, _interiorD: number): Cell {
  return { gx: Math.floor(interiorW / 2), gy: 0 };
}

export function sameCell(a: Cell, b: Cell): boolean {
  return a.gx === b.gx && a.gy === b.gy;
}

export function cellInFootprint(cell: Cell, p: PlacementLike): boolean {
  return (
    cell.gx >= p.gx &&
    cell.gx < p.gx + p.w &&
    cell.gy >= p.gy &&
    cell.gy < p.gy + p.d
  );
}

/** Building whose outside door cell matches `cell`, if any. */
export function buildingAtDoorOutside(
  placements: PlacementLike[],
  cell: Cell,
): PlacementLike | undefined {
  for (const p of placements) {
    if (!p.isBuilding) continue;
    const door = p.doorOutside ?? buildingDoorOutside(p);
    if (sameCell(door, cell)) return p;
  }
  return undefined;
}

/** Building whose footprint contains `cell`, if any. */
export function buildingCoveringCell(
  placements: PlacementLike[],
  cell: Cell,
): PlacementLike | undefined {
  for (const p of placements) {
    if (!p.isBuilding) continue;
    if (cellInFootprint(cell, p)) return p;
  }
  return undefined;
}

/** True if `cell` shares an orthogonal edge with any cell in `p`'s footprint. */
export function isOrthogonallyAdjacentToFootprint(cell: Cell, p: PlacementLike): boolean {
  for (const c of cellsCovered(p)) {
    if (Math.abs(c.gx - cell.gx) + Math.abs(c.gy - cell.gy) === 1) return true;
  }
  return false;
}

/**
 * Avatar is "in contact" with a building when standing on its door-outside pad
 * or orthogonally adjacent to its footprint (used for enter-popup decline latch).
 */
export function inContactWithBuilding(avatar: Cell, building: PlacementLike): boolean {
  const door = building.doorOutside ?? buildingDoorOutside(building);
  if (sameCell(avatar, door)) return true;
  return isOrthogonallyAdjacentToFootprint(avatar, building);
}

/**
 * Preferred cell just outside a building door after exiting (one step further
 * along +gy), falling back to the door cell when that would leave the grid.
 */
export function exitStandCell(building: PlacementLike, grid: GridSize): Cell {
  const door = building.doorOutside ?? buildingDoorOutside(building);
  const further = { gx: door.gx, gy: door.gy + 1 };
  if (further.gy < grid.depth) return further;
  return door;
}

/**
 * Solid occupancy map: cells covered by blocking placements are non-walkable.
 * Building door-outside cells stay walkable (portal pads).
 */
export function walkableCells(
  grid: GridSize,
  placements: PlacementLike[],
): Set<string> {
  const blocked = new Set<string>();
  for (const p of placements) {
    if (!p.blocksMovement) continue;
    for (const c of cellsCovered(p)) {
      blocked.add(key(c));
    }
  }
  // Door outside cells must stay walkable even if somehow marked
  for (const p of placements) {
    if (p.isBuilding) {
      const door = p.doorOutside ?? buildingDoorOutside(p);
      blocked.delete(key(door));
    }
  }

  const walkable = new Set<string>();
  for (let gx = 0; gx < grid.width; gx++) {
    for (let gy = 0; gy < grid.depth; gy++) {
      const k = key({ gx, gy });
      if (!blocked.has(k)) walkable.add(k);
    }
  }
  return walkable;
}

const DIRS: Cell[] = [
  { gx: 1, gy: 0 },
  { gx: -1, gy: 0 },
  { gx: 0, gy: 1 },
  { gx: 0, gy: -1 },
];

export function floodReachable(entrance: Cell, walkable: Set<string>): Set<string> {
  const start = key(entrance);
  const reached = new Set<string>();
  if (!walkable.has(start)) return reached;
  const q: Cell[] = [entrance];
  reached.add(start);
  while (q.length) {
    const cur = q.shift()!;
    for (const d of DIRS) {
      const n = { gx: cur.gx + d.gx, gy: cur.gy + d.gy };
      const nk = key(n);
      if (walkable.has(nk) && !reached.has(nk)) {
        reached.add(nk);
        q.push(n);
      }
    }
  }
  return reached;
}

export function astar(
  start: Cell,
  goal: Cell,
  walkable: Set<string>,
): Cell[] | null {
  const sk = key(start);
  const gk = key(goal);
  if (!walkable.has(sk) || !walkable.has(gk)) return null;

  const open = new Set<string>([sk]);
  const came = new Map<string, string>();
  const gScore = new Map<string, number>([[sk, 0]]);
  const fScore = new Map<string, number>([[sk, heuristic(start, goal)]]);

  while (open.size) {
    let current = "";
    let best = Infinity;
    for (const k of open) {
      const f = fScore.get(k) ?? Infinity;
      if (f < best) {
        best = f;
        current = k;
      }
    }
    if (current === gk) return reconstruct(came, current);

    open.delete(current);
    const [cx, cy] = current.split(",").map(Number);
    for (const d of DIRS) {
      const n = { gx: cx + d.gx, gy: cy + d.gy };
      const nk = key(n);
      if (!walkable.has(nk)) continue;
      const tentative = (gScore.get(current) ?? Infinity) + 1;
      if (tentative < (gScore.get(nk) ?? Infinity)) {
        came.set(nk, current);
        gScore.set(nk, tentative);
        fScore.set(nk, tentative + heuristic(n, goal));
        open.add(nk);
      }
    }
  }
  return null;
}

function heuristic(a: Cell, b: Cell): number {
  return Math.abs(a.gx - b.gx) + Math.abs(a.gy - b.gy);
}

function reconstruct(came: Map<string, string>, current: string): Cell[] {
  const path: Cell[] = [];
  let cur: string | undefined = current;
  while (cur) {
    const [gx, gy] = cur.split(",").map(Number);
    path.push({ gx, gy });
    cur = came.get(cur);
  }
  return path.reverse();
}

export function facingFromStep(
  from: Cell,
  to: Cell,
): "down-left" | "down-right" | "up-left" | "up-right" {
  const dx = to.gx - from.gx;
  const dy = to.gy - from.gy;
  if (dx > 0) return "down-right";
  if (dx < 0) return "up-left";
  if (dy > 0) return "down-left";
  return "up-right";
}

/** Arrow keys → grid-axis deltas (isometric pilot; not screen-diagonal). */
export type ArrowKey = "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight";

export const ARROW_DELTA: Record<ArrowKey, Cell> = {
  ArrowRight: { gx: 1, gy: 0 },
  ArrowLeft: { gx: -1, gy: 0 },
  ArrowDown: { gx: 0, gy: 1 },
  ArrowUp: { gx: 0, gy: -1 },
};

export function deltaFromArrow(key: ArrowKey): Cell {
  return ARROW_DELTA[key];
}
