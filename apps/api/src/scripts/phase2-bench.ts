/**
 * Phase 2 gate: generate a batch of mock/real sprites and measure
 * validation pass + accept-without-retry rate.
 */
import { getDb } from "../db.js";
import { upsertUser } from "../services/users.js";
import { generateCandidate } from "../services/generation.js";
import { acceptGeneration } from "../services/accept.js";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function main() {
  // Assume `npm run seed` already ran; avoid wiping an in-use DB mid-bench.
  const db = getDb();
  const preset = db.prepare(`SELECT id FROM presets WHERE id = 'preset_building'`).get();
  if (!preset) {
    await new Promise<void>((resolve, reject) => {
      const child = spawn("npx", ["tsx", path.join(__dirname, "../seed.ts")], {
        stdio: "inherit",
        cwd: path.join(__dirname, "../.."),
        env: process.env,
      });
      child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`seed ${code}`))));
    });
  }
  const user = upsertUser(db, `bench_${Date.now()}@example.com`);

  const cases: Array<{ presetId: string; w: number; d: number; h: number; prompt: string; gx: number; gy: number }> = [];
  const buildingPrompts = [
    "a two-storey cottage with a steep terracotta tiled roof",
    "a tiny bakery with striped awning",
    "a wooden windmill",
    "a mossy stone chapel",
    "a pastel townhouse",
  ];
  const objectPrompts = [
    "a small wooden treasure chest with brass fittings",
    "a red mailbox",
    "a clay flower pot",
    "a lantern on a post",
    "a barrel of apples",
  ];

  // Non-overlapping footprints on a 50×50 plot (leave door row free below buildings)
  const buildingSlots = [
    [1, 1],
    [14, 1],
    [27, 1],
    [1, 16],
    [14, 16],
    [27, 16],
    [1, 31],
    [14, 31],
    [27, 31],
    [40, 1],
  ];
  let bi = 0;
  for (const prompt of buildingPrompts) {
    for (let i = 0; i < 2; i++) {
      const [gx, gy] = buildingSlots[bi++]!;
      cases.push({
        presetId: "preset_building",
        w: 10,
        d: 10,
        h: 10,
        prompt: `${prompt} variant ${i}`,
        gx,
        gy,
      });
    }
  }
  let ox = 40;
  let oy = 16;
  for (const prompt of objectPrompts) {
    for (let i = 0; i < 2; i++) {
      cases.push({
        presetId: "preset_solid",
        w: 1,
        d: 1,
        h: 1,
        prompt: `${prompt} ${i}`,
        gx: ox,
        gy: oy,
      });
      oy += 2;
      if (oy > 45) {
        oy = 16;
        ox += 2;
      }
    }
  }

  let validationPass = 0;
  let acceptedFirstTry = 0;
  const total = cases.length;

  for (const c of cases) {
    const res = await generateCandidate(db, {
      userId: user.userId,
      plotId: user.plotId,
      presetId: c.presetId,
      gx: c.gx,
      gy: c.gy,
      w: c.w,
      d: c.d,
      h: c.h,
      space: "plot",
      prompt: c.prompt,
    });
    if (res.validationOk) {
      validationPass++;
      try {
        acceptGeneration(db, res.generationId, user.userId);
        acceptedFirstTry++;
      } catch {
        // placement collision — still counts as validation pass
      }
    }
  }

  const validationRate = validationPass / total;
  const acceptRate = acceptedFirstTry / total;
  console.log(
    JSON.stringify(
      {
        total,
        validationPass,
        acceptedFirstTry,
        validationRate,
        acceptRate,
        gate70: validationRate >= 0.7 && acceptRate >= 0.7,
        mode: process.env.GEMINI_API_KEY ? "gemini" : "mock",
      },
      null,
      2,
    ),
  );
  if (validationRate < 0.7 || acceptRate < 0.7) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
