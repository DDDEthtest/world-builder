const API = "/api";

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`${res.status}: ${body}`);
  }
  return res.json() as Promise<T>;
}

export type Session = {
  userId: string;
  plotId: string;
  shareSlug: string;
  credits: number;
  created: boolean;
};

export async function login(email: string, displayName?: string): Promise<Session> {
  return json(
    await fetch(`${API}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, displayName }),
    }),
  );
}

export async function loginWithFirebaseIdToken(idToken: string): Promise<Session> {
  return json(
    await fetch(`${API}/auth/firebase`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    }),
  );
}

export async function googleAuthStatus(): Promise<{ configured: boolean; provider?: string }> {
  return json(await fetch(`${API}/auth/google/status`));
}

export function googleStartUrl(visitPlot?: string | null): string {
  const q = visitPlot ? `?plot=${encodeURIComponent(visitPlot)}` : "";
  return `${API}/auth/google/start${q}`;
}

export async function exchangeAuthToken(token: string): Promise<Session> {
  return json(
    await fetch(`${API}/auth/exchange`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    }),
  );
}

export async function getCredits(userId: string): Promise<number> {
  const r = await json<{ credits: number }>(await fetch(`${API}/users/${userId}/credits`));
  return r.credits;
}

export async function getPresets() {
  return json<{
    presets: Array<Record<string, unknown>>;
    gallery: Array<{
      id: string;
      preset_id: string;
      image_hash: string;
      label: string;
      gallery_kind: string;
      url: string;
    }>;
  }>(await fetch(`${API}/presets`));
}

export async function getPlot(plotId: string) {
  return json<{
    plot: Record<string, unknown>;
    placements: Array<Record<string, unknown>>;
  }>(await fetch(`${API}/plots/${plotId}`));
}

export async function getPlotBySlug(slug: string) {
  return json<{
    plot: Record<string, unknown>;
    placements: Array<Record<string, unknown>>;
  }>(await fetch(`${API}/plots/by-slug/${slug}`));
}

export async function placeGallery(body: Record<string, unknown>) {
  return json(await fetch(`${API}/placements/gallery`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }));
}

export async function removePlacement(id: string, userId: string) {
  return json(
    await fetch(`${API}/placements/${id}?userId=${encodeURIComponent(userId)}`, {
      method: "DELETE",
    }),
  );
}

export async function generate(body: Record<string, unknown>) {
  return json<{
    generationId: string;
    previewUrl: string;
    creditsCharged: number;
    validationOk: boolean;
  }>(
    await fetch(`${API}/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

export async function acceptGeneration(body: Record<string, unknown>) {
  return json<{ designId: string; placementId: string }>(
    await fetch(`${API}/generate/accept`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

export async function collect(body: Record<string, unknown>) {
  return json(
    await fetch(`${API}/collect`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

export async function getInventory(userId: string) {
  return json<{ items: Array<Record<string, unknown>> }>(
    await fetch(`${API}/inventory/${userId}`),
  );
}

export async function editAsset(body: {
  userId: string;
  galleryImageId: string;
  prompt: string;
  sourceHash?: string;
}) {
  return json<{
    editId: string;
    previewHash: string;
    previewUrl: string;
    sourceHash: string;
    previousGalleryHash: string;
    slot: "outside" | "inside";
    creditsCharged: number;
  }>(
    await fetch(`${API}/assets/edit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

export async function applyAssetEdit(body: {
  userId: string;
  galleryImageId: string;
  previewHash: string;
}) {
  return json<{
    galleryImageId: string;
    imageHash: string;
    url: string;
    previousHash: string;
    designsUpdated: number;
  }>(
    await fetch(`${API}/assets/edit/apply`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

export function assetUrl(path: string): string {
  if (path.startsWith("http")) return path;
  return path.startsWith("/") ? path : `/${path}`;
}
