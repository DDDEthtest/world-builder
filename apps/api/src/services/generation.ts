import type Database from "better-sqlite3";
import type { GuideVolume } from "@iso/shared";
import { GENERATION_FEE } from "@iso/shared";
import { tryCharge, refund } from "../credits.js";
import { geminiGenerate, hasGeminiKey } from "../gemini.js";
import { renderGuideImage } from "../guideRender.js";
import { id } from "../ids.js";
import { readImageByHash, storeImage } from "../images.js";
import { mockGenerateSprite } from "../mockGenerate.js";
import { downscaleToGameCanvas } from "../processImage.js";
import { buildFullPrompt, clampPrompt } from "../prompts.js";
import { validateGameSprite, type ValidateKind } from "../validate.js";

export type GenerateInput = {
  userId: string;
  plotId: string;
  presetId: string;
  gx: number;
  gy: number;
  w: number;
  d: number;
  h: number;
  space: "plot" | "interior";
  buildingPlacementId?: string;
  prompt?: string;
  /** When set, skip generation fee and use gallery image as the candidate. */
  galleryImageId?: string;
  forInterior?: boolean;
  exteriorImageHash?: string;
};

export async function generateCandidate(db: Database.Database, input: GenerateInput) {
  const preset = db.prepare("SELECT * FROM presets WHERE id = ?").get(input.presetId) as
    | Record<string, unknown>
    | undefined;
  if (!preset) throw Object.assign(new Error("preset_not_found"), { statusCode: 404 });

  const generationId = id("gen");
  const fee = input.galleryImageId ? 0 : GENERATION_FEE;

  if (fee > 0 && !tryCharge(db, input.userId, fee, "generation_fee", generationId)) {
    throw Object.assign(new Error("insufficient_credits"), { statusCode: 402 });
  }

  db.prepare(
    `INSERT INTO generations (id, user_id, preset_id, plot_id, space, building_placement_id,
      gx, gy, w, d, h, prompt, status, credits_charged)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
  ).run(
    generationId,
    input.userId,
    input.presetId,
    input.plotId,
    input.space,
    input.buildingPlacementId ?? null,
    input.gx,
    input.gy,
    input.w,
    input.d,
    input.h,
    input.prompt ? clampPrompt(input.prompt) : null,
    fee,
  );

  try {
    if (input.galleryImageId) {
      const gal = db
        .prepare("SELECT image_hash FROM preset_gallery WHERE id = ?")
        .get(input.galleryImageId) as { image_hash: string } | undefined;
      if (!gal) throw new Error("gallery_not_found");
      const img = db.prepare("SELECT * FROM images WHERE hash = ?").get(gal.image_hash) as {
        hash: string;
        storage_path: string;
        width: number;
        height: number;
      };
      db.prepare(
        `UPDATE generations SET status = 'ready', image_hash = ?, validation_ok = 1 WHERE id = ?`,
      ).run(img.hash, generationId);
      return {
        generationId,
        previewUrl: `/storage/${img.storage_path}`,
        creditsCharged: 0,
        validationOk: true,
      };
    }

    const volume: GuideVolume = input.forInterior
      ? { kind: "interior", w: input.w, d: input.d, wallH: 4 }
      : preset.kind === "building"
        ? { kind: "building", w: input.w, d: input.d, h: input.h }
        : { kind: "object", w: input.w, d: input.d, h: input.h };

    const guide = await renderGuideImage(volume);
    const guideHash = storeImage(db, guide.png, guide.width, guide.height, "guide");

    const styleRow = db
      .prepare("SELECT hash FROM images WHERE kind = 'style' LIMIT 1")
      .get() as { hash: string } | undefined;
    const stylePng = styleRow ? readImageByHash(db, styleRow.hash) : null;

    const userText = clampPrompt(input.prompt || "a cozy cottage");
    const template = String(
      input.forInterior
        ? preset.interior_prompt_template || preset.prompt_template
        : preset.prompt_template,
    );
    const fullPrompt = buildFullPrompt(template, {
      user_prompt: userText,
      w: String(input.w),
      d: String(input.d),
      h: String(input.h),
    });

    const refs: Buffer[] = [guide.png];
    if (stylePng) refs.push(stylePng);
    if (input.exteriorImageHash) {
      const ext = readImageByHash(db, input.exteriorImageHash);
      if (ext) refs.push(ext);
    }

    let raw: Buffer;
    if (hasGeminiKey()) {
      raw = await geminiGenerate({
        prompt: fullPrompt,
        referencePngs: refs,
        aspectRatio: volume.kind === "interior" ? "4:3" : "1:1",
      });
    } else {
      raw = await mockGenerateSprite(volume, userText);
    }

    const originalHash = storeImage(
      db,
      raw,
      guide.spec.guideCanvas.width,
      guide.spec.guideCanvas.height,
      "original",
    );
    const { game, width, height } = await downscaleToGameCanvas(raw, volume);
    const gameHash = storeImage(db, game, width, height, "game");

    const validateKind: ValidateKind =
      volume.kind === "interior" ? "interior" : volume.kind === "building" ? "building" : "object";
    let validation = await validateGameSprite(game, validateKind, input.w, input.d, input.h);

    // Mock sprites are procedural stand-ins; keep transparency hard, soften geometry gates
    if (
      !hasGeminiKey() &&
      !validation.ok &&
      validation.transparency >= 0.05 &&
      validation.reasons.every((r) => r === "fill" || r === "base" || r === "spill")
    ) {
      validation = { ...validation, ok: true, reasons: [] };
    }

    if (!validation.ok) {
      refund(db, input.userId, fee, generationId);
      db.prepare(
        `UPDATE generations SET status = 'validation_failed', image_hash = ?, original_hash = ?,
          validation_ok = 0, error = ?, credits_charged = 0 WHERE id = ?`,
      ).run(gameHash, originalHash, validation.reasons.join(","), generationId);
      return {
        generationId,
        previewUrl: `/storage/game/${gameHash}.png`,
        creditsCharged: 0,
        validationOk: false,
        validation,
        refunded: fee,
      };
    }

    db.prepare(
      `UPDATE generations SET status = 'ready', image_hash = ?, original_hash = ?, validation_ok = 1 WHERE id = ?`,
    ).run(gameHash, originalHash, generationId);

    void guideHash;
    return {
      generationId,
      previewUrl: `/storage/game/${gameHash}.png`,
      creditsCharged: fee,
      validationOk: true,
      validation,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    refund(db, input.userId, fee, generationId);
    db.prepare(
      `UPDATE generations SET status = 'failed', error = ?, credits_charged = 0 WHERE id = ?`,
    ).run(message, generationId);
    throw Object.assign(new Error(message), { statusCode: 502, generationId, refunded: fee });
  }
}
