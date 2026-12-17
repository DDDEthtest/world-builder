import sharp from "sharp";
import { guideSpecFor, type GuideVolume } from "@iso/shared";

/** Crop guide box area and downscale to game canvas with Lanczos on premultiplied alpha. */
export async function downscaleToGameCanvas(
  sourcePng: Buffer,
  volume: GuideVolume,
): Promise<{ game: Buffer; width: number; height: number }> {
  const spec = guideSpecFor(volume);
  const { offsetX, offsetY, width: bw, height: bh } = spec.boxArea;
  const { width, height } = spec.gameCanvas;

  // Resize source to guide canvas if needed, then extract box, then downscale
  const resized = await sharp(sourcePng)
    .resize(spec.guideCanvas.width, spec.guideCanvas.height, {
      fit: "fill",
      kernel: sharp.kernel.lanczos3,
    })
    .ensureAlpha()
    .png()
    .toBuffer();

  const game = await sharp(resized)
    .extract({ left: offsetX, top: offsetY, width: bw, height: bh })
    .resize(width, height, { kernel: sharp.kernel.lanczos3 })
    .ensureAlpha()
    .png()
    .toBuffer();

  return { game, width, height };
}
