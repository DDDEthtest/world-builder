/**
 * One-shot: Cottage A inside reference → assets/gallery/preset_building_cottage_a_interior.png (512×384).
 *
 * Usage: npm run process-cottage-a-interior -w @iso/api
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { processBuildingInterior } from "../galleryProcess.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../../../");
const outPath = path.join(repoRoot, "assets/gallery/preset_building_cottage_a_interior.png");
const rawDir = path.join(repoRoot, "assets/gallery/raw");
const rawOut = path.join(rawDir, "cottage-a-interior-reference.png");

const candidates = [
  "/cursor/stores/self/media/gallery-art/cottage-a-inside-reference.png",
  "/cursor/stores/bc-91120d4e-7f76-42ee-ba9c-00f1a90be37f/media/gallery-art/cottage-a-inside-reference.png",
  path.join(rawDir, "cottage-a-interior-reference.png"),
];

async function main() {
  const src = candidates.find((p) => fs.existsSync(p));
  if (!src) {
    throw new Error(`Cottage A interior reference not found. Tried:\n${candidates.join("\n")}`);
  }

  const input = fs.readFileSync(src);
  fs.mkdirSync(rawDir, { recursive: true });
  if (src !== rawOut) fs.writeFileSync(rawOut, input);

  const game = await processBuildingInterior(input, { padFraction: 0.1 });
  const meta = await (await import("sharp")).default(game).metadata();
  if (meta.width !== 512 || meta.height !== 384) {
    throw new Error(`Expected 512×384, got ${meta.width}×${meta.height}`);
  }

  fs.writeFileSync(outPath, game);
  console.log("Wrote", outPath, `(${game.length} bytes from ${src})`);
  console.log("Raw copy", rawOut);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
