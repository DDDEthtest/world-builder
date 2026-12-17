import assert from "node:assert/strict";
import { describe, it } from "node:test";
import sharp from "sharp";
import { AVATAR_GAME_H, AVATAR_GAME_W, processAvatarFacing } from "./avatarProcess.js";

describe("processAvatarFacing", () => {
  it("keys solid black to transparent and outputs 64×96", async () => {
    const input = await sharp({
      create: {
        width: 128,
        height: 128,
        channels: 3,
        background: { r: 0, g: 0, b: 0 },
      },
    })
      .composite([
        {
          input: await sharp({
            create: {
              width: 40,
              height: 60,
              channels: 3,
              background: { r: 220, g: 160, b: 80 },
            },
          })
            .png()
            .toBuffer(),
          left: 44,
          top: 40,
        },
      ])
      .png()
      .toBuffer();

    const out = await processAvatarFacing(input);
    const { data, info } = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    assert.equal(info.width, AVATAR_GAME_W);
    assert.equal(info.height, AVATAR_GAME_H);

    // Corners should be transparent after key + crop/pad
    for (const [x, y] of [
      [0, 0],
      [info.width - 1, 0],
      [0, info.height - 1],
      [info.width - 1, info.height - 1],
    ] as const) {
      const a = data[(y * info.width + x) * 4 + 3]!;
      assert.equal(a, 0);
    }

    let opaque = 0;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i]! > 200) opaque++;
    }
    assert.ok(opaque > 100, `expected character pixels, got opaque=${opaque}`);
  });
});
