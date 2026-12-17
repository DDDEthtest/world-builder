import { describe, it } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { looksLikeHandArt, processBuildingExterior } from "./galleryProcess.js";

describe("galleryProcess", () => {
  it("looksLikeHandArt rejects tiny procedural stubs", () => {
    assert.equal(looksLikeHandArt(Buffer.alloc(8_000)), false);
    assert.equal(looksLikeHandArt(Buffer.alloc(50_000)), true);
  });

  it("processBuildingExterior outputs 640×640 RGBA with content on the bottom", async () => {
    // Synthetic cottage-ish blob: opaque diamond-ish block above transparent margin.
    const src = await sharp({
      create: {
        width: 400,
        height: 400,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .composite([
        {
          input: await sharp({
            create: {
              width: 200,
              height: 280,
              channels: 4,
              background: { r: 200, g: 160, b: 100, alpha: 255 },
            },
          })
            .png()
            .toBuffer(),
          left: 100,
          top: 60,
        },
      ])
      .png()
      .toBuffer();

    const out = await processBuildingExterior(src, { flipX: false });
    const meta = await sharp(out).metadata();
    assert.equal(meta.width, 640);
    assert.equal(meta.height, 640);

    const { data, info } = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let maxY = -1;
    for (let y = 0; y < info.height; y++) {
      for (let x = 0; x < info.width; x++) {
        if (data[(y * info.width + x) * 4 + 3]! >= 16) maxY = y;
      }
    }
    // Base should sit on (or within a few px of) the canvas bottom.
    assert.ok(maxY >= 636, `expected base near bottom, maxY=${maxY}`);
  });
});
