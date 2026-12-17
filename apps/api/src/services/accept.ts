import type Database from "better-sqlite3";
import {
  EDITION_FEE_PER_EXTRA,
  MAX_EDITION,
  buildingDoorOutside,
  placementLegal,
  type PlacementLike,
} from "@iso/shared";
import { tryCharge } from "../credits.js";
import { id } from "../ids.js";

export function acceptGeneration(
  db: Database.Database,
  generationId: string,
  userId: string,
  opts?: { collectible?: boolean; editionSize?: number },
): { designId: string; placementId: string } {
  const gen = db.prepare("SELECT * FROM generations WHERE id = ?").get(generationId) as
    | Record<string, unknown>
    | undefined;
  if (!gen) throw Object.assign(new Error("generation_not_found"), { statusCode: 404 });
  if (gen.user_id !== userId) throw Object.assign(new Error("forbidden"), { statusCode: 403 });
  if (gen.status !== "ready" || !gen.image_hash) {
    throw Object.assign(new Error("generation_not_ready"), { statusCode: 400 });
  }
  if (gen.accepted) throw Object.assign(new Error("already_accepted"), { statusCode: 400 });

  const preset = db.prepare("SELECT * FROM presets WHERE id = ?").get(gen.preset_id as string) as Record<
    string,
    unknown
  >;

  const collectible = Boolean(opts?.collectible) && Boolean(preset.can_be_collectible);
  const editionSize = collectible ? Math.min(MAX_EDITION, Math.max(1, opts?.editionSize ?? 1)) : null;

  if (collectible && editionSize && editionSize > 1) {
    const fee = (editionSize - 1) * EDITION_FEE_PER_EXTRA;
    const designIdTemp = id("des");
    if (!tryCharge(db, userId, fee, "edition_fee", designIdTemp)) {
      throw Object.assign(new Error("insufficient_credits"), { statusCode: 402 });
    }
  }

  const designId = id("des");
  const placementId = id("plc");

  const footprint: PlacementLike = {
    gx: gen.gx as number,
    gy: gen.gy as number,
    w: gen.w as number,
    d: gen.d as number,
    h: gen.h as number,
    blocksMovement: Boolean(preset.blocks_movement),
    isBuilding: preset.kind === "building",
  };

  // Load existing placements in same space for legality
  const plot = db.prepare("SELECT * FROM plots WHERE id = ?").get(gen.plot_id as string) as {
    width: number;
    depth: number;
    entrance_gx: number;
    entrance_gy: number;
  };

  if (gen.space === "plot") {
    const existing = loadPlotPlacements(db, gen.plot_id as string);
    const check = placementLegal(
      footprint,
      existing,
      { width: plot.width, depth: plot.depth },
      { gx: plot.entrance_gx, gy: plot.entrance_gy },
    );
    if (!check.ok) {
      throw Object.assign(new Error(check.reason || "illegal_placement"), { statusCode: 400 });
    }
  }

  const source = gen.prompt ? "prompt" : "gallery";

  const tx = db.transaction(() => {
    db.prepare(
      `INSERT INTO designs (id, creator_id, preset_id, w, d, h, image_hash, collectible, edition_size, source, prompt_text)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      designId,
      userId,
      gen.preset_id,
      gen.w,
      gen.d,
      gen.h,
      gen.image_hash,
      collectible ? 1 : 0,
      editionSize,
      source,
      gen.prompt,
    );

    db.prepare(
      `INSERT INTO placements (id, design_id, plot_id, space, building_placement_id, gx, gy)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      placementId,
      designId,
      gen.plot_id,
      gen.space,
      gen.building_placement_id ?? null,
      gen.gx,
      gen.gy,
    );

    if (collectible && editionSize) {
      const insertCopy = db.prepare(
        `INSERT INTO copies (id, design_id, serial, owner_id, collected_at) VALUES (?, ?, ?, NULL, NULL)`,
      );
      for (let s = 1; s <= editionSize; s++) {
        insertCopy.run(id("cpy"), designId, s);
      }
    }

    db.prepare(`UPDATE generations SET accepted = 1, status = 'accepted' WHERE id = ?`).run(generationId);
  });
  tx();

  return { designId, placementId };
}

export function attachInteriorImage(
  db: Database.Database,
  designId: string,
  userId: string,
  interiorHash: string,
): void {
  const design = db.prepare("SELECT * FROM designs WHERE id = ?").get(designId) as
    | Record<string, unknown>
    | undefined;
  if (!design) throw Object.assign(new Error("design_not_found"), { statusCode: 404 });
  if (design.creator_id !== userId) throw Object.assign(new Error("forbidden"), { statusCode: 403 });
  // Designs are immutable except we allow setting interior_image_hash once (null → value)
  if (design.interior_image_hash) {
    throw Object.assign(new Error("interior_already_set"), { statusCode: 400 });
  }
  db.prepare(`UPDATE designs SET interior_image_hash = ? WHERE id = ? AND interior_image_hash IS NULL`).run(
    interiorHash,
    designId,
  );
}

function loadPlotPlacements(db: Database.Database, plotId: string): PlacementLike[] {
  const rows = db
    .prepare(
      `SELECT p.gx, p.gy, d.w, d.d, d.h, pr.blocks_movement, pr.kind
       FROM placements p
       JOIN designs d ON d.id = p.design_id
       JOIN presets pr ON pr.id = d.preset_id
       WHERE p.plot_id = ? AND p.space = 'plot'`,
    )
    .all(plotId) as Array<{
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
