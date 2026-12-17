/**
 * One-shot: black-key store/media (or CLI paths) into assets/avatars/{facing}.png
 *
 * Default sources (Project store):
 *   face-down-left.png  → down-left.png
 *   face-down-right.png → down-right.png
 *   face-up-left.png    → up-left.png
 *   face-up-right.png   → up-right.png
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { processAvatarFacing, type AvatarFacing } from "../avatarProcess.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../../../");
const assetsAvatars = path.join(repoRoot, "assets/avatars");
const webPublicAvatars = path.join(repoRoot, "apps/web/public/avatars");

const DEFAULT_STORE = "/cursor/stores/self/media/avatar-sprites";

const MAP: { facing: AvatarFacing; file: string }[] = [
  { facing: "down-left", file: "face-down-left.png" },
  { facing: "down-right", file: "face-down-right.png" },
  { facing: "up-left", file: "face-up-left.png" },
  { facing: "up-right", file: "face-up-right.png" },
];

async function main() {
  const srcDir = process.argv[2] || DEFAULT_STORE;
  fs.mkdirSync(assetsAvatars, { recursive: true });
  fs.mkdirSync(webPublicAvatars, { recursive: true });

  for (const { facing, file } of MAP) {
    const src = path.join(srcDir, file);
    if (!fs.existsSync(src)) {
      throw new Error(`Missing source sprite: ${src}`);
    }
    const input = fs.readFileSync(src);
    const out = await processAvatarFacing(input);
    const dest = path.join(assetsAvatars, `${facing}.png`);
    const webDest = path.join(webPublicAvatars, `${facing}.png`);
    fs.writeFileSync(dest, out);
    fs.writeFileSync(webDest, out);
    console.log("wrote", dest, "and", webDest, `(${out.length} bytes)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
