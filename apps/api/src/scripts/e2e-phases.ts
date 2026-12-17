/**
 * End-to-end API walkthrough covering Phase 1–4 success paths.
 */
const API = process.env.API_URL || "http://localhost:8787";

async function json(res: Response) {
  const text = await res.text();
  if (!res.ok) throw new Error(`${res.status} ${text}`);
  return JSON.parse(text);
}

async function main() {
  const owner = await json(
    await fetch(`${API}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "owner-e2e@example.com", displayName: "Owner" }),
    }),
  );
  const visitor = await json(
    await fetch(`${API}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "visitor-e2e@example.com", displayName: "Visitor" }),
    }),
  );

  const { presets, gallery } = await json(await fetch(`${API}/presets`));
  const buildingGal = gallery.find((g: { preset_id: string; gallery_kind: string }) => g.preset_id === "preset_building" && g.gallery_kind === "exterior");
  const solidGal = gallery.find((g: { preset_id: string }) => g.preset_id === "preset_solid");
  const smallGal = gallery.find((g: { preset_id: string }) => g.preset_id === "preset_small");
  void presets;

  // Phase 1: gallery place building + object
  const building = await json(
    await fetch(`${API}/placements/gallery`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: owner.userId,
        plotId: owner.plotId,
        presetId: "preset_building",
        galleryImageId: buildingGal.id,
        gx: 5,
        gy: 5,
        w: 10,
        d: 10,
        h: 10,
        space: "plot",
      }),
    }),
  );

  const tree = await json(
    await fetch(`${API}/placements/gallery`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: owner.userId,
        plotId: owner.plotId,
        presetId: "preset_solid",
        galleryImageId: solidGal.id,
        gx: 20,
        gy: 8,
        w: 1,
        d: 1,
        h: 1,
        space: "plot",
      }),
    }),
  );

  const plot1 = await json(await fetch(`${API}/plots/${owner.plotId}`));
  console.log("phase1", { placements: plot1.placements.length, building: building.placementId, tree: tree.placementId });

  // Phase 2: generate + accept object
  const gen = await json(
    await fetch(`${API}/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: owner.userId,
        plotId: owner.plotId,
        presetId: "preset_small",
        gx: 22,
        gy: 8,
        w: 1,
        d: 1,
        h: 1,
        space: "plot",
        prompt: "a small wooden treasure chest with brass fittings",
      }),
    }),
  );
  const accepted = await json(
    await fetch(`${API}/generate/accept`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: owner.userId,
        generationId: gen.generationId,
        collectible: true,
        editionSize: 3,
      }),
    }),
  );
  console.log("phase2", { validationOk: gen.validationOk, designId: accepted.designId, creditsCharged: gen.creditsCharged });

  // Phase 3: furnish interior + stock collectible indoors
  const flower = await json(
    await fetch(`${API}/placements/gallery`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: owner.userId,
        plotId: owner.plotId,
        presetId: "preset_small",
        galleryImageId: smallGal.id,
        gx: 2,
        gy: 2,
        w: 1,
        d: 1,
        h: 1,
        space: "interior",
        buildingPlacementId: building.placementId,
        collectible: true,
        editionSize: 5,
      }),
    }),
  );
  const invOwner = await json(await fetch(`${API}/inventory/${owner.userId}`));
  console.log("phase3", { interiorPlacement: flower.placementId, inventoryBefore: invOwner.items.length });

  // Phase 4: visit by slug + collect
  const visited = await json(await fetch(`${API}/plots/by-slug/${owner.shareSlug}`));
  const collectible = visited.placements.find((p: { collectible: number; space: string }) => p.collectible && p.space === "plot");
  const claim = await json(
    await fetch(`${API}/collect`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: visitor.userId,
        designId: collectible.design_id,
        plotId: owner.plotId,
        avatarGx: collectible.gx,
        avatarGy: collectible.gy,
      }),
    }),
  );
  const inv = await json(await fetch(`${API}/inventory/${visitor.userId}`));
  console.log("phase4", {
    shareSlug: owner.shareSlug,
    serial: claim.serial,
    visitorInventory: inv.items.length,
  });

  console.log(JSON.stringify({ ok: true, phases: [1, 2, 3, 4] }));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
