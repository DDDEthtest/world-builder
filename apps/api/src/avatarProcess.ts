import sharp from "sharp";

/** Soft black-key thresholds for watercolor fringes on near-black, near-neutral pixels. */
const T_LOW = 12;
const T_HIGH = 48;
/** Max channel spread treated as “background grey” (avoids punching hair/boots). */
const CHROMA_MAX = 18;

export const AVATAR_GAME_W = 64;
export const AVATAR_GAME_H = 96;

export type AvatarFacing = "down-left" | "down-right" | "up-left" | "up-right";

/**
 * Black-key + soft-threshold alpha, crop to content, pad into 64×96 with feet near bottom-center.
 */
export async function processAvatarFacing(inputPng: Buffer): Promise<Buffer> {
  const { data, info } = await sharp(inputPng)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height, channels } = info;
  if (channels < 4) {
    throw new Error(`Expected RGBA input, got ${channels} channels`);
  }

  const out = Buffer.from(data);

  for (let i = 0; i < out.length; i += 4) {
    const r = out[i]!;
    const g = out[i + 1]!;
    const b = out[i + 2]!;
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    const chroma = mx - mn;

    if (chroma > CHROMA_MAX) continue;

    if (mx <= T_LOW) {
      out[i + 3] = 0;
    } else if (mx < T_HIGH) {
      const t = (mx - T_LOW) / (T_HIGH - T_LOW);
      out[i + 3] = Math.round(255 * t);
    }
  }

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const a = out[(y * width + x) * 4 + 3]!;
      if (a < 16) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }

  if (maxX < 0) {
    return sharp({
      create: {
        width: AVATAR_GAME_W,
        height: AVATAR_GAME_H,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .png()
      .toBuffer();
  }

  const pad = 8;
  const left = Math.max(0, minX - pad);
  const top = Math.max(0, minY - pad);
  const right = Math.min(width - 1, maxX + pad);
  const bottom = Math.min(height - 1, maxY + pad);
  const cropW = right - left + 1;
  const cropH = bottom - top + 1;

  const croppedPng = await sharp(out, {
    raw: { width, height, channels: 4 },
  })
    .extract({ left, top, width: cropW, height: cropH })
    .png()
    .toBuffer();

  // Fit inside 64×96, then extend with transparent padding so feet sit on the bottom edge.
  const fittedMeta = await sharp(croppedPng)
    .resize(AVATAR_GAME_W, AVATAR_GAME_H, {
      fit: "inside",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .ensureAlpha()
    .toBuffer({ resolveWithObject: true });

  const fw = fittedMeta.info.width;
  const fh = fittedMeta.info.height;
  const leftPad = Math.floor((AVATAR_GAME_W - fw) / 2);
  const rightPad = AVATAR_GAME_W - fw - leftPad;
  const topPad = AVATAR_GAME_H - fh;

  return sharp(fittedMeta.data)
    .extend({
      top: topPad,
      bottom: 0,
      left: leftPad,
      right: rightPad,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer();
}
