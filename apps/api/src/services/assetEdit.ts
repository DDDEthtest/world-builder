import type Database from "better-sqlite3";
import sharp from "sharp";
import { GENERATION_FEE, PROMPT_MAX_CHARS } from "@iso/shared";
import { tryCharge, refund } from "../credits.js";
import { geminiGenerate, hasGeminiKey } from "../gemini.js";
import { id } from "../ids.js";
import { readImageByHash, storeImage } from "../images.js";
import { processBuildingExterior, processBuildingInterior } from "../galleryProcess.js";

export type AssetEditSlot = "outside" | "inside";

function clampEditPrompt(user: string): string {
  return user.trim().slice(0, PROMPT_MAX_CHARS);
}

/** Soft mock edit when GEMINI_API_KEY is absent — tint opaque pixels only (keep alpha). */
async function mockEditSprite(source: Buffer, prompt: string): Promise<Buffer> {
  const shift = (Math.abs([...prompt].reduce((a, c) => a + c.charCodeAt(0), 0)) % 40) + 10;
  const { data, info } = await sharp(source).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3]!;
    if (a < 16) continue;
    data[i] = Math.min(255, data[i]! + shift);
    data[i + 1] = Math.max(0, data[i + 1]! - Math.floor(shift / 3));
    data[i + 2] = Math.min(255, data[i + 2]! + Math.floor(shift / 2));
  }
  return sharp(data, {
    raw: { width: info.width, height: info.height, channels: 4 },
  })
    .png()
    .toBuffer();
}

async function fitEditedToSlot(edited: Buffer, slot: AssetEditSlot): Promise<{ game: Buffer; width: number; height: number }> {
  if (slot === "outside") {
    const game = await processBuildingExterior(edited, { padFraction: 0.4, fitMode: "center-footprint" });
    return { game, width: 640, height: 640 };
  }
  const game = await processBuildingInterior(edited, { padFraction: 0.1 });
  return { game, width: 512, height: 384 };
}

function slotFromGalleryKind(kind: string): AssetEditSlot {
  return kind === "interior" ? "inside" : "outside";
}

export async function editGalleryAsset(
  db: Database.Database,
  input: {
    userId: string;
    galleryImageId: string;
    prompt: string;
    /** Optional: edit from a prior preview hash instead of the gallery original. */
    sourceHash?: string;
  },
): Promise<{
  editId: string;
  previewHash: string;
  previewUrl: string;
  sourceHash: string;
  previousGalleryHash: string;
  slot: AssetEditSlot;
  creditsCharged: number;
}> {
  const gal = db.prepare("SELECT * FROM preset_gallery WHERE id = ?").get(input.galleryImageId) as
    | { id: string; image_hash: string; gallery_kind: string; label: string; preset_id: string }
    | undefined;
  if (!gal) throw Object.assign(new Error("gallery_not_found"), { statusCode: 404 });
  if (gal.gallery_kind === "object") {
    throw Object.assign(new Error("building_slots_only"), { statusCode: 400 });
  }

  const slot = slotFromGalleryKind(gal.gallery_kind);
  const sourceHash = input.sourceHash || gal.image_hash;
  const source = readImageByHash(db, sourceHash);
  if (!source) throw Object.assign(new Error("source_image_missing"), { statusCode: 404 });

  const prompt = clampEditPrompt(input.prompt);
  if (!prompt) throw Object.assign(new Error("prompt_required"), { statusCode: 400 });

  const editId = id("edt");
  const fee = GENERATION_FEE;
  if (!tryCharge(db, input.userId, fee, "generation_fee", editId)) {
    throw Object.assign(new Error("insufficient_credits"), { statusCode: 402 });
  }

  try {
    const editPrompt = `Edit this isometric game sprite in place. Keep the same camera, silhouette, and transparent background. ${prompt}`;
    let raw: Buffer;
    if (hasGeminiKey()) {
      raw = await geminiGenerate({
        prompt: editPrompt,
        referencePngs: [source],
        aspectRatio: slot === "inside" ? "4:3" : "1:1",
        transparentBackground: true,
        preserveFraming: true,
      });
    } else {
      raw = await mockEditSprite(source, prompt);
    }

    const { game, width, height } = await fitEditedToSlot(raw, slot);
    const previewHash = storeImage(db, game, width, height, "game");

    return {
      editId,
      previewHash,
      previewUrl: `/storage/game/${previewHash}.png`,
      sourceHash,
      previousGalleryHash: gal.image_hash,
      slot,
      creditsCharged: fee,
    };
  } catch (err) {
    refund(db, input.userId, fee, editId);
    throw err;
  }
}

export function applyGalleryEdit(
  db: Database.Database,
  input: {
    userId: string;
    galleryImageId: string;
    previewHash: string;
  },
): {
  galleryImageId: string;
  imageHash: string;
  url: string;
  previousHash: string;
  designsUpdated: number;
} {
  const user = db.prepare("SELECT id FROM users WHERE id = ?").get(input.userId);
  if (!user) throw Object.assign(new Error("user_not_found"), { statusCode: 404 });

  const gal = db.prepare("SELECT * FROM preset_gallery WHERE id = ?").get(input.galleryImageId) as
    | { id: string; image_hash: string; gallery_kind: string; label: string; preset_id: string }
    | undefined;
  if (!gal) throw Object.assign(new Error("gallery_not_found"), { statusCode: 404 });

  const preview = db.prepare("SELECT hash, kind FROM images WHERE hash = ?").get(input.previewHash) as
    | { hash: string; kind: string }
    | undefined;
  if (!preview) throw Object.assign(new Error("preview_not_found"), { statusCode: 404 });

  const previousHash = gal.image_hash;
  if (previousHash === input.previewHash) {
    return {
      galleryImageId: gal.id,
      imageHash: previousHash,
      url: `/storage/game/${previousHash}.png`,
      previousHash,
      designsUpdated: 0,
    };
  }

  let designsUpdated = 0;
  const tx = db.transaction(() => {
    db.prepare(`UPDATE preset_gallery SET image_hash = ? WHERE id = ?`).run(input.previewHash, gal.id);

    if (gal.gallery_kind === "exterior") {
      const r = db
        .prepare(`UPDATE designs SET image_hash = ? WHERE image_hash = ? AND preset_id = ?`)
        .run(input.previewHash, previousHash, gal.preset_id);
      designsUpdated = r.changes;
    } else if (gal.gallery_kind === "interior") {
      const r = db
        .prepare(`UPDATE designs SET interior_image_hash = ? WHERE interior_image_hash = ? AND preset_id = ?`)
        .run(input.previewHash, previousHash, gal.preset_id);
      designsUpdated = r.changes;
    }
  });
  tx();

  return {
    galleryImageId: gal.id,
    imageHash: input.previewHash,
    url: `/storage/game/${input.previewHash}.png`,
    previousHash,
    designsUpdated,
  };
}
