import sharp from "sharp";
import { spriteCanvasSize } from "@iso/shared";

const DEFAULT_BUILDING = spriteCanvasSize(10, 10, 10); // 640×640

/**
 * Fit a hand-painted building exterior onto the game canvas with the silhouette
 * bottom-centered on the brief front-corner anchor (ax=w*32, ay=canvas height).
 * Does not black-key (reference already has real alpha).
 */
export async function processBuildingExterior(
  inputPng: Buffer,
  opts: {
    width?: number;
    height?: number;
    /** Horizontal flip so a lower-right door becomes lower-left (brief). */
    flipX?: boolean;
    marginPx?: number;
  } = {},
): Promise<Buffer> {
  const width = opts.width ?? DEFAULT_BUILDING.width;
  const height = opts.height ?? DEFAULT_BUILDING.height;
  const marginPx = opts.marginPx ?? 8;
  const flipX = opts.flipX ?? true;

  let pipeline = sharp(inputPng).ensureAlpha();
  if (flipX) pipeline = pipeline.flop();

  const { data, info } = await pipeline.raw().toBuffer({ resolveWithObject: true });
  const { width: srcW, height: srcH, channels } = info;
  if (channels < 4) {
    throw new Error(`Expected RGBA input, got ${channels} channels`);
  }

  let minX = srcW;
  let minY = srcH;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < srcH; y++) {
    for (let x = 0; x < srcW; x++) {
      const a = data[(y * srcW + x) * 4 + 3]!;
      if (a < 16) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }

  if (maxX < 0) {
    return sharp({
      create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .png()
      .toBuffer();
  }

  // Pad sides/top for soft edges; keep opaque base flush with crop bottom so
  // bottom-align places the front corner on the canvas anchor row.
  const left = Math.max(0, minX - marginPx);
  const top = Math.max(0, minY - marginPx);
  const right = Math.min(srcW - 1, maxX + marginPx);
  const bottom = Math.min(srcH - 1, maxY);
  const cropW = right - left + 1;
  const cropH = bottom - top + 1;

  const scale = Math.min(width / cropW, height / cropH);
  const destW = Math.max(1, Math.round(cropW * scale));
  const destH = Math.max(1, Math.round(cropH * scale));
  // Bottom-center on front-corner anchor (320, 640) for 10×10×10.
  const leftPad = Math.round((width - destW) / 2);
  const topPad = height - destH;

  const cropped = await sharp(data, { raw: { width: srcW, height: srcH, channels: 4 } })
    .extract({ left, top, width: cropW, height: cropH })
    .resize(destW, destH, { kernel: sharp.kernel.lanczos3, fit: "fill" })
    .png()
    .toBuffer();

  return sharp({
    create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: cropped, left: leftPad, top: topPad }])
    .png()
    .toBuffer();
}

/** Heuristic: committed watercolor art is much larger than procedural SVG stubs (~10KB). */
export function looksLikeHandArt(buf: Buffer): boolean {
  return buf.length > 40_000;
}
