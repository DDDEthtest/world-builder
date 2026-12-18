import sharp from "sharp";
import { interiorCanvasSize, spriteCanvasSize, spriteGroundCenter } from "@iso/shared";

const DEFAULT_BUILDING = spriteCanvasSize(10, 10, 10); // 640×640
const DEFAULT_VOLUME = { w: 10, d: 10, h: 10 } as const;
const DEFAULT_INTERIOR = interiorCanvasSize(8, 8, 4); // 512×384

/**
 * Fit a hand-painted building exterior onto the game canvas.
 * Default: contain with ~15% inset, composite so the painted base sits
 * centered in the footprint diamond (ground-center layout). No door flip.
 * Does not black-key (reference already has real alpha).
 */
export async function processBuildingExterior(
  inputPng: Buffer,
  opts: {
    width?: number;
    height?: number;
    /** Volume used for ground-diamond math (default 10×10×10). */
    w?: number;
    d?: number;
    h?: number;
    /** Horizontal flip (legacy door-face). Default false — no door face. */
    flipX?: boolean;
    marginPx?: number;
    /** Inset from max-contain (0.15 = ~15% padding). */
    padFraction?: number;
    /**
     * center-footprint (default): tip inset, ground center at formula mid-diamond.
     * front-corner: bottom-flush tip on canvas bottom (legacy brief).
     */
    fitMode?: "center-footprint" | "front-corner";
  } = {},
): Promise<Buffer> {
  const width = opts.width ?? DEFAULT_BUILDING.width;
  const height = opts.height ?? DEFAULT_BUILDING.height;
  const volW = opts.w ?? DEFAULT_VOLUME.w;
  const volD = opts.d ?? DEFAULT_VOLUME.d;
  const volH = opts.h ?? DEFAULT_VOLUME.h;
  const marginPx = opts.marginPx ?? 8;
  const flipX = opts.flipX ?? false;
  const padFraction = opts.padFraction ?? 0.15;
  const fitMode = opts.fitMode ?? "center-footprint";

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

  // Pad sides/top for soft edges; keep opaque base flush with crop bottom.
  const left = Math.max(0, minX - marginPx);
  const top = Math.max(0, minY - marginPx);
  const right = Math.min(srcW - 1, maxX + marginPx);
  const bottom = Math.min(srcH - 1, maxY);
  const cropW = right - left + 1;
  const cropH = bottom - top + 1;

  const fitScale = Math.max(0, 1 - padFraction) * Math.min(width / cropW, height / cropH);
  const destW = Math.max(1, Math.round(cropW * fitScale));
  const destH = Math.max(1, Math.round(cropH * fitScale));
  const leftPad = Math.round((width - destW) / 2);

  let topPad: number;
  if (fitMode === "front-corner") {
    topPad = height - destH;
  } else {
    const ground = spriteGroundCenter(volW, volD, volH);
    const floorH = (volW + volD) * 16;
    const tipY = Math.min(
      height - 1,
      Math.round(ground.ay + Math.max(0, 1 - padFraction) * (floorH / 2)),
    );
    topPad = tipY - destH + 1;
    topPad = Math.max(0, Math.min(height - destH, topPad));
  }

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

/**
 * Fit a hand-painted building interior cutaway onto the game canvas.
 * Default: alpha-crop → uniform contain into 512×384 (8×8×4) with transparent
 * letterbox and ~10% inset. Does not stretch square art to 4:3.
 */
export async function processBuildingInterior(
  inputPng: Buffer,
  opts: {
    width?: number;
    height?: number;
    marginPx?: number;
    /** Inset from max-contain (0.1 = ~10% padding). */
    padFraction?: number;
  } = {},
): Promise<Buffer> {
  const width = opts.width ?? DEFAULT_INTERIOR.width;
  const height = opts.height ?? DEFAULT_INTERIOR.height;
  const marginPx = opts.marginPx ?? 8;
  const padFraction = opts.padFraction ?? 0.1;

  const pipeline = sharp(inputPng).ensureAlpha();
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

  const left = Math.max(0, minX - marginPx);
  const top = Math.max(0, minY - marginPx);
  const right = Math.min(srcW - 1, maxX + marginPx);
  const bottom = Math.min(srcH - 1, maxY + marginPx);
  const cropW = right - left + 1;
  const cropH = bottom - top + 1;

  const fitScale = Math.max(0, 1 - padFraction) * Math.min(width / cropW, height / cropH);
  const destW = Math.max(1, Math.round(cropW * fitScale));
  const destH = Math.max(1, Math.round(cropH * fitScale));
  const leftPad = Math.round((width - destW) / 2);
  const topPad = Math.round((height - destH) / 2);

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
