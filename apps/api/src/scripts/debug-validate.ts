import { mockGenerateSprite } from "../mockGenerate.js";
import { downscaleToGameCanvas } from "../processImage.js";
import { validateGameSprite } from "../validate.js";

async function main() {
  const volume = { kind: "object" as const, w: 1, d: 1, h: 1 };
  const raw = await mockGenerateSprite(volume, "chest");
  const { game } = await downscaleToGameCanvas(raw, volume);
  console.log("object", await validateGameSprite(game, "object", 1, 1, 1));

  const bvol = { kind: "building" as const, w: 10, d: 10, h: 10 };
  const rawb = await mockGenerateSprite(bvol, "cottage");
  const { game: gameb } = await downscaleToGameCanvas(rawb, bvol);
  console.log("building", await validateGameSprite(gameb, "building", 10, 10, 10));
}

main();
