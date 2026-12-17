import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ARROW_DELTA, facingFromStep, type ArrowKey } from "./pathfinding.js";

describe("arrow keys → grid delta → facing", () => {
  const cases: { key: ArrowKey; facing: ReturnType<typeof facingFromStep> }[] = [
    { key: "ArrowRight", facing: "down-right" },
    { key: "ArrowLeft", facing: "up-left" },
    { key: "ArrowDown", facing: "down-left" },
    { key: "ArrowUp", facing: "up-right" },
  ];

  for (const { key, facing } of cases) {
    it(`${key} → ${facing}`, () => {
      const from = { gx: 10, gy: 10 };
      const delta = ARROW_DELTA[key];
      const to = { gx: from.gx + delta.gx, gy: from.gy + delta.gy };
      assert.equal(facingFromStep(from, to), facing);
    });
  }
});
