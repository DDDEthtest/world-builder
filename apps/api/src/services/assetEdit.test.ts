import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getDb } from "../db.js";
import { storeImage } from "../images.js";
import { ensurePilotUser } from "./users.js";
import { applyGalleryEdit, editGalleryAsset } from "./assetEdit.js";
import { id } from "../ids.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../../../");

describe("assetEdit", () => {
  before(() => {
    // Force mock path (no live Gemini in CI).
    delete process.env.GEMINI_API_KEY;
  });

  it("edits and applies a building exterior gallery asset", async () => {
    const db = getDb();
    const session = ensurePilotUser(db, { email: "editor@test.local", displayName: "Editor" });
    const pngPath = path.join(repoRoot, "assets/gallery/preset_building_cottage_a.png");
    assert.ok(fs.existsSync(pngPath), "cottage exterior fixture missing");
    const buf = fs.readFileSync(pngPath);
    const hash = storeImage(db, buf, 640, 640, "game");
    const galId = id("gal");
    db.prepare(
      `INSERT OR IGNORE INTO presets (id, name, kind, min_w, max_w, min_d, max_d, height, has_interior,
        interior_w, interior_d, blocks_movement, can_be_collectible, generation_fee_credits, prompt_template, guide_kind)
       VALUES ('preset_building', 'Building', 'building', 10, 10, 10, 10, 10, 1, 8, 8, 1, 0, 1, 'x', 'building')`,
    ).run();
    db.prepare(
      `INSERT INTO preset_gallery (id, preset_id, image_hash, label, gallery_kind)
       VALUES (?, 'preset_building', ?, 'Cottage A', 'exterior')`,
    ).run(galId, hash);

    const edited = await editGalleryAsset(db, {
      userId: session.userId,
      galleryImageId: galId,
      prompt: "warmer roof tiles",
    });
    assert.ok(edited.previewHash);
    assert.equal(edited.slot, "outside");
    assert.equal(edited.creditsCharged, 1);

    const applied = applyGalleryEdit(db, {
      userId: session.userId,
      galleryImageId: galId,
      previewHash: edited.previewHash,
    });
    assert.equal(applied.imageHash, edited.previewHash);
    const row = db.prepare("SELECT image_hash FROM preset_gallery WHERE id = ?").get(galId) as {
      image_hash: string;
    };
    assert.equal(row.image_hash, edited.previewHash);
  });
});
