import { getFirestore } from "firebase-admin/firestore";
import { randomBytes } from "node:crypto";

export const PLOT_SIZE = 50;
export const STARTING_CREDITS = 30;

export type PilotSession = {
  userId: string;
  plotId: string;
  shareSlug: string;
  credits: number;
  created: boolean;
};

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function userIdFromEmail(email: string): string {
  return `user_${normalizeEmail(email).replace(/[^a-z0-9]/g, "_")}`;
}

function shareSlug(): string {
  return randomBytes(5).toString("hex");
}

function newId(prefix: string): string {
  return `${prefix}_${randomBytes(8).toString("hex")}`;
}

function defaultEntrance() {
  return { gx: Math.floor(PLOT_SIZE / 2), gy: PLOT_SIZE - 2 };
}

export async function ensurePilotUser(input: {
  email: string;
  displayName?: string | null;
  googleSub?: string | null;
  authUid?: string | null;
}): Promise<PilotSession> {
  const email = normalizeEmail(input.email);
  if (!email.includes("@")) {
    const err = new Error("email required") as Error & { statusCode?: number };
    err.statusCode = 400;
    throw err;
  }

  const db = getFirestore();
  // Prefer stable email-keyed ids so email login and Google Auth share one pilot user.
  const byEmail = await db.collection("users").where("email", "==", email).limit(1).get();
  const userId = byEmail.empty
    ? userIdFromEmail(email)
    : byEmail.docs[0].id;
  const userRef = db.collection("users").doc(userId);
  const existing = await userRef.get();

  if (existing.exists) {
    const data = existing.data() || {};
    const plotSnap = await db
      .collection("plots")
      .where("owner_id", "==", userId)
      .limit(1)
      .get();
    if (plotSnap.empty) {
      const err = new Error("plot_missing") as Error & { statusCode?: number };
      err.statusCode = 500;
      throw err;
    }
    const plot = plotSnap.docs[0].data();
    const updates: Record<string, unknown> = {};
    if (input.googleSub && !data.google_sub) updates.google_sub = input.googleSub;
    if (input.authUid && !data.auth_uid) updates.auth_uid = input.authUid;
    if (input.displayName?.trim() && !data.display_name) {
      updates.display_name = input.displayName.trim();
    }
    if (Object.keys(updates).length) await userRef.update(updates);
    return {
      userId,
      plotId: String(plot.id || plotSnap.docs[0].id),
      shareSlug: String(plot.share_slug),
      credits: Number(data.credits ?? 0),
      created: false,
    };
  }

  const plotId = newId("plot");
  const slug = shareSlug();
  const entrance = defaultEntrance();
  const name =
    (input.displayName && input.displayName.trim()) || email.split("@")[0] || "Player";

  const batch = db.batch();
  batch.set(userRef, {
    id: userId,
    email,
    display_name: name,
    google_sub: input.googleSub || null,
    auth_uid: input.authUid || null,
    credits: STARTING_CREDITS,
    created_at: new Date().toISOString(),
  });
  batch.set(db.collection("plots").doc(plotId), {
    id: plotId,
    owner_id: userId,
    width: PLOT_SIZE,
    depth: PLOT_SIZE,
    entrance_gx: entrance.gx,
    entrance_gy: entrance.gy,
    share_slug: slug,
    created_at: new Date().toISOString(),
  });
  batch.set(db.collection("credit_ledger").doc(newId("led")), {
    user_id: userId,
    amount: STARTING_CREDITS,
    reason: "signup",
    created_at: new Date().toISOString(),
  });
  await batch.commit();

  return {
    userId,
    plotId,
    shareSlug: slug,
    credits: STARTING_CREDITS,
    created: true,
  };
}

export async function getPlotById(plotId: string) {
  const db = getFirestore();
  const doc = await db.collection("plots").doc(plotId).get();
  if (!doc.exists) return null;
  const plot = doc.data()!;
  const placementsSnap = await db
    .collection("placements")
    .where("plot_id", "==", plotId)
    .get();
  const placements = placementsSnap.docs.map((d) => d.data());
  return { plot, placements };
}

export async function getPlotBySlug(slug: string) {
  const db = getFirestore();
  const snap = await db.collection("plots").where("share_slug", "==", slug).limit(1).get();
  if (snap.empty) return null;
  const plot = snap.docs[0].data();
  return getPlotById(String(plot.id || snap.docs[0].id));
}

export async function getCredits(userId: string): Promise<number> {
  const doc = await getFirestore().collection("users").doc(userId).get();
  if (!doc.exists) return 0;
  return Number(doc.data()?.credits ?? 0);
}
