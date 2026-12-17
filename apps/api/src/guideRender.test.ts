import { describe, it } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { renderGuideImage } from "./guideRender.js";

describe("guide images", () => {
  it("renders object guide at 1024x1024", async () => {
    const { png, width, height } = await renderGuideImage({
      kind: "object",
      w: 1,
      d: 1,
      h: 1,
    });
    assert.equal(width, 1024);
    assert.equal(height, 1024);
    const meta = await sharp(png).metadata();
    assert.equal(meta.width, 1024);
    assert.equal(meta.height, 1024);
  });

  it("renders building guide at 1024x1024", async () => {
    const { width, height } = await renderGuideImage({
      kind: "building",
      w: 10,
      d: 10,
      h: 10,
    });
    assert.equal(width, 1024);
    assert.equal(height, 1024);
  });

  it("renders interior guide at 1024x768", async () => {
    const { width, height } = await renderGuideImage({
      kind: "interior",
      w: 8,
      d: 8,
      wallH: 4,
    });
    assert.equal(width, 1024);
    assert.equal(height, 768);
  });
});
