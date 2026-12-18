/**
 * One-shot: Project-store cottage reference → assets/gallery/preset_building_cottage_a.png (640×640).
 *
 * Usage: npm run process-cottage-a -w @iso/api
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { processBuildingExterior } from "../galleryProcess.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../../../");
const outPath = path.join(repoRoot, "assets/gallery/preset_building_cottage_a.png");
const rawDir = path.join(repoRoot, "assets/gallery/raw");
const rawOut = path.join(rawDir, "cottage-a-reference.png");

const candidates = [
  "/cursor/stores/self/media/sprite-placement/cottage1-original.png",
  "/cursor/stores/bc-91120d4e-7f76-42ee-ba9c-00f1a90be37f/media/sprite-placement/cottage1-original.png",
  "/cursor/stores/self/media/gallery-art/cottage-reference.png",
  "/cursor/stores/bc-91120d4e-7f76-42ee-ba9c-00f1a90be37f/media/gallery-art/cottage-reference.png",
  path.join(rawDir, "cottage-a-reference.png"),
];

async function main() {
  const src = candidates.find((p) => fs.existsSync(p));
  if (!src) {
    throw new Error(`Cottage reference not found. Tried:\n${candidates.join("\n")}`);
  }

  const input = fs.readFileSync(src);
  fs.mkdirSync(rawDir, { recursive: true });
  if (src !== rawOut) fs.writeFileSync(rawOut, input);

  // 10×10 footprint: ~2 empty cells each side → inner ≈ 6/10 → padFraction 0.4
  const game = await processBuildingExterior(input, {
    flipX: false,
    padFraction: 0.4,
    fitMode: "center-footprint",
  });
  const meta = await (await import("sharp")).default(game).metadata();
  if (meta.width !== 640 || meta.height !== 640) {
    throw new Error(`Expected 640×640, got ${meta.width}×${meta.height}`);
  }

  fs.writeFileSync(outPath, game);
  console.log("Wrote", outPath, `(${game.length} bytes from ${src})`);
  console.log("Raw copy", rawOut);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
