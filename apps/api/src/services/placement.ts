import type Database from "better-sqlite3";
import {
  buildingDoorOutside,
  placementLegal,
  type PlacementLike,
} from "@iso/shared";
import { tryCharge } from "../credits.js";
import { id } from "../ids.js";

export function placeGalleryDesign(
  db: Database.Database,
  opts: {
    userId: string;
    plotId: string;
    presetId: string;
    galleryImageId: string;
    gx: number;
    gy: number;
    w: number;
    d: number;
    h: number;
    space: "plot" | "interior";
    buildingPlacementId?: string;
    collectible?: boolean;
    editionSize?: number;
  },
): { designId: string; placementId: string } {
  const plot = db.prepare("SELECT * FROM plots WHERE id = ?").get(opts.plotId) as
    | Record<string, unknown>
    | undefined;
  if (!plot) throw Object.assign(new Error("plot_not_found"), { statusCode: 404 });
  if (plot.owner_id !== opts.userId) {
    throw Object.assign(new Error("forbidden"), { statusCode: 403 });
  }

  const preset = db.prepare("SELECT * FROM presets WHERE id = ?").get(opts.presetId) as Record<
    string,
    unknown
  >;
  if (!preset) throw Object.assign(new Error("preset_not_found"), { statusCode: 404 });

  const gal = db
    .prepare("SELECT * FROM preset_gallery WHERE id = ? AND preset_id = ?")
    .get(opts.galleryImageId, opts.presetId) as
    | { image_hash: string; label: string; gallery_kind: string }
    | undefined;
  if (!gal) throw Object.assign(new Error("gallery_not_found"), { statusCode: 404 });

  /** Pair exterior gallery art with "{label} interior" when placing a building. */
  let interiorImageHash: string | null = null;
  if (preset.kind === "building" && gal.gallery_kind === "exterior") {
    const paired = db
      .prepare(
        `SELECT image_hash FROM preset_gallery
         WHERE preset_id = ? AND gallery_kind = 'interior' AND label = ?`,
      )
      .get(opts.presetId, `${gal.label} interior`) as { image_hash: string } | undefined;
    interiorImageHash = paired?.image_hash ?? null;
  }

  const footprint: PlacementLike = {
    gx: opts.gx,
    gy: opts.gy,
    w: opts.w,
    d: opts.d,
    h: opts.h,
    blocksMovement: Boolean(preset.blocks_movement),
    isBuilding: preset.kind === "building",
  };
  if (footprint.isBuilding) footprint.doorOutside = buildingDoorOutside(footprint);

  if (opts.space === "plot") {
    const existing = loadPlacements(db, opts.plotId, "plot");
    const check = placementLegal(
      footprint,
      existing,
      { width: plot.width as number, depth: plot.depth as number },
      { gx: plot.entrance_gx as number, gy: plot.entrance_gy as number },
    );
    if (!check.ok) {
      throw Object.assign(new Error(check.reason || "illegal_placement"), { statusCode: 400 });
    }
  } else {
    if (!opts.buildingPlacementId) {
      throw Object.assign(new Error("building_required"), { statusCode: 400 });
    }
    const existing = loadPlacements(db, opts.plotId, "interior", opts.buildingPlacementId);
    const interiorW = (preset.interior_w as number) || 8;
    const interiorD = (preset.interior_d as number) || 8;
    // For interior furniture use object presets' footprints against interior grid
    const buildingPreset = db
      .prepare(
        `SELECT pr.interior_w, pr.interior_d FROM placements bp
         JOIN designs d ON d.id = bp.design_id
         JOIN presets pr ON pr.id = d.preset_id WHERE bp.id = ?`,
      )
      .get(opts.buildingPlacementId) as { interior_w: number; interior_d: number };
    const grid = {
      width: buildingPreset?.interior_w || interiorW,
      depth: buildingPreset?.interior_d || interiorD,
    };
    const entry = { gx: Math.floor(grid.width / 2), gy: 0 };
    const check = placementLegal(footprint, existing, grid, entry);
    if (!check.ok) {
      throw Object.assign(new Error(check.reason || "illegal_placement"), { statusCode: 400 });
    }
  }

  const collectible =
    Boolean(opts.collectible) && Boolean(preset.can_be_collectible);
  const editionSize = collectible ? Math.min(10, Math.max(1, opts.editionSize ?? 1)) : null;

  if (collectible && editionSize && editionSize > 1) {
    const tempId = id("des");
    if (!tryCharge(db, opts.userId, editionSize - 1, "edition_fee", tempId)) {
      throw Object.assign(new Error("insufficient_credits"), { statusCode: 402 });
    }
  }

  const designId = id("des");
  const placementId = id("plc");

  const tx = db.transaction(() => {
    db.prepare(
      `INSERT INTO designs (id, creator_id, preset_id, w, d, h, image_hash, interior_image_hash, collectible, edition_size, source, prompt_text)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'gallery', NULL)`,
    ).run(
      designId,
      opts.userId,
      opts.presetId,
      opts.w,
      opts.d,
      opts.h,
      gal.image_hash,
      interiorImageHash,
      collectible ? 1 : 0,
      editionSize,
    );

    db.prepare(
      `INSERT INTO placements (id, design_id, plot_id, space, building_placement_id, gx, gy)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      placementId,
      designId,
      opts.plotId,
      opts.space,
      opts.buildingPlacementId ?? null,
      opts.gx,
      opts.gy,
    );

    if (collectible && editionSize) {
      const insertCopy = db.prepare(
        `INSERT INTO copies (id, design_id, serial) VALUES (?, ?, ?)`,
      );
      for (let s = 1; s <= editionSize; s++) insertCopy.run(id("cpy"), designId, s);
    }
  });
  tx();

  return { designId, placementId };
}

export function removePlacement(db: Database.Database, placementId: string, userId: string): void {
  const row = db
    .prepare(
      `SELECT p.*, pl.owner_id FROM placements p JOIN plots pl ON pl.id = p.plot_id WHERE p.id = ?`,
    )
    .get(placementId) as Record<string, unknown> | undefined;
  if (!row) throw Object.assign(new Error("not_found"), { statusCode: 404 });
  if (row.owner_id !== userId) throw Object.assign(new Error("forbidden"), { statusCode: 403 });

  const tx = db.transaction(() => {
    // Cascade interior placements if this is a building
    const interiors = db
      .prepare(`SELECT id, design_id FROM placements WHERE building_placement_id = ?`)
      .all(placementId) as Array<{ id: string; design_id: string }>;
    for (const inner of interiors) {
      cancelUncollected(db, inner.design_id);
      db.prepare(`DELETE FROM placements WHERE id = ?`).run(inner.id);
    }
    cancelUncollected(db, row.design_id as string);
    db.prepare(`DELETE FROM placements WHERE id = ?`).run(placementId);
  });
  tx();
}

function cancelUncollected(db: Database.Database, designId: string): void {
  const copies = db
    .prepare(`SELECT id FROM copies WHERE design_id = ? AND owner_id IS NULL AND cancelled = 0`)
    .all(designId) as Array<{ id: string }>;
  for (const c of copies) {
    db.prepare(`UPDATE copies SET cancelled = 1 WHERE id = ?`).run(c.id);
    db.prepare(
      `INSERT INTO transfers (id, copy_id, from_user_id, to_user_id, reason) VALUES (?, ?, NULL, NULL, 'cancel')`,
    ).run(id("tr"), c.id);
  }
}

function loadPlacements(
  db: Database.Database,
  plotId: string,
  space: "plot" | "interior",
  buildingPlacementId?: string,
): PlacementLike[] {
  const rows = (
    space === "plot"
      ? db
          .prepare(
            `SELECT p.gx, p.gy, d.w, d.d, d.h, pr.blocks_movement, pr.kind
             FROM placements p
             JOIN designs d ON d.id = p.design_id
             JOIN presets pr ON pr.id = d.preset_id
             WHERE p.plot_id = ? AND p.space = 'plot'`,
          )
          .all(plotId)
      : db
          .prepare(
            `SELECT p.gx, p.gy, d.w, d.d, d.h, pr.blocks_movement, pr.kind
             FROM placements p
             JOIN designs d ON d.id = p.design_id
             JOIN presets pr ON pr.id = d.preset_id
             WHERE p.plot_id = ? AND p.space = 'interior' AND p.building_placement_id = ?`,
          )
          .all(plotId, buildingPlacementId)
  ) as Array<{
    gx: number;
    gy: number;
    w: number;
    d: number;
    h: number;
    blocks_movement: number;
    kind: string;
  }>;

  return rows.map((r) => {
    const pl: PlacementLike = {
      gx: r.gx,
      gy: r.gy,
      w: r.w,
      d: r.d,
      h: r.h,
      blocksMovement: Boolean(r.blocks_movement),
      isBuilding: r.kind === "building",
    };
    if (pl.isBuilding) pl.doorOutside = buildingDoorOutside(pl);
    return pl;
  });
}
