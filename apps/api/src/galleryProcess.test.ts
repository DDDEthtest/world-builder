import { describe, it } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { looksLikeHandArt, processBuildingExterior } from "./galleryProcess.js";

describe("galleryProcess", () => {
  it("looksLikeHandArt rejects tiny procedural stubs", () => {
    assert.equal(looksLikeHandArt(Buffer.alloc(8_000)), false);
    assert.equal(looksLikeHandArt(Buffer.alloc(50_000)), true);
  });

  it("processBuildingExterior center-footprint: 640×640 with default inset tip", async () => {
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

    const out = await processBuildingExterior(src);
    const meta = await sharp(out).metadata();
    assert.equal(meta.width, 640);
    assert.equal(meta.height, 640);

    const { data, info } = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let minX = info.width;
    let maxX = -1;
    let minY = info.height;
    let maxY = -1;
    for (let y = 0; y < info.height; y++) {
      for (let x = 0; x < info.width; x++) {
        if (data[(y * info.width + x) * 4 + 3]! < 16) continue;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    // Tip inset from canvas bottom (~15% of half-floor → ~616 for 10×10×10).
    assert.ok(maxY < 630, `expected inset tip, maxY=${maxY}`);
    assert.ok(maxY > 580, `expected tip near ground-center inset, maxY=${maxY}`);
    // Horizontally centered with side padding.
    const leftPad = minX;
    const rightPad = info.width - 1 - maxX;
    assert.ok(Math.abs(leftPad - rightPad) <= 2, `expected centered, L=${leftPad} R=${rightPad}`);
    assert.ok(maxX - minX + 1 < 580, `expected ~15% width inset, contentW=${maxX - minX + 1}`);
  });

  it("processBuildingExterior front-corner mode still bottom-flushes", async () => {
    const src = await sharp({
      create: {
        width: 200,
        height: 200,
        channels: 4,
        background: { r: 180, g: 140, b: 90, alpha: 255 },
      },
    })
      .png()
      .toBuffer();

    const out = await processBuildingExterior(src, {
      fitMode: "front-corner",
      padFraction: 0,
      flipX: false,
    });
    const { data, info } = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let maxY = -1;
    for (let y = 0; y < info.height; y++) {
      for (let x = 0; x < info.width; x++) {
        if (data[(y * info.width + x) * 4 + 3]! >= 16) maxY = y;
      }
    }
    assert.ok(maxY >= 636, `expected base near bottom, maxY=${maxY}`);
  });
});
