import type { Footprint } from "./types.js";

function maxGx(f: Footprint): number {
  return f.gx + f.w;
}
function minGx(f: Footprint): number {
  return f.gx;
}
function maxGy(f: Footprint): number {
  return f.gy + f.d;
}
function minGy(f: Footprint): number {
  return f.gy;
}

/**
 * Element A is behind B when A's max gx <= B's min gx, or A's max gy <= B's min gy.
 * Returns negative if a should draw before b (a behind).
 */
export function compareDepth(a: Footprint, b: Footprint): number {
  if (a === b) return 0;
  const aBehindB = maxGx(a) <= minGx(b) || maxGy(a) <= minGy(b);
  const bBehindA = maxGx(b) <= minGx(a) || maxGy(b) <= minGy(a);
  if (aBehindB && !bBehindA) return -1;
  if (bBehindA && !aBehindB) return 1;
  // Overlap / ambiguous: fall back to sum of coords (front-right draws later)
  const sa = a.gx + a.gy + a.w + a.d;
  const sb = b.gx + b.gy + b.w + b.d;
  return sa - sb;
}

export function sortByDepth<T extends Footprint>(items: T[]): T[] {
  return [...items].sort(compareDepth);
}
