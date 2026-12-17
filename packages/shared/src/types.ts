export type Cell = { gx: number; gy: number };

export type Footprint = {
  gx: number;
  gy: number;
  w: number;
  d: number;
  h?: number;
};

export type GridSize = { width: number; depth: number };

export type PresetKind = "building" | "object";

export type SpaceKind = "plot" | "interior";

export type PlacementLike = Footprint & {
  id?: string;
  blocksMovement: boolean;
  isBuilding?: boolean;
  /** Cell directly outside the door (plot space), for buildings */
  doorOutside?: Cell;
};

export const TILE_HALF_W = 32;
export const TILE_HALF_H = 16;
export const BLOCK_HEIGHT_PX = 32;

export const PLOT_SIZE = 50;
export const DEFAULT_BUILDING = { w: 10, d: 10, h: 10 } as const;
export const DEFAULT_INTERIOR = { w: 8, d: 8, wallH: 4 } as const;
export const STARTING_CREDITS = 30;
export const GENERATION_FEE = 1;
export const EDITION_FEE_PER_EXTRA = 1;
export const MAX_EDITION = 10;
export const PROMPT_MAX_CHARS = 300;
