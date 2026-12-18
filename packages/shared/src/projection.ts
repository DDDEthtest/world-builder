import { BLOCK_HEIGHT_PX, TILE_HALF_H, TILE_HALF_W } from "./types.js";

/** Screen position of grid corner (gx, gy, gz) before camera offset. */
export function gridToScreen(gx: number, gy: number, gz = 0): { sx: number; sy: number } {
  return {
    sx: (gx - gy) * TILE_HALF_W,
    sy: (gx + gy) * TILE_HALF_H - gz * BLOCK_HEIGHT_PX,
  };
}

/** Game canvas size for an element of footprint w×d×h blocks. */
export function spriteCanvasSize(w: number, d: number, h: number): { width: number; height: number } {
  return {
    width: (w + d) * TILE_HALF_W,
    height: (w + d) * TILE_HALF_H + h * BLOCK_HEIGHT_PX,
  };
}

/**
 * Anchor is the front corner of the footprint at sprite pixel
 * (32*w, 16*(w+d) + 32*h), mapping to grid corner (gx+w, gy+d).
 */
export function spriteAnchor(w: number, d: number, h: number): { ax: number; ay: number } {
  return {
    ax: TILE_HALF_W * w,
    ay: TILE_HALF_H * (w + d) + BLOCK_HEIGHT_PX * h,
  };
}

/**
 * Ground-plane center of the footprint diamond in sprite pixels.
 * Maps to grid point (gx + w/2, gy + d/2). Equivalent to front-corner
 * pin for full-volume cuboids; required for padded / centered hand art.
 */
export function spriteGroundCenter(w: number, d: number, h: number): { ax: number; ay: number } {
  const floorH = TILE_HALF_H * (w + d);
  return {
    ax: TILE_HALF_W * w,
    ay: BLOCK_HEIGHT_PX * h + floorH / 2,
  };
}

/** Inverse: approximate grid cell under a screen point (gz=0 plane). */
export function screenToGrid(sx: number, sy: number): { gx: number; gy: number } {
  const gx = (sy / TILE_HALF_H + sx / TILE_HALF_W) / 2;
  const gy = (sy / TILE_HALF_H - sx / TILE_HALF_W) / 2;
  return { gx, gy };
}

export function interiorCanvasSize(
  floorW: number,
  floorD: number,
  wallH: number,
): { width: number; height: number } {
  // Floor diamond + back walls; pilot default 8×8×4 → 512×384
  const floor = spriteCanvasSize(floorW, floorD, 0);
  return {
    width: floor.width,
    height: floor.height + wallH * BLOCK_HEIGHT_PX,
  };
}
