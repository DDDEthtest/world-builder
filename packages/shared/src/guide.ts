import { BLOCK_HEIGHT_PX, TILE_HALF_H, TILE_HALF_W } from "./types.js";
import { interiorCanvasSize, spriteCanvasSize } from "./projection.js";

export type GuideVolume =
  | { kind: "object" | "building"; w: number; d: number; h: number }
  | { kind: "interior"; w: number; d: number; wallH: number };

export type GuideSpec = {
  gameCanvas: { width: number; height: number };
  guideCanvas: { width: number; height: number };
  boxArea: { width: number; height: number; offsetX: number; offsetY: number };
  scale: number;
  volume: GuideVolume;
};

/** Appendix A canvas sizes for pilot volumes. */
export function guideSpecFor(volume: GuideVolume): GuideSpec {
  if (volume.kind === "interior") {
    const game = interiorCanvasSize(volume.w, volume.d, volume.wallH);
    // Pilot 8×8×4 → 512×384 game, 1024×768 guide, 960×720 at (32,24), scale 1.875
    return {
      gameCanvas: game,
      guideCanvas: { width: 1024, height: 768 },
      boxArea: { width: 960, height: 720, offsetX: 32, offsetY: 24 },
      scale: 1.875,
      volume,
    };
  }
  const game = spriteCanvasSize(volume.w, volume.d, volume.h);
  // Object and building use 1024×1024 guide, 960×960 at (32,32)
  const scale = volume.kind === "object" ? 15 : 1.5;
  return {
    gameCanvas: game,
    guideCanvas: { width: 1024, height: 1024 },
    boxArea: { width: 960, height: 960, offsetX: 32, offsetY: 32 },
    scale,
    volume,
  };
}

export type Point = { x: number; y: number };

/** Box geometry in game pixels before scaling (origin = top-left of box area). */
export function boxGeometry(w: number, d: number, h: number) {
  const W = (w + d) * TILE_HALF_W;
  const F = (w + d) * TILE_HALF_H;
  const H = h * BLOCK_HEIGHT_PX;
  return {
    W,
    F,
    H,
    top: {
      back: { x: TILE_HALF_W * d, y: 0 },
      right: { x: W, y: TILE_HALF_H * w },
      front: { x: TILE_HALF_W * w, y: F },
      left: { x: 0, y: TILE_HALF_H * d },
    },
    ground: {
      back: { x: TILE_HALF_W * d, y: H },
      right: { x: W, y: TILE_HALF_H * w + H },
      front: { x: TILE_HALF_W * w, y: F + H },
      left: { x: 0, y: TILE_HALF_H * d + H },
    },
  };
}

export function silhouetteMaskSize(w: number, d: number, h: number) {
  return spriteCanvasSize(w, d, h);
}
