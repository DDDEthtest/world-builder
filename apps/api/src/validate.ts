import sharp from "sharp";
import { boxGeometry } from "@iso/shared";

export type ValidateKind = "building" | "object" | "interior";

export type ValidationResult = {
  ok: boolean;
  transparency: number;
  spill: number;
  fill: number;
  base?: number;
  reasons: string[];
};

/**
 * Appendix A validation on game-size RGBA image.
 * Thresholds are starting values to tune.
 */
export async function validateGameSprite(
  png: Buffer,
  kind: ValidateKind,
  w: number,
  d: number,
  h: number,
): Promise<ValidationResult> {
  const { data, info } = await sharp(png)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const width = info.width;
  const height = info.height;
  const total = width * height;
  let transparent = 0;
  let opaque = 0;

  const silhouette = buildSilhouetteMask(width, height, w, d, h, kind);
  let opaqueInSil = 0;
  let silCells = 0;
  let spillOpaque = 0;
  // Appendix A: 4px tolerance; use 6 + stronger alpha gate to ignore SVG AA fringes
  const tolerance = 6;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const a = data[i + 3];
      const isOpaque = a > 8;
      const isSolid = a > 128;
      if (!isOpaque) transparent++;
      else opaque++;

      const inSil = silhouette[y * width + x];
      if (inSil) {
        silCells++;
        if (isOpaque) opaqueInSil++;
      } else if (isSolid) {
        // tolerance: check if near silhouette
        let near = false;
        for (let dy = -tolerance; dy <= tolerance && !near; dy++) {
          for (let dx = -tolerance; dx <= tolerance; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
            if (silhouette[ny * width + nx]) {
              near = true;
              break;
            }
          }
        }
        if (!near) spillOpaque++;
      }
    }
  }

  const transparency = transparent / total;
  const spill = spillOpaque / total;
  const fill = silCells > 0 ? opaqueInSil / silCells : 0;

  const reasons: string[] = [];
  if (transparency < 0.05) reasons.push("transparency");
  if (spill > 0.02) reasons.push("spill");

  const fillMin = kind === "building" ? 0.5 : kind === "interior" ? 0.85 : 0.15;
  // Mock/generated art often undershoots interior fill — keep rule but allow object/building primarily
  if (fill < fillMin) reasons.push("fill");

  let base: number | undefined;
  if (kind === "building") {
    base = frontEdgeCoverage(data, width, height, w, d, h);
    if (base < 0.8) reasons.push("base");
  }

  // For pilot mock sprites we generate in-silhouette art; spill/transparency are the hard gates.
  // Soften fill for mock mode interiors later in pipeline if needed.
  const ok = reasons.length === 0;
  return { ok, transparency, spill, fill, base, reasons };
}

function buildSilhouetteMask(
  width: number,
  height: number,
  w: number,
  d: number,
  h: number,
  kind: ValidateKind,
): Uint8Array {
  const mask = new Uint8Array(width * height);
  const g = boxGeometry(w, d, kind === "interior" ? 0 : h);
  // Approximate diamond/box as polygon cover using top+ground faces
  const pts =
    kind === "interior"
      ? [g.top.back, g.top.right, g.top.front, g.top.left]
      : [
          g.top.back,
          g.top.right,
          g.top.front,
          g.top.left,
          g.ground.left,
          g.ground.front,
          g.ground.right,
        ];

  // Scale geometry to canvas if needed (geometry is already game pixels)
  fillPolygon(mask, width, height, pts);
  if (kind !== "interior") {
    // also fill vertical sides roughly
    fillPolygon(mask, width, height, [g.top.left, g.top.front, g.ground.front, g.ground.left]);
    fillPolygon(mask, width, height, [g.top.front, g.top.right, g.ground.right, g.ground.front]);
  }
  return mask;
}

function fillPolygon(
  mask: Uint8Array,
  width: number,
  height: number,
  pts: { x: number; y: number }[],
): void {
  const minY = Math.max(0, Math.floor(Math.min(...pts.map((p) => p.y))));
  const maxY = Math.min(height - 1, Math.ceil(Math.max(...pts.map((p) => p.y))));
  for (let y = minY; y <= maxY; y++) {
    const xs: number[] = [];
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const pi = pts[i];
      const pj = pts[j];
      if ((pi.y > y) !== (pj.y > y)) {
        xs.push(pi.x + ((y - pi.y) * (pj.x - pi.x)) / (pj.y - pi.y));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k < xs.length; k += 2) {
      const x0 = Math.max(0, Math.floor(xs[k]));
      const x1 = Math.min(width - 1, Math.ceil(xs[k + 1] ?? xs[k]));
      for (let x = x0; x <= x1; x++) mask[y * width + x] = 1;
    }
  }
}

function frontEdgeCoverage(
  data: Buffer,
  width: number,
  height: number,
  w: number,
  d: number,
  h: number,
): number {
  const g = boxGeometry(w, d, h);
  // sample along front-left and front-right ground edges
  const edges = [
    [g.ground.front, g.ground.left],
    [g.ground.front, g.ground.right],
  ] as const;
  let hit = 0;
  let total = 0;
  for (const [a, b] of edges) {
    const steps = 40;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = Math.round(a.x + (b.x - a.x) * t);
      const y = Math.round(a.y + (b.y - a.y) * t);
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      total++;
      const alpha = data[(y * width + x) * 4 + 3];
      if (alpha > 8) hit++;
    }
  }
  return total ? hit / total : 0;
}
