import type { Request, Response } from "express";
import { getAuth } from "firebase-admin/auth";
import { GALLERY, PRESETS } from "./catalog.js";
import {
  ensurePilotUser,
  getCredits,
  getPlotById,
  getPlotBySlug,
} from "./pilot.js";

function sendJson(res: Response, status: number, body: unknown) {
  res.status(status).setHeader("Content-Type", "application/json");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,DELETE,OPTIONS");
  res.send(JSON.stringify(body));
}

function stripApiPrefix(path: string): string {
  if (path.startsWith("/api")) return path.slice(4) || "/";
  return path;
}

async function readJsonBody(req: Request): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === "object") {
    return req.body as Record<string, unknown>;
  }
  return {};
}

export async function handleApi(req: Request, res: Response): Promise<void> {
  if (req.method === "OPTIONS") {
    sendJson(res, 204, {});
    return;
  }

  const path = stripApiPrefix((req.path || req.url || "/").split("?")[0]);
  const method = req.method || "GET";

  try {
    if (method === "GET" && path === "/health") {
      sendJson(res, 200, { ok: true, backend: "firestore-functions" });
      return;
    }

    if (method === "GET" && path === "/auth/google/status") {
      // Firebase Auth Google is configured in Console; client uses Firebase SDK.
      sendJson(res, 200, { configured: true, provider: "firebase_auth" });
      return;
    }

    if (method === "POST" && path === "/auth/login") {
      const body = await readJsonBody(req);
      const email = String(body.email || "").trim();
      const displayName = body.displayName ? String(body.displayName) : undefined;
      const session = await ensurePilotUser({ email, displayName });
      sendJson(res, 200, session);
      return;
    }

    if (method === "POST" && path === "/auth/firebase") {
      const body = await readJsonBody(req);
      const idToken = String(body.idToken || "");
      if (!idToken) {
        sendJson(res, 400, { error: "idToken required" });
        return;
      }
      const decoded = await getAuth().verifyIdToken(idToken);
      const email = decoded.email;
      if (!email) {
        sendJson(res, 400, { error: "email_required_on_token" });
        return;
      }
      if (decoded.firebase?.sign_in_provider === "google.com" && !decoded.email_verified) {
        sendJson(res, 401, { error: "email_not_verified" });
        return;
      }
      const session = await ensurePilotUser({
        email,
        displayName: (decoded.name as string) || undefined,
        googleSub: decoded.firebase?.sign_in_provider === "google.com" ? decoded.uid : null,
        authUid: decoded.uid,
      });
      sendJson(res, 200, session);
      return;
    }

    if (method === "GET" && path === "/presets") {
      sendJson(res, 200, { presets: PRESETS, gallery: GALLERY });
      return;
    }

    if (method === "GET" && path.startsWith("/users/") && path.endsWith("/credits")) {
      const userId = path.split("/")[2];
      sendJson(res, 200, { credits: await getCredits(userId) });
      return;
    }

    if (method === "GET" && path.startsWith("/plots/by-slug/")) {
      const slug = decodeURIComponent(path.slice("/plots/by-slug/".length));
      const data = await getPlotBySlug(slug);
      if (!data) {
        sendJson(res, 404, { error: "not_found" });
        return;
      }
      sendJson(res, 200, data);
      return;
    }

    if (method === "GET" && path.startsWith("/plots/")) {
      const plotId = decodeURIComponent(path.slice("/plots/".length));
      const data = await getPlotById(plotId);
      if (!data) {
        sendJson(res, 404, { error: "not_found" });
        return;
      }
      sendJson(res, 200, data);
      return;
    }

    // Stubs so the UI does not hard-crash on later actions during pilot cutover.
    if (method === "POST" && path === "/placements/gallery") {
      sendJson(res, 501, {
        error: "not_implemented",
        message: "Placements against Firestore land in the next cutover slice.",
      });
      return;
    }

    if (method === "POST" && (path === "/generate" || path === "/generate/accept" || path === "/collect")) {
      sendJson(res, 501, { error: "not_implemented" });
      return;
    }

    if (method === "GET" && path.startsWith("/inventory/")) {
      sendJson(res, 200, { items: [] });
      return;
    }

    sendJson(res, 404, { error: "not_found", path, method });
  } catch (e) {
    const err = e as Error & { statusCode?: number };
    const status = err.statusCode || 500;
    sendJson(res, status, { error: err.message || "internal" });
  }
}
