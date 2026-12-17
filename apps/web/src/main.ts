import {
  acceptGeneration,
  assetUrl,
  collect,
  exchangeAuthToken,
  generate,
  getCredits,
  getInventory,
  getPlot,
  getPlotBySlug,
  getPresets,
  googleAuthStatus,
  googleStartUrl,
  login,
  loginWithFirebaseIdToken,
  placeGallery,
  removePlacement,
  type Session,
} from "./api";
import { firebaseConfigured, signInWithGoogleIdToken } from "./firebase";
import { PlotScene, type ScenePlacement } from "./plotScene";

const sessionEl = document.getElementById("session")!;
const sidebar = document.getElementById("sidebar")!;
const gameRoot = document.getElementById("game-root")!;

let session: Session | null = null;
let presets: Awaited<ReturnType<typeof getPresets>> | null = null;
let scene: PlotScene;
let allPlacements: ScenePlacement[] = [];
let selectedPresetId = "preset_building";
let selectedGalleryId: string | null = null;
let pendingGeneration: { id: string; previewUrl: string } | null = null;
let visitMode = false;
let placing = false;
let pendingEnterBuilding: ScenePlacement | null = null;

function ensureEnterModal(): HTMLElement {
  let modal = document.getElementById("enter-modal");
  if (modal) return modal;
  modal = document.createElement("div");
  modal.id = "enter-modal";
  modal.className = "enter-modal hidden";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-labelledby", "enter-modal-title");
  modal.innerHTML = `
    <div class="enter-modal-card">
      <h3 id="enter-modal-title">Enter this building?</h3>
      <p class="muted" id="enter-modal-body">Walk inside through the doorway, or stay outside.</p>
      <div class="row">
        <button type="button" id="enter-modal-confirm">Enter</button>
        <button type="button" id="enter-modal-cancel" class="secondary">Cancel</button>
      </div>
    </div>
  `;
  gameRoot.appendChild(modal);
  document.getElementById("enter-modal-confirm")!.addEventListener("click", () => {
    const building = pendingEnterBuilding;
    hideEnterModal();
    if (building) scene.confirmEnter(building);
  });
  document.getElementById("enter-modal-cancel")!.addEventListener("click", () => {
    const building = pendingEnterBuilding;
    hideEnterModal();
    if (building) scene.declineEnter(building);
  });
  return modal;
}

function showEnterModal(building: ScenePlacement) {
  pendingEnterBuilding = building;
  const modal = ensureEnterModal();
  const body = document.getElementById("enter-modal-body");
  if (body) {
    const name = building.presetName?.trim() || "this building";
    body.textContent = `Enter ${name}? You can leave later from the marked exit cell.`;
  }
  modal.classList.remove("hidden");
}

function hideEnterModal() {
  pendingEnterBuilding = null;
  const modal = document.getElementById("enter-modal");
  if (modal) modal.classList.add("hidden");
}

const params = new URLSearchParams(location.search);
const visitSlug = params.get("plot");
const authToken = params.get("authToken");
const authError = params.get("authError");

const AUTH_ERROR_COPY: Record<string, string> = {
  email_not_verified: "Google email is not verified.",
  email_conflict: "That email is already linked to another Google account.",
  invalid_state: "Google sign-in expired. Try again.",
  google_not_configured: "Google sign-in is not configured on this server.",
  google_auth_failed: "Google sign-in failed. Try again or use email.",
  access_denied: "Google sign-in was cancelled.",
};

function clearAuthParamsFromUrl() {
  const url = new URL(location.href);
  url.searchParams.delete("authToken");
  url.searchParams.delete("authError");
  history.replaceState({}, "", url.pathname + url.search + url.hash);
}

async function enterWithSession(next: Session, visiting: boolean) {
  session = next;
  sessionEl.innerHTML = `<span class="pill">${session.userId}</span> · <span id="credits">${session.credits}</span> credits`;
  if (visiting && visitSlug) {
    visitMode = true;
    const data = await getPlotBySlug(visitSlug);
    scene.setOwner(data.plot.owner_id === session.userId);
    await loadPlotData(data);
  } else {
    visitMode = false;
    scene.setOwner(true);
    const data = await getPlot(session.plotId);
    await loadPlotData(data);
  }
  presets = await getPresets();
  renderSidebar();
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

function clearPlaceMode() {
  selectedGalleryId = null;
  scene.setFootprintPreview(null);
}

function enterPlaceModeForSelection() {
  if (!presets || !selectedGalleryId) {
    scene.setFootprintPreview(null);
    return;
  }
  const p = presets.presets.find((x) => x.id === selectedPresetId)!;
  scene.setFootprintPreview(
    { w: Number(p.min_w), d: Number(p.min_d) },
    {
      blocksMovement: Boolean(p.blocks_movement),
      isBuilding: p.kind === "building",
      h: Number(p.height),
    },
  );
}

async function boot() {
  scene = new PlotScene(gameRoot, {
    onSelectPlacement: (p) => {
      if (!p) return;
      // Place-mode swallows collect/remove.
      if (selectedGalleryId) return;
      void onPlacementClicked(p);
    },
    onPlaceAtFootprint: () => {
      void placeSelected();
    },
    onEnterBuilding: async () => {
      hideEnterModal();
      await refreshPlacements();
      renderSidebar();
    },
    onExitInterior: async () => {
      await refreshPlacements();
      renderSidebar();
    },
    onRequestEnter: (building) => {
      showEnterModal(building);
    },
  });
  await scene.init();
  ensureEnterModal();

  window.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (isTypingTarget(e.target)) return;
    if (pendingEnterBuilding) {
      const building = pendingEnterBuilding;
      hideEnterModal();
      scene.declineEnter(building);
      return;
    }
    if (!selectedGalleryId) return;
    clearPlaceMode();
    renderSidebar();
  });

  const visiting = Boolean(visitSlug);

  if (authToken) {
    try {
      const next = await exchangeAuthToken(authToken);
      clearAuthParamsFromUrl();
      await enterWithSession(next, visiting);
      return;
    } catch (e) {
      clearAuthParamsFromUrl();
      console.error(e);
      await renderLogin(visiting, "Google sign-in handoff failed. Try again or use email.");
      return;
    }
  }

  const errMsg = authError ? AUTH_ERROR_COPY[authError] || `Sign-in error: ${authError}` : null;
  if (authError) clearAuthParamsFromUrl();
  await renderLogin(visiting, errMsg);
}

async function renderLogin(visiting: boolean, errorMessage?: string | null) {
  let googleConfigured = firebaseConfigured();
  if (!googleConfigured) {
    try {
      googleConfigured = (await googleAuthStatus()).configured;
    } catch {
      googleConfigured = false;
    }
  }

  sidebar.innerHTML = `
    <div class="stack">
      <h2>${visiting ? "Visit a plot" : "Sign in"}</h2>
      <p class="muted">${visiting ? "Sign in to walk and collect. Building is owner-only." : "Email is your pilot identity. New players get a 50×50 plot and 30 credits."}</p>
      ${errorMessage ? `<p class="auth-error" role="alert">${errorMessage}</p>` : ""}
      ${
        googleConfigured
          ? `<button type="button" id="google-btn" class="google-btn">Continue with Google</button>
             <p class="muted google-hint">Uses your Google email as the same pilot identity.</p>
             <div class="auth-divider"><span>or use email</span></div>`
          : ""
      }
      <label class="field">Email
        <input id="email" type="email" placeholder="you@example.com" value="tester@example.com" />
      </label>
      <label class="field">Display name
        <input id="name" type="text" placeholder="Optional" />
      </label>
      <button id="login-btn">${visiting ? "Enter plot" : "Open my plot"}</button>
    </div>
  `;

  const googleBtn = document.getElementById("google-btn");
  if (googleBtn) {
    googleBtn.onclick = async () => {
      // Hosting / Firebase Auth path
      if (firebaseConfigured()) {
        try {
          const idToken = await signInWithGoogleIdToken();
          const next = await loginWithFirebaseIdToken(idToken);
          await enterWithSession(next, visiting);
        } catch (e) {
          console.error(e);
          await renderLogin(visiting, "Google sign-in failed. Try again or use email.");
        }
        return;
      }
      // Local Fastify Google OAuth (SQLite demo)
      window.location.href = googleStartUrl(visitSlug);
    };
  }

  document.getElementById("login-btn")!.onclick = async () => {
    const email = (document.getElementById("email") as HTMLInputElement).value;
    const displayName = (document.getElementById("name") as HTMLInputElement).value;
    const next = await login(email, displayName || undefined);
    await enterWithSession(next, visiting);
  };
}

async function loadPlotData(data: { plot: Record<string, unknown>; placements: Array<Record<string, unknown>> }) {
  allPlacements = data.placements.map(mapPlacement);
  await scene.setPlacements(allPlacements);
}

function mapPlacement(p: Record<string, unknown>): ScenePlacement {
  return {
    id: String(p.id),
    designId: String(p.design_id),
    gx: Number(p.gx),
    gy: Number(p.gy),
    w: Number(p.w),
    d: Number(p.d),
    h: Number(p.h),
    blocksMovement: Boolean(p.blocks_movement),
    isBuilding: p.kind === "building",
    imageUrl: String(p.imageUrl),
    interiorImageUrl: (p.interiorImageUrl as string) || null,
    collectible: Boolean(p.collectible),
    editionSize: (p.edition_size as number) ?? null,
    stockLeft: Number(p.stock_left ?? 0),
    space: p.space as "plot" | "interior",
    buildingPlacementId: (p.building_placement_id as string) || null,
    presetName: String(p.preset_name || ""),
    hasInterior: Boolean(p.has_interior),
    interiorW: Number(p.interior_w || 8),
    interiorD: Number(p.interior_d || 8),
    kind: String(p.kind),
  };
}

async function refreshPlacements() {
  if (!session) return;
  const plotId = visitMode && visitSlug
    ? String((await getPlotBySlug(visitSlug)).plot.id)
    : session.plotId;
  const data = visitMode && visitSlug ? await getPlotBySlug(visitSlug) : await getPlot(plotId);
  allPlacements = data.placements.map(mapPlacement);
  await scene.setPlacements(allPlacements);
  if (session) {
    session.credits = await getCredits(session.userId);
    const el = document.getElementById("credits");
    if (el) el.textContent = String(session.credits);
  }
}

function renderSidebar() {
  if (!session || !presets) return;
  const isOwner = !visitMode || true;
  const canBuild = scene.isOwner && !visitMode;

  const preset = presets.presets.find((p) => p.id === selectedPresetId)!;
  const gallery = presets.gallery.filter((g) => g.preset_id === selectedPresetId);

  const shareUrl = `${location.origin}${location.pathname}?plot=${session.shareSlug}`;

  const help =
    scene.mode === "interior"
      ? "Inside — walk onto the blue exit cue (or click it) to leave. Arrows to walk."
      : selectedGalleryId
        ? "Click plot to place. Esc cancels. Arrows to walk. Shift-drag to pan. Wheel to zoom."
        : "Arrows to walk. First touch on a building asks to enter. Blue pads mark doors. Shift-drag to pan. Wheel to zoom.";

  sidebar.innerHTML = `
    <div class="stack">
      <h2>${visitMode ? "Visiting" : "Build"}</h2>
      <p class="muted">${help}</p>
      ${canBuild ? `
      <div class="panel-block stack">
        <h3>Place element</h3>
        <label class="field">Preset
          <select id="preset">
            ${presets.presets.map((p) => `<option value="${p.id}" ${p.id === selectedPresetId ? "selected" : ""}>${p.name}</option>`).join("")}
          </select>
        </label>
        <div class="gallery" id="gallery">
          ${gallery
            .filter((g) => g.gallery_kind !== "interior")
            .map(
              (g) => `
            <button type="button" data-gal="${g.id}" class="${selectedGalleryId === g.id ? "selected" : ""}">
              <img src="${assetUrl(g.url)}" alt="${g.label}" />
              <span>${g.label}</span>
            </button>`,
            )
            .join("")}
        </div>
        <label class="field">Or prompt
          <textarea id="prompt" rows="3" placeholder="a two-storey cottage..."></textarea>
        </label>
        <button id="gen-btn">Generate (1 credit)</button>
        ${
          pendingGeneration
            ? `<div class="stack"><img src="${assetUrl(pendingGeneration.previewUrl)}" style="width:100%;background:#ddd;border-radius:8px"/>
               <div class="row">
                 <button id="accept-btn">Accept</button>
                 <button id="regen-btn" class="secondary">Regenerate</button>
               </div>
               ${
                 preset.can_be_collectible
                   ? `<label class="field">Edition size (1–10)
                        <input id="edition" type="number" min="1" max="10" value="5"/>
                      </label>
                      <label class="row"><input id="collectible" type="checkbox" checked/> Collectible</label>`
                   : ""
               }
               </div>`
            : ""
        }
      </div>` : ""}
      <div class="panel-block stack">
        <h3>Share</h3>
        <p class="muted">Others open this link to visit.</p>
        <input readonly value="${shareUrl}" onclick="this.select()" />
      </div>
      <div class="panel-block stack" id="inventory-panel">
        <h3>Inventory</h3>
        <div id="inventory" class="muted">Loading…</div>
      </div>
      ${scene.mode === "interior" ? `<button id="exit-btn" class="ghost">Exit building</button>` : ""}
    </div>
  `;

  void isOwner;
  document.getElementById("preset")?.addEventListener("change", (e) => {
    selectedPresetId = (e.target as HTMLSelectElement).value;
    selectedGalleryId = null;
    pendingGeneration = null;
    scene.setFootprintPreview(null);
    renderSidebar();
  });

  document.querySelectorAll("[data-gal]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = (btn as HTMLElement).dataset.gal || null;
      if (!id) return;
      if (selectedGalleryId === id) {
        clearPlaceMode();
      } else {
        selectedGalleryId = id;
        enterPlaceModeForSelection();
      }
      renderSidebar();
    });
  });

  document.getElementById("gen-btn")?.addEventListener("click", () => void runGenerate());
  document.getElementById("accept-btn")?.addEventListener("click", () => void runAccept());
  document.getElementById("regen-btn")?.addEventListener("click", () => void runGenerate());
  document.getElementById("exit-btn")?.addEventListener("click", () => {
    scene.exitInterior();
  });

  void refreshInventory();
}

async function placeSelected() {
  if (!session || !selectedGalleryId || !presets || placing) return;
  const fp = scene.getSelectedFootprint();
  if (!fp) return;
  if (!scene.isCurrentFootprintLegal()) {
    scene.flashIllegalFootprint();
    return;
  }
  const preset = presets.presets.find((p) => p.id === selectedPresetId)!;
  placing = true;
  try {
    const { plotId } = await plotIdBody();
    await placeGallery({
      userId: session.userId,
      plotId,
      presetId: selectedPresetId,
      galleryImageId: selectedGalleryId,
      gx: fp.cell.gx,
      gy: fp.cell.gy,
      w: fp.w,
      d: fp.d,
      h: Number(preset.height),
      space: scene.mode,
      buildingPlacementId: scene.activeBuilding?.id,
      collectible: Boolean(preset.can_be_collectible),
      editionSize: Boolean(preset.can_be_collectible) ? 5 : undefined,
    });
    // Stay selected for stamp-again; clear cell so ghost waits for next hover.
    scene.setFootprintPreview(null);
    enterPlaceModeForSelection();
    await refreshPlacements();
    renderSidebar();
  } catch {
    scene.flashIllegalFootprint();
  } finally {
    placing = false;
  }
}

async function plotIdBody() {
  if (!session) throw new Error("no session");
  if (visitMode && visitSlug) {
    const data = await getPlotBySlug(visitSlug);
    return { plotId: String(data.plot.id) };
  }
  return { plotId: session.plotId };
}

async function runGenerate() {
  if (!session || !presets) return;
  const fp = scene.getSelectedFootprint();
  if (!fp) {
    alert("Select a footprint first.");
    return;
  }
  const preset = presets.presets.find((p) => p.id === selectedPresetId)!;
  const prompt = (document.getElementById("prompt") as HTMLTextAreaElement | null)?.value || "";
  try {
    const res = await generate({
      userId: session.userId,
      ...(await plotIdBody()),
      presetId: selectedPresetId,
      gx: fp.cell.gx,
      gy: fp.cell.gy,
      w: fp.w,
      d: fp.d,
      h: Number(preset.height),
      space: scene.mode,
      buildingPlacementId: scene.activeBuilding?.id,
      prompt,
    });
    pendingGeneration = { id: res.generationId, previewUrl: res.previewUrl };
    session.credits = await getCredits(session.userId);
    renderSidebar();
  } catch (e) {
    alert(String(e));
  }
}

async function runAccept() {
  if (!session || !pendingGeneration || !presets) return;
  const preset = presets.presets.find((p) => p.id === selectedPresetId)!;
  const collectibleEl = document.getElementById("collectible") as HTMLInputElement | null;
  const editionEl = document.getElementById("edition") as HTMLInputElement | null;
  try {
    const result = await acceptGeneration({
      userId: session.userId,
      generationId: pendingGeneration.id,
      collectible: collectibleEl?.checked,
      editionSize: editionEl ? Number(editionEl.value) : undefined,
    });

    // Buildings: generate interior after exterior accept
    if (preset.kind === "building") {
      const interiorPrompt =
        (document.getElementById("prompt") as HTMLTextAreaElement | null)?.value ||
        "warm wooden room";
      const buildingPlacement = result.placementId;
      await refreshPlacements();
      const placed = allPlacements.find((p) => p.id === buildingPlacement);
      const genInt = await generate({
        userId: session.userId,
        ...(await plotIdBody()),
        presetId: selectedPresetId,
        gx: 0,
        gy: 0,
        w: Number(preset.interior_w || 8),
        d: Number(preset.interior_d || 8),
        h: 4,
        space: "plot",
        prompt: interiorPrompt,
        forInterior: true,
        exteriorImageHash: placed ? undefined : undefined,
      });
      if (genInt.validationOk) {
        // Accept interior as image attach (not a placement)
        const hash = genInt.previewUrl.split("/").pop()?.replace(".png", "");
        if (hash) {
          await fetch("/api/designs/interior", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              userId: session.userId,
              designId: result.designId,
              interiorHash: hash,
            }),
          });
        }
      }
    }

    pendingGeneration = null;
    scene.setFootprintPreview(null);
    await refreshPlacements();
    renderSidebar();
  } catch (e) {
    alert(String(e));
  }
}

async function onPlacementClicked(p: ScenePlacement) {
  if (!session) return;
  if (p.collectible && (visitMode || true)) {
    const ok = confirm(`Collect a copy of this ${p.presetName || "item"}?`);
    if (!ok) return;
    try {
      await collect({
        userId: session.userId,
        designId: p.designId,
        ...(await plotIdBody()),
        avatarGx: scene.avatarCell.gx,
        avatarGy: scene.avatarCell.gy,
      });
      await refreshPlacements();
      await refreshInventory();
    } catch (e) {
      alert(String(e));
    }
    return;
  }
  if (scene.isOwner && !visitMode) {
    const ok = confirm("Remove this placement?");
    if (!ok) return;
    await removePlacement(p.id, session.userId);
    await refreshPlacements();
  }
}

async function refreshInventory() {
  if (!session) return;
  const box = document.getElementById("inventory");
  if (!box) return;
  const inv = await getInventory(session.userId);
  if (!inv.items.length) {
    box.innerHTML = `<span class="muted">No copies yet.</span>`;
    return;
  }
  box.innerHTML = inv.items
    .map(
      (i) => `
    <div class="inventory-item">
      <img src="${assetUrl(String(i.imageUrl))}" alt="" />
      <div>
        <div>#${i.serial} of ${i.edition_size}</div>
        <div class="muted">by ${i.creator_name}</div>
      </div>
    </div>`,
    )
    .join("");
}

void boot();
