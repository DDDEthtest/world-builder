import { PLOT_SIZE, WORLD_VERSION } from "./config";
import { getCatalogItem } from "./catalog";
import { cellKey } from "./pathfinding";
import type { CatalogItem, Terrain, WorldObject, WorldState } from "./types";

let nextObjId = 1;

export function makeObjId(): string {
  return `o${nextObjId++}`;
}

export function syncObjIdCounter(objects: WorldObject[]): void {
  let max = 0;
  for (const o of objects) {
    const n = Number(o.id.replace(/^o/, ""));
    if (Number.isFinite(n) && n > max) max = n;
  }
  nextObjId = max + 1;
}

export function idx(x: number, z: number, size = PLOT_SIZE): number {
  return z * size + x;
}

export function inBounds(x: number, z: number, size = PLOT_SIZE): boolean {
  return x >= 0 && z >= 0 && x < size && z < size;
}

export function footprintCells(
  x: number,
  z: number,
  fw: number,
  fd: number,
  rotation: 0 | 1 | 2 | 3,
): { x: number; z: number }[] {
  const w = rotation % 2 === 0 ? fw : fd;
  const d = rotation % 2 === 0 ? fd : fw;
  const cells: { x: number; z: number }[] = [];
  for (let dx = 0; dx < w; dx++) {
    for (let dz = 0; dz < d; dz++) {
      cells.push({ x: x + dx, z: z + dz });
    }
  }
  return cells;
}

export function createSeedWorld(): WorldState {
  const size = PLOT_SIZE;
  const tiles: Terrain[] = Array.from({ length: size * size }, () => "grass");

  for (let z = 15; z <= 21; z++) tiles[idx(16, z, size)] = "path";
  for (let x = 12; x <= 18; x++) tiles[idx(x, 17, size)] = "path";
  for (let x = 8; x <= 12; x++) tiles[idx(x, 12, size)] = "path";

  const pond = [
    [4, 5],
    [5, 5],
    [6, 5],
    [3, 6],
    [4, 6],
    [5, 6],
    [6, 6],
    [7, 6],
    [4, 7],
    [5, 7],
    [6, 7],
    [5, 8],
  ];
  for (const [x, z] of pond) tiles[idx(x, z, size)] = "water";
  autoSandShores(tiles, size);

  const objects: WorldObject[] = [
    { id: makeObjId(), defId: "house", x: 14, z: 12, rotation: 0 },
    { id: makeObjId(), defId: "fruit-tree", x: 9, z: 9, rotation: 0 },
    { id: makeObjId(), defId: "cherry-tree", x: 21, z: 10, rotation: 0 },
    { id: makeObjId(), defId: "pine", x: 7, z: 18, rotation: 0 },
    { id: makeObjId(), defId: "pine", x: 24, z: 8, rotation: 0 },
    { id: makeObjId(), defId: "bush", x: 20, z: 16, rotation: 0 },
    { id: makeObjId(), defId: "bush", x: 11, z: 16, rotation: 0 },
    { id: makeObjId(), defId: "flowers-pink", x: 12, z: 16, rotation: 0 },
    { id: makeObjId(), defId: "flowers-yellow", x: 18, z: 18, rotation: 0 },
    { id: makeObjId(), defId: "flowers-blue", x: 10, z: 14, rotation: 0 },
    { id: makeObjId(), defId: "flowers-pink", x: 19, z: 17, rotation: 0 },
    { id: makeObjId(), defId: "fence", x: 12, z: 15, rotation: 0 },
    { id: makeObjId(), defId: "fence", x: 13, z: 15, rotation: 0 },
    { id: makeObjId(), defId: "fence", x: 17, z: 15, rotation: 0 },
    { id: makeObjId(), defId: "fence", x: 18, z: 15, rotation: 0 },
    { id: makeObjId(), defId: "streetlamp", x: 18, z: 16, rotation: 0 },
    { id: makeObjId(), defId: "bench", x: 19, z: 13, rotation: 1 },
    { id: makeObjId(), defId: "mailbox", x: 13, z: 16, rotation: 0 },
    { id: makeObjId(), defId: "flower-pot", x: 17, z: 14, rotation: 0 },
    { id: makeObjId(), defId: "rock", x: 8, z: 14, rotation: 0 },
    { id: makeObjId(), defId: "stump", x: 22, z: 19, rotation: 0 },
    { id: makeObjId(), defId: "signpost", x: 18, z: 20, rotation: 0 },
    { id: makeObjId(), defId: "well", x: 23, z: 14, rotation: 0 },
    { id: makeObjId(), defId: "bush", x: 8, z: 7, rotation: 0 },
  ];

  return {
    version: WORLD_VERSION,
    size,
    tiles,
    objects,
    customDefs: [],
    player: { x: 16, z: 20 },
    dayOffsetMs: 2.5 * 60 * 1000, // mid-morning-ish
  };
}

/** Paint water/sand/path/grass; auto sand around water. */
export function paintTerrain(
  tiles: Terrain[],
  x: number,
  z: number,
  type: Terrain,
  size = PLOT_SIZE,
): void {
  if (!inBounds(x, z, size)) return;
  tiles[idx(x, z, size)] = type;
  autoSandShores(tiles, size);
}

export function autoSandShores(tiles: Terrain[], size = PLOT_SIZE): void {
  const water = new Set<number>();
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i] === "water") water.add(i);
  }
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  for (const wi of water) {
    const wx = wi % size;
    const wz = Math.floor(wi / size);
    for (const [dx, dz] of dirs) {
      const nx = wx + dx;
      const nz = wz + dz;
      if (!inBounds(nx, nz, size)) continue;
      const ni = idx(nx, nz, size);
      if (tiles[ni] === "grass") tiles[ni] = "sand";
    }
  }
}

export function occupancyMap(
  state: WorldState,
  ignoreId?: string,
): Map<string, string> {
  const map = new Map<string, string>();
  for (const obj of state.objects) {
    if (ignoreId && obj.id === ignoreId) continue;
    const def = getCatalogItem(obj.defId, state.customDefs);
    if (!def) continue;
    const [fw, fd] = def.footprint;
    for (const c of footprintCells(obj.x, obj.z, fw, fd, obj.rotation)) {
      map.set(cellKey(c), obj.id);
    }
  }
  return map;
}

export function canPlace(
  state: WorldState,
  def: CatalogItem,
  x: number,
  z: number,
  rotation: 0 | 1 | 2 | 3,
  ignoreId?: string,
): boolean {
  const [fw, fd] = def.footprint;
  const cells = footprintCells(x, z, fw, fd, rotation);
  const occ = occupancyMap(state, ignoreId);
  for (const c of cells) {
    if (!inBounds(c.x, c.z, state.size)) return false;
    const t = state.tiles[idx(c.x, c.z, state.size)];
    if (t === "water" && def.id !== "bridge") return false;
    if (occ.has(cellKey(c))) return false;
  }
  return true;
}

export function walkableSet(state: WorldState): Set<string> {
  const blocked = new Set<string>();
  for (const obj of state.objects) {
    const def = getCatalogItem(obj.defId, state.customDefs);
    if (!def?.blocksMovement) continue;
    const [fw, fd] = def.footprint;
    for (const c of footprintCells(obj.x, obj.z, fw, fd, obj.rotation)) {
      blocked.add(cellKey(c));
    }
  }
  const walkable = new Set<string>();
  for (let x = 0; x < state.size; x++) {
    for (let z = 0; z < state.size; z++) {
      const t = state.tiles[idx(x, z, state.size)];
      if (t === "water") continue;
      const k = cellKey({ x, z });
      if (!blocked.has(k)) walkable.add(k);
    }
  }
  return walkable;
}

export function cloneState(state: WorldState): WorldState {
  return {
    version: state.version,
    size: state.size,
    tiles: state.tiles.slice(),
    objects: state.objects.map((o) => ({ ...o })),
    customDefs: state.customDefs.map((d) => ({
      ...d,
      footprint: [...d.footprint] as [number, number],
      parts: d.parts.map((p) => ({
        ...p,
        size: [...p.size] as [number, number, number],
        pos: [...p.pos] as [number, number, number],
      })),
    })),
    player: { ...state.player },
    dayOffsetMs: state.dayOffsetMs,
  };
}
