/**
 * Simulates a closed Phase 4 playtest with N synthetic testers.
 * Records the brief's metrics via playtest-metrics shape.
 */
const API = process.env.API_URL || "http://localhost:8787";
const N = Number(process.env.PLAYTEST_N || 8);

async function json(res: Response) {
  const text = await res.text();
  if (!res.ok) throw new Error(`${res.status} ${text}`);
  return JSON.parse(text);
}

async function main() {
  const { gallery } = await json(await fetch(`${API}/presets`));
  const buildingGal = gallery.find(
    (g: { preset_id: string; gallery_kind: string }) =>
      g.preset_id === "preset_building" && g.gallery_kind === "exterior",
  );
  const smallGal = gallery.find((g: { preset_id: string }) => g.preset_id === "preset_small");

  const testers = [];
  for (let i = 0; i < N; i++) {
    const t = await json(
      await fetch(`${API}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: `playtest${i}@example.com`, displayName: `T${i}` }),
      }),
    );
    testers.push(t);
  }

  const firstSignIn = Date.now();
  let firstBuildingMs: number | null = null;

  for (let i = 0; i < testers.length; i++) {
    const t = testers[i];
    // Most testers place a building
    if (i < N - 1) {
      await json(
        await fetch(`${API}/placements/gallery`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId: t.userId,
            plotId: t.plotId,
            presetId: "preset_building",
            galleryImageId: buildingGal.id,
            gx: 8,
            gy: 8,
            w: 10,
            d: 10,
            h: 10,
          }),
        }),
      );
      if (firstBuildingMs == null) firstBuildingMs = Date.now() - firstSignIn;

      // Second build for half of them
      if (i % 2 === 0) {
        const gen = await json(
          await fetch(`${API}/generate`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              userId: t.userId,
              plotId: t.plotId,
              presetId: "preset_small",
              gx: 22,
              gy: 10,
              w: 1,
              d: 1,
              h: 1,
              prompt: `collectible charm ${i}`,
            }),
          }),
        );
        if (gen.validationOk) {
          await json(
            await fetch(`${API}/generate/accept`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                userId: t.userId,
                generationId: gen.generationId,
                collectible: true,
                editionSize: 4,
              }),
            }),
          );
        }
      }
    }
  }

  // Cross-visit + collect
  let visitCount = 0;
  for (let i = 0; i < testers.length; i++) {
    const host = testers[(i + 1) % testers.length];
    const visitor = testers[i];
    const plot = await json(await fetch(`${API}/plots/by-slug/${host.shareSlug}`));
    visitCount++;
    const col = plot.placements.find((p: { collectible: number }) => p.collectible);
    if (col) {
      try {
        await json(
          await fetch(`${API}/collect`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              userId: visitor.userId,
              designId: col.design_id,
              plotId: host.plotId,
              avatarGx: col.gx,
              avatarGy: col.gy,
            }),
          }),
        );
      } catch {
        /* sold out / already */
      }
    }
  }

  void smallGal;
  console.log(
    JSON.stringify(
      {
        simulatedTesters: N,
        visitsAttempted: visitCount,
        timeToFirstBuildingMs: firstBuildingMs,
        note: "Synthetic closed test stand-in for 5–10 human testers; run playtest-metrics against DB for full counters.",
      },
      null,
      2,
    ),
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
