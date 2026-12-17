import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import { resetDbForTests } from "../db.js";
import { upsertUser } from "./users.js";
import { placeGalleryDesign } from "./placement.js";
import { claimCopy } from "./claim.js";
import { storeImage } from "../images.js";
import { id } from "../ids.js";
import { BUILDING_TEMPLATE, OBJECT_TEMPLATE } from "../prompts.js";
import sharp from "sharp";

async function tinyPng() {
  return sharp({
    create: { width: 64, height: 64, channels: 4, background: { r: 200, g: 100, b: 50, alpha: 1 } },
  })
    .png()
    .toBuffer();
}

describe("claimCopy", () => {
  before(async () => {
    process.env.ISO_DATA_DIR = `/tmp/iso-claim-test-${process.pid}`;
    const db = resetDbForTests();
    const png = await tinyPng();
    const hash = storeImage(db, png, 64, 64, "game");

    db.prepare(
      `INSERT INTO presets (id, name, kind, min_w, max_w, min_d, max_d, height, has_interior,
        blocks_movement, can_be_collectible, generation_fee_credits, prompt_template, guide_kind)
       VALUES ('preset_small', 'Small', 'object', 1,1,1,1,1,0,0,1,1,?, 'object')`,
    ).run(OBJECT_TEMPLATE);
    void BUILDING_TEMPLATE;

    db.prepare(
      `INSERT INTO preset_gallery (id, preset_id, image_hash, label, gallery_kind)
       VALUES ('gal1', 'preset_small', ?, 'Coin', 'object')`,
    ).run(hash);
  });

  it("assigns lowest serial atomically and rejects second collect", async () => {
    const db = resetDbForTests();
    // re-seed minimal after reset
    const png = await tinyPng();
    const hash = storeImage(db, png, 64, 64, "game");
    db.prepare(
      `INSERT INTO presets (id, name, kind, min_w, max_w, min_d, max_d, height, has_interior,
        blocks_movement, can_be_collectible, generation_fee_credits, prompt_template, guide_kind)
       VALUES ('preset_small', 'Small', 'object', 1,1,1,1,1,0,0,1,1,?, 'object')`,
    ).run(OBJECT_TEMPLATE);
    db.prepare(
      `INSERT INTO preset_gallery (id, preset_id, image_hash, label, gallery_kind)
       VALUES ('gal1', 'preset_small', ?, 'Coin', 'object')`,
    ).run(hash);

    const owner = upsertUser(db, "owner@test.com");
    const visitor = upsertUser(db, "visitor@test.com");
    const visitor2 = upsertUser(db, "visitor2@test.com");

    const placed = placeGalleryDesign(db, {
      userId: owner.userId,
      plotId: owner.plotId,
      presetId: "preset_small",
      galleryImageId: "gal1",
      gx: 10,
      gy: 10,
      w: 1,
      d: 1,
      h: 1,
      space: "plot",
      collectible: true,
      editionSize: 2,
    });

    const c1 = claimCopy(db, {
      userId: visitor.userId,
      designId: placed.designId,
      plotId: owner.plotId,
      avatarCell: { gx: 10, gy: 10 },
    });
    assert.equal(c1.serial, 1);

    assert.throws(() =>
      claimCopy(db, {
        userId: visitor.userId,
        designId: placed.designId,
        plotId: owner.plotId,
        avatarCell: { gx: 10, gy: 10 },
      }),
    );

    const c2 = claimCopy(db, {
      userId: visitor2.userId,
      designId: placed.designId,
      plotId: owner.plotId,
      avatarCell: { gx: 11, gy: 10 },
    });
    assert.equal(c2.serial, 2);

    const remaining = db
      .prepare(`SELECT COUNT(*) AS n FROM placements WHERE design_id = ?`)
      .get(placed.designId) as { n: number };
    assert.equal(remaining.n, 0);
    void id;
  });
});
