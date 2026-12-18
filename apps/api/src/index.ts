import cors from "@fastify/cors";
import fastifyStatic from "@fastify/static";
import Fastify from "fastify";
import fs from "node:fs";
import path from "node:path";
import { creditBalance } from "./credits.js";
import { DATA_DIR, STORAGE_DIR, getDb } from "./db.js";
import { acceptGeneration, attachInteriorImage } from "./services/accept.js";
import { claimCopy } from "./services/claim.js";
import { generateCandidate } from "./services/generation.js";
import {
  buildAuthorizeUrl,
  codeChallengeS256,
  consumeAuthHandoff,
  createCodeVerifier,
  createOAuthState,
  exchangeCode,
  googleConfigured,
  mintAuthHandoff,
  parseOAuthState,
  readGoogleConfig,
  verifyIdToken,
  webRedirect,
} from "./services/googleAuth.js";
import { applyGalleryEdit, editGalleryAsset } from "./services/assetEdit.js";
import { placeGalleryDesign, removePlacement } from "./services/placement.js";
import { ensurePilotUser, upsertUser } from "./services/users.js";

const PORT = Number(process.env.PORT || 8787);

async function main() {
  fs.mkdirSync(STORAGE_DIR, { recursive: true });
  const db = getDb();
  const app = Fastify({ logger: true });

  await app.register(cors, { origin: true });
  await app.register(fastifyStatic, {
    root: STORAGE_DIR,
    prefix: "/storage/",
    decorateReply: false,
  });

  app.get("/health", async () => ({ ok: true, dataDir: DATA_DIR }));

  app.get("/metrics/playtest", async () => {
    const users = db.prepare(`SELECT COUNT(*) AS n FROM users`).get() as { n: number };
    const designs = db.prepare(`SELECT COUNT(*) AS n FROM designs`).get() as { n: number };
    const generations = db.prepare(`SELECT COUNT(*) AS n FROM generations`).get() as { n: number };
    const accepted = db.prepare(`SELECT COUNT(*) AS n FROM generations WHERE accepted = 1`).get() as {
      n: number;
    };
    const builders = db.prepare(`SELECT COUNT(DISTINCT creator_id) AS n FROM designs`).get() as {
      n: number;
    };
    const multiBuilders = db
      .prepare(
        `SELECT COUNT(*) AS n FROM (
           SELECT creator_id FROM designs GROUP BY creator_id HAVING COUNT(*) > 1
         )`,
      )
      .get() as { n: number };
    const collected = db
      .prepare(`SELECT COUNT(*) AS n FROM copies WHERE owner_id IS NOT NULL AND cancelled = 0`)
      .get() as { n: number };
    const editions = db.prepare(`SELECT COUNT(*) AS n FROM designs WHERE collectible = 1`).get() as {
      n: number;
    };
    const editionsWithCollect = db
      .prepare(
        `SELECT COUNT(DISTINCT design_id) AS n FROM copies WHERE owner_id IS NOT NULL AND cancelled = 0`,
      )
      .get() as { n: number };
    const visitors = db
      .prepare(`SELECT COUNT(DISTINCT to_user_id) AS n FROM transfers WHERE reason = 'collect'`)
      .get() as { n: number };
    return {
      testers: users.n,
      elementsCreated: designs.n,
      builders: builders.n,
      buildersMoreThanOnce: multiBuilders.n,
      generationAttempts: generations.n,
      acceptedElements: accepted.n,
      attemptsPerAccepted: accepted.n ? generations.n / accepted.n : null,
      collectors: visitors.n,
      editions: editions.n,
      editionsWithAtLeastOneCollect: editionsWithCollect.n,
      copiesCollected: collected.n,
    };
  });

  app.get("/auth/google/status", async () => ({ configured: googleConfigured() }));

  app.get<{ Querystring: { plot?: string } }>("/auth/google/start", async (req, reply) => {
    const cfg = readGoogleConfig();
    if (!cfg) {
      return reply.code(503).send({ error: "google_not_configured" });
    }
    const visitPlot = req.query.plot ? String(req.query.plot) : null;
    const pureVerifier = createCodeVerifier();
    const state = createOAuthState(
      cfg.sessionSecret,
      JSON.stringify({ cv: pureVerifier, plot: visitPlot }),
    );
    const challenge = await codeChallengeS256(pureVerifier);
    return reply.redirect(buildAuthorizeUrl(cfg, state, challenge));
  });

  app.get<{
    Querystring: { code?: string; state?: string; error?: string };
  }>("/auth/google/callback", async (req, reply) => {
    const cfg = readGoogleConfig();
    if (!cfg) {
      return reply.redirect(
        webRedirect("http://localhost:5173", { authError: "google_not_configured" }),
      );
    }

    if (req.query.error) {
      return reply.redirect(
        webRedirect(cfg.webOrigin, { authError: String(req.query.error) }),
      );
    }

    const code = req.query.code ? String(req.query.code) : "";
    const state = req.query.state ? String(req.query.state) : "";
    const parsed = parseOAuthState(state, cfg.sessionSecret);
    if (!code || !parsed) {
      return reply.redirect(webRedirect(cfg.webOrigin, { authError: "invalid_state" }));
    }

    let codeVerifier = parsed.codeVerifier;
    let visitPlot: string | null = null;
    try {
      const nested = JSON.parse(parsed.codeVerifier) as { cv?: string; plot?: string | null };
      if (nested.cv) {
        codeVerifier = nested.cv;
        visitPlot = nested.plot || null;
      }
    } catch {
      /* plain verifier */
    }

    try {
      const { id_token } = await exchangeCode(cfg, code, codeVerifier);
      const claims = await verifyIdToken(id_token, cfg.clientId);
      const session = ensurePilotUser(db, {
        email: claims.email,
        displayName: claims.name,
        googleSub: claims.sub,
      });
      const authToken = mintAuthHandoff(cfg.sessionSecret, session);
      return reply.redirect(webRedirect(cfg.webOrigin, { authToken, visitPlot }));
    } catch (e) {
      const err = e as { message?: string };
      app.log.error(e);
      const codeName =
        err.message === "email_not_verified"
          ? "email_not_verified"
          : err.message === "Email already used"
            ? "email_conflict"
            : "google_auth_failed";
      return reply.redirect(webRedirect(cfg.webOrigin, { authError: codeName, visitPlot }));
    }
  });

  app.post<{ Body: { token?: string } }>("/auth/exchange", async (req, reply) => {
    const cfg = readGoogleConfig();
    const secret =
      cfg?.sessionSecret ||
      process.env.SESSION_SECRET?.trim() ||
      "";
    if (!secret) {
      return reply.code(503).send({ error: "auth_handoff_unavailable" });
    }
    const token = String(req.body?.token || "");
    const session = consumeAuthHandoff(token, secret);
    if (!session) {
      return reply.code(401).send({ error: "invalid_or_expired_token" });
    }
    return session;
  });

  app.post<{ Body: { email: string; displayName?: string } }>("/auth/login", async (req, reply) => {
    const email = String(req.body?.email || "").trim();
    if (!email.includes("@")) {
      return reply.code(400).send({ error: "email required" });
    }
    return upsertUser(db, email, req.body?.displayName);
  });

  app.get<{ Params: { userId: string } }>("/users/:userId/credits", async (req) => {
    return { credits: creditBalance(db, req.params.userId) };
  });

  app.get("/presets", async () => {
    const presets = db.prepare("SELECT * FROM presets").all();
    const gallery = db.prepare("SELECT * FROM preset_gallery").all() as Array<{
      id: string;
      preset_id: string;
      image_hash: string;
      label: string;
      gallery_kind: string;
    }>;
    return {
      presets,
      gallery: gallery.map((g) => ({
        ...g,
        url: `/storage/game/${g.image_hash}.png`,
      })),
    };
  });

  app.get<{ Params: { plotId: string } }>("/plots/:plotId", async (req, reply) => {
    const plot = db.prepare("SELECT * FROM plots WHERE id = ?").get(req.params.plotId);
    if (!plot) return reply.code(404).send({ error: "not_found" });
    return { plot, ...loadPlotState(db, req.params.plotId) };
  });

  app.get<{ Params: { slug: string } }>("/plots/by-slug/:slug", async (req, reply) => {
    const plot = db.prepare("SELECT * FROM plots WHERE share_slug = ?").get(req.params.slug);
    if (!plot) return reply.code(404).send({ error: "not_found" });
    const p = plot as { id: string };
    return { plot, ...loadPlotState(db, p.id) };
  });

  app.post<{
    Body: {
      userId: string;
      plotId: string;
      presetId: string;
      galleryImageId: string;
      gx: number;
      gy: number;
      w: number;
      d: number;
      h: number;
      space?: "plot" | "interior";
      buildingPlacementId?: string;
      collectible?: boolean;
      editionSize?: number;
    };
  }>("/placements/gallery", async (req) => {
    try {
      const body = req.body;
      return placeGalleryDesign(db, {
        userId: body.userId,
        plotId: body.plotId,
        presetId: body.presetId,
        galleryImageId: body.galleryImageId,
        gx: body.gx,
        gy: body.gy,
        w: body.w,
        d: body.d,
        h: body.h,
        space: body.space || "plot",
        buildingPlacementId: body.buildingPlacementId,
        collectible: body.collectible,
        editionSize: body.editionSize,
      });
    } catch (e) {
      return httpErr(app, e);
    }
  });

  app.delete<{ Params: { id: string }; Querystring: { userId: string } }>(
    "/placements/:id",
    async (req) => {
      try {
        removePlacement(db, req.params.id, req.query.userId);
        return { ok: true };
      } catch (e) {
        return httpErr(app, e);
      }
    },
  );

  app.post<{
    Body: {
      userId: string;
      plotId: string;
      presetId: string;
      gx: number;
      gy: number;
      w: number;
      d: number;
      h: number;
      space?: "plot" | "interior";
      buildingPlacementId?: string;
      prompt?: string;
      galleryImageId?: string;
      forInterior?: boolean;
      exteriorImageHash?: string;
    };
  }>("/generate", async (req) => {
    try {
      return await generateCandidate(db, {
        ...req.body,
        space: req.body.space || "plot",
      });
    } catch (e) {
      return httpErr(app, e);
    }
  });

  app.post<{
    Body: {
      userId: string;
      generationId: string;
      collectible?: boolean;
      editionSize?: number;
    };
  }>("/generate/accept", async (req) => {
    try {
      return acceptGeneration(db, req.body.generationId, req.body.userId, {
        collectible: req.body.collectible,
        editionSize: req.body.editionSize,
      });
    } catch (e) {
      return httpErr(app, e);
    }
  });

  app.post<{
    Body: { userId: string; designId: string; interiorHash: string };
  }>("/designs/interior", async (req) => {
    try {
      attachInteriorImage(db, req.body.designId, req.body.userId, req.body.interiorHash);
      return { ok: true };
    } catch (e) {
      return httpErr(app, e);
    }
  });

  app.post<{
    Body: {
      userId: string;
      galleryImageId: string;
      prompt: string;
      sourceHash?: string;
    };
  }>("/assets/edit", async (req) => {
    try {
      return await editGalleryAsset(db, req.body);
    } catch (e) {
      return httpErr(app, e);
    }
  });

  app.post<{
    Body: {
      userId: string;
      galleryImageId: string;
      previewHash: string;
    };
  }>("/assets/edit/apply", async (req) => {
    try {
      return applyGalleryEdit(db, req.body);
    } catch (e) {
      return httpErr(app, e);
    }
  });

  app.post<{
    Body: {
      userId: string;
      designId: string;
      plotId: string;
      avatarGx: number;
      avatarGy: number;
    };
  }>("/collect", async (req) => {
    try {
      return claimCopy(db, {
        userId: req.body.userId,
        designId: req.body.designId,
        plotId: req.body.plotId,
        avatarCell: { gx: req.body.avatarGx, gy: req.body.avatarGy },
      });
    } catch (e) {
      return httpErr(app, e);
    }
  });

  app.get<{ Params: { userId: string } }>("/inventory/:userId", async (req) => {
    const rows = db
      .prepare(
        `SELECT c.id, c.serial, c.design_id, c.collected_at, d.edition_size, d.image_hash,
                u.display_name AS creator_name
         FROM copies c
         JOIN designs d ON d.id = c.design_id
         JOIN users u ON u.id = d.creator_id
         WHERE c.owner_id = ? AND c.cancelled = 0
         ORDER BY c.collected_at DESC`,
      )
      .all(req.params.userId);
    return {
      items: (rows as Array<Record<string, unknown>>).map((r) => ({
        ...r,
        imageUrl: `/storage/game/${r.image_hash}.png`,
      })),
    };
  });

  app.post<{ Body: { designId: string; hidden: boolean } }>("/admin/hide-design", async (req) => {
    db.prepare(
      `INSERT INTO design_flags (design_id, hidden) VALUES (?, ?)
       ON CONFLICT(design_id) DO UPDATE SET hidden = excluded.hidden`,
    ).run(req.body.designId, req.body.hidden ? 1 : 0);
    return { ok: true };
  });

  await app.listen({ port: PORT, host: "0.0.0.0" });
  console.log(`API on http://localhost:${PORT}`);
}

function loadPlotState(db: ReturnType<typeof getDb>, plotId: string) {
  const placements = db
    .prepare(
      `SELECT p.*, d.w, d.d, d.h, d.image_hash, d.interior_image_hash, d.collectible, d.edition_size,
              d.creator_id, pr.kind, pr.blocks_movement, pr.name AS preset_name, pr.has_interior,
              pr.interior_w, pr.interior_d,
              (SELECT COUNT(*) FROM copies c WHERE c.design_id = d.id AND c.owner_id IS NULL AND c.cancelled = 0) AS stock_left
       FROM placements p
       JOIN designs d ON d.id = p.design_id
       JOIN presets pr ON pr.id = d.preset_id
       LEFT JOIN design_flags f ON f.design_id = d.id
       WHERE p.plot_id = ? AND COALESCE(f.hidden, 0) = 0`,
    )
    .all(plotId);

  return {
    placements: (placements as Array<Record<string, unknown>>).map((p) => ({
      ...p,
      imageUrl: `/storage/game/${p.image_hash}.png`,
      interiorImageUrl: p.interior_image_hash
        ? `/storage/game/${p.interior_image_hash}.png`
        : null,
    })),
  };
}

function httpErr(app: ReturnType<typeof Fastify>, e: unknown) {
  const err = e as { statusCode?: number; message?: string };
  const code = err.statusCode || 500;
  const message = err.message || "error";
  if (code >= 500) app.log.error(e);
  // Fastify will serialize thrown errors with statusCode.
  const boom = new Error(message) as Error & { statusCode: number };
  boom.statusCode = code;
  throw boom;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
