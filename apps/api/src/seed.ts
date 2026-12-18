import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  makeAvatarFrame,
  makeBuildingSprite,
  makeGroundTile,
  makeInteriorSprite,
  makeObjectSprite,
  makeStyleAnchor,
} from "./assetGen.js";
import {
  AVATAR_GAME_H,
  AVATAR_GAME_W,
  processAvatarFacing,
  type AvatarFacing,
} from "./avatarProcess.js";
import { looksLikeHandArt } from "./galleryProcess.js";
import { getDb, STORAGE_DIR } from "./db.js";
import { storeImage } from "./images.js";
import { BUILDING_TEMPLATE, INTERIOR_TEMPLATE, OBJECT_TEMPLATE } from "./prompts.js";
import { id } from "./ids.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const assetsRoot = path.resolve(__dirname, "../../../assets");

const STORE_SPRITE: Record<AvatarFacing, string> = {
  "down-left": "face-down-left.png",
  "down-right": "face-down-right.png",
  "up-left": "face-up-left.png",
  "up-right": "face-up-right.png",
};

/** Prefer committed game art; else black-key store/raw sources; else procedural stub. */
async function loadOrBuildAvatarFrame(
  root: string,
  facing: AvatarFacing,
): Promise<Buffer> {
  const gamePath = path.join(root, `avatars/${facing}.png`);
  if (fs.existsSync(gamePath)) {
    const existing = fs.readFileSync(gamePath);
    // Heuristic: processed watercolor frames are much larger than procedural stubs (~1–2KB).
    if (existing.length > 4000) return existing;
  }

  const candidates = [
    path.join(root, `avatars/raw/${STORE_SPRITE[facing]}`),
    path.join(root, `avatars/raw/${facing}.png`),
    `/cursor/stores/self/media/avatar-sprites/${STORE_SPRITE[facing]}`,
  ];
  for (const src of candidates) {
    if (!fs.existsSync(src)) continue;
    return processAvatarFacing(fs.readFileSync(src));
  }

  return makeAvatarFrame(facing);
}

async function main() {
  fs.mkdirSync(STORAGE_DIR, { recursive: true });
  fs.mkdirSync(path.join(assetsRoot, "gallery"), { recursive: true });
  fs.mkdirSync(path.join(assetsRoot, "avatars"), { recursive: true });
  fs.mkdirSync(path.join(assetsRoot, "ground"), { recursive: true });

  const db = getDb();

  // Refresh gallery rows; presets are upserted below (may be referenced by designs)
  db.exec(`DELETE FROM preset_gallery`);

  const style = await makeStyleAnchor();
  storeImage(db, style, 512, 512, "style");
  fs.writeFileSync(path.join(assetsRoot, "style-anchor.png"), style);

  const ground = await makeGroundTile();
  const groundHash = storeImage(db, ground, 64, 32, "game");
  fs.writeFileSync(path.join(assetsRoot, "ground/tile.png"), ground);
  fs.writeFileSync(path.join(STORAGE_DIR, "ground-tile.png"), ground);

  fs.mkdirSync(path.join(STORAGE_DIR, "avatars"), { recursive: true });
  for (const facing of ["down-left", "down-right", "up-left", "up-right"] as const) {
    const frame = await loadOrBuildAvatarFrame(assetsRoot, facing);
    storeImage(db, frame, AVATAR_GAME_W, AVATAR_GAME_H, "game");
    fs.writeFileSync(path.join(assetsRoot, `avatars/${facing}.png`), frame);
    fs.writeFileSync(path.join(STORAGE_DIR, `avatars/${facing}.png`), frame);
    // Keep Vite public copy in sync for localhost (no API required for avatar art).
    const webPublic = path.resolve(assetsRoot, "../apps/web/public/avatars");
    fs.mkdirSync(webPublic, { recursive: true });
    fs.writeFileSync(path.join(webPublic, `${facing}.png`), frame);
  }

  const buildingId = "preset_building";
  const solidId = "preset_solid";
  const smallId = "preset_small";

  const upsertPreset = db.prepare(
    `INSERT INTO presets (
      id, name, kind, min_w, max_w, min_d, max_d, height, has_interior, interior_w, interior_d,
      blocks_movement, can_be_collectible, generation_fee_credits, prompt_template, interior_prompt_template, guide_kind
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name=excluded.name, prompt_template=excluded.prompt_template,
      interior_prompt_template=excluded.interior_prompt_template`,
  );

  upsertPreset.run(
    buildingId,
    "Building",
    "building",
    10,
    10,
    10,
    10,
    10,
    1,
    8,
    8,
    1,
    0,
    1,
    BUILDING_TEMPLATE,
    INTERIOR_TEMPLATE,
    "building",
  );

  upsertPreset.run(
    solidId,
    "Solid object",
    "object",
    1,
    1,
    1,
    1,
    1,
    0,
    null,
    null,
    1,
    1,
    1,
    OBJECT_TEMPLATE,
    null,
    "object",
  );

  upsertPreset.run(
    smallId,
    "Small item",
    "object",
    1,
    1,
    1,
    1,
    1,
    0,
    null,
    null,
    0,
    1,
    1,
    OBJECT_TEMPLATE,
    null,
    "object",
  );

  /** Prefer committed gallery PNG (hand art) over procedural cuboid — same idea as avatars. */
  async function loadOrBuildGalleryPng(
    relativeName: string,
    fallback: () => Promise<Buffer>,
  ): Promise<Buffer> {
    const committed = path.join(assetsRoot, "gallery", relativeName);
    if (fs.existsSync(committed)) {
      const existing = fs.readFileSync(committed);
      if (looksLikeHandArt(existing)) return existing;
    }
    return fallback();
  }

  const buildingExt = await loadOrBuildGalleryPng("preset_building_cottage_a.png", () =>
    makeBuildingSprite("#d4a574"),
  );
  const buildingExt2 = await loadOrBuildGalleryPng("preset_building_cottage_b.png", () =>
    makeBuildingSprite("#a8c5a0"),
  );
  const cottageAInterior = await loadOrBuildGalleryPng(
    "preset_building_cottage_a_interior.png",
    () => makeInteriorSprite(),
  );
  const interior = await makeInteriorSprite();
  const tree = await makeObjectSprite("tree", "#6aa84f");
  const statue = await makeObjectSprite("statue", "#9aa0a6");
  const coin = await makeObjectSprite("coin", "#f1c232");
  const flower = await makeObjectSprite("flower", "#e06666");

  async function addGallery(
    presetId: string,
    buf: Buffer,
    label: string,
    galleryKind: "exterior" | "interior" | "object",
    w: number,
    h: number,
  ) {
    const hash = storeImage(db, buf, w, h, "game");
    db.prepare(
      `INSERT INTO preset_gallery (id, preset_id, image_hash, label, gallery_kind)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(id("gal"), presetId, hash, label, galleryKind);
    const file = `${presetId}_${label.replace(/\s+/g, "_").toLowerCase()}.png`;
    // loadOrBuildGalleryPng already preferred committed hand-art for Cottage A,
    // so this write keeps assets/gallery in sync without reverting to a cuboid.
    fs.writeFileSync(path.join(assetsRoot, "gallery", file), buf);
  }

  await addGallery(buildingId, buildingExt, "Cottage A", "exterior", 640, 640);
  await addGallery(buildingId, buildingExt2, "Cottage B", "exterior", 640, 640);
  await addGallery(buildingId, cottageAInterior, "Cottage A interior", "interior", 512, 384);
  await addGallery(buildingId, interior, "Interior cutaway", "interior", 512, 384);
  await addGallery(solidId, tree, "Tree", "object", 64, 64);
  await addGallery(solidId, statue, "Statue", "object", 64, 64);
  await addGallery(smallId, coin, "Coin", "object", 64, 64);
  await addGallery(smallId, flower, "Flower", "object", 64, 64);

  // meta for client
  fs.writeFileSync(
    path.join(STORAGE_DIR, "meta.json"),
    JSON.stringify({ groundHash, seededAt: new Date().toISOString() }, null, 2),
  );

  console.log("Seed complete:", {
    presets: 3,
    storage: STORAGE_DIR,
    assets: assetsRoot,
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
