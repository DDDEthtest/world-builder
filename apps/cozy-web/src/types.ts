export type Terrain = "grass" | "path" | "water" | "sand";

export type Category = "build" | "furniture" | "plants";

export type PartShape = "box" | "roundedBox" | "cylinder" | "cone" | "sphere";

export interface PartDef {
  shape: PartShape;
  size: [number, number, number];
  pos: [number, number, number];
  color: string;
  /** Optional emissive for night glow parts (windows, lamps). */
  emissive?: string;
  glow?: boolean;
}

export interface CatalogItem {
  id: string;
  name: string;
  category: Category;
  footprint: [number, number];
  blocksMovement: boolean;
  glowsAtNight?: boolean;
  parts: PartDef[];
}

export interface WorldObject {
  id: string;
  defId: string;
  x: number;
  z: number;
  rotation: 0 | 1 | 2 | 3;
}

export interface WorldState {
  version: number;
  size: number;
  tiles: Terrain[];
  objects: WorldObject[];
  customDefs: CatalogItem[];
  player: { x: number; z: number };
  dayOffsetMs: number;
}

export type TabId =
  | "walk"
  | "terrain"
  | "build"
  | "furniture"
  | "plants"
  | "move"
  | "erase"
  | "workshop";

export type TerrainBrush = Terrain;
